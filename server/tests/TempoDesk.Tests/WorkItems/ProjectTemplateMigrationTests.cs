using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using TempoDesk.Application.WorkItems;
using TempoDesk.Infrastructure.Identity;
using TempoDesk.Infrastructure.WorkItems.Persistence;
using TempoDesk.Tests.Database;

namespace TempoDesk.Tests.WorkItems;

public sealed class ProjectTemplateMigrationTests
{
    private const string PreviousMigration = "202611300900_keep_task_update_timestamps_monotonic.sql";
    private static readonly DateTimeOffset SeedTime = new(2026, 11, 30, 0, 0, 0, TimeSpan.Zero);

    [Fact]
    public async Task CleanAndLegacyDatabasesGetTheSameSeedsWithoutRewritingExistingWork()
    {
        await using var clean = new PostgreSqlFixture();
        await clean.InitializeAsync();
        await using var legacy = new PostgreSqlFixture();
        await legacy.InitializeAsync(PreviousMigration);
        var scenario = await WorkItemScenario.CreateAsync(legacy, DateTimeOffset.UtcNow);
        await using var before = legacy.CreateContext();
        var actor = scenario.OwnerUserId;
        var workspace = scenario.TeamWorkspaceId;
        var project = Guid.NewGuid();
        var sprint = Guid.NewGuid();
        var status = Guid.NewGuid();
        await before.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO public.projects (id, workspace_id, name, project_key, last_task_number)
            VALUES ({project}, {workspace}, 'Legacy', 'OLD', 1);
            INSERT INTO public.project_task_statuses
                (id, workspace_id, project_id, name, normalized_name, color, category, sort_key, is_default)
            VALUES ({status}, {workspace}, {project}, 'To do', 'TO DO', 'gray', 'todo', 0, true);
            INSERT INTO public.project_sprints (id, workspace_id, project_id, name, created_by_user_id)
            VALUES ({sprint}, {workspace}, {project}, 'Draft', {actor});
            INSERT INTO public.tasks
                (id, workspace_id, project_id, created_by_user_id, task_number, work_item_type,
                 title, description, priority, estimated_minutes, status_id, sprint_id)
            VALUES ({Guid.NewGuid()}, {workspace}, {project}, {actor}, 1, 'task',
                'Existing task', 'Keep me', 'high', 45, {status}, {sprint});
            """);
        var originalRows = await WorkRowsAsync(before);

        await legacy.ApplyMigrationsAsync(afterMigration: PreviousMigration,
            throughMigration: "202611301200_create_project_templates.sql");

        await using var after = legacy.CreateContext();
        Assert.Equal(originalRows, await WorkRowsAsync(after));
        await using var fresh = clean.CreateContext();
        var cleanSeeds = await AssertSeedsAsync(fresh);
        var upgradedSeeds = await AssertSeedsAsync(after);
        Assert.Equal(cleanSeeds, upgradedSeeds);
    }

    [Fact]
    public async Task RuntimeCannotInsertUpdateDeleteOrReclassifySystemTemplates()
    {
        await using var database = new PostgreSqlFixture();
        await database.InitializeAsync();
        var scenario = await WorkItemScenario.CreateAsync(database, DateTimeOffset.UtcNow);
        await using var context = database.CreateContext();
        var before = await AssertSeedsAsync(context);
        var privateId = Guid.NewGuid();
        await context.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO public.project_templates
                (id, name, kind, schema_version, workspace_id, created_by_user_id, payload)
            VALUES ({privateId}, 'Private', 'workspace', 1, {scenario.TeamWorkspaceId},
                {scenario.OwnerUserId}, {ProjectTemplatePayloadValidatorTests.EmptyPayload}::jsonb)
            """);

        await DeniedAsync($"""
            INSERT INTO public.project_templates (id, name, kind, schema_version, payload)
            VALUES ({Guid.NewGuid()}, 'New system template', 'system', 1, {ProjectTemplatePayloadValidatorTests.EmptyPayload}::jsonb)
            """);
        await DeniedAsync($"UPDATE public.project_templates SET name = 'Changed' WHERE kind = 'system'");
        await DeniedAsync($"DELETE FROM public.project_templates WHERE kind = 'system'");
        await DeniedAsync($"""
            UPDATE public.project_templates SET kind = 'system', workspace_id = NULL, created_by_user_id = NULL
            WHERE id = {privateId}
            """);

        Assert.Equal(before, await AssertSeedsAsync(context));
        Assert.Equal(1, await context.Database.ExecuteSqlInterpolatedAsync(
            $"UPDATE public.project_templates SET name = 'Updated' WHERE id = {privateId}"));
        Assert.Equal(1, await context.Database.ExecuteSqlInterpolatedAsync(
            $"DELETE FROM public.project_templates WHERE id = {privateId}"));

        async Task DeniedAsync(FormattableString command)
        {
            var error = await Assert.ThrowsAsync<PostgresException>(
                () => context.Database.ExecuteSqlInterpolatedAsync(command));
            Assert.Equal(PostgresErrorCodes.InsufficientPrivilege, error.SqlState);
            Assert.Equal("System project templates are read-only.", error.MessageText);
        }
    }

    private static Task<string> WorkRowsAsync(TempoDeskIdentityDbContext context) =>
        context.Database.SqlQuery<string>($"""
            SELECT jsonb_build_array(
                (SELECT jsonb_agg(to_jsonb(row) ORDER BY id) FROM public.projects AS row),
                (SELECT jsonb_agg(to_jsonb(row) ORDER BY id) FROM public.project_task_statuses AS row),
                (SELECT jsonb_agg(to_jsonb(row) ORDER BY id) FROM public.tasks AS row),
                (SELECT jsonb_agg(to_jsonb(row) ORDER BY id) FROM public.project_sprints AS row)
            )::text AS "Value"
            """).SingleAsync();

    private static async Task<SeedSnapshot[]> AssertSeedsAsync(TempoDeskIdentityDbContext context)
    {
        var seeds = await context.ProjectTemplates.AsNoTracking().Where(seed => seed.Kind == "system")
            .OrderBy(seed => seed.Id).ToListAsync();
        Assert.Collection(seeds,
            seed => AssertSeed(seed, 1, "Simple Kanban", "Track work on a simple board."),
            seed => AssertSeed(seed, 2, "Sprint Scrum", "Organize backlog work into sprints."),
            seed => AssertSeed(seed, 3, "Work Checklist", "Start with a task and an ordered checklist."));
        return seeds.Select(seed => new SeedSnapshot(seed.Id, seed.Name, seed.Description, seed.Payload.RootElement.GetRawText()))
            .ToArray();
    }

    private static void AssertSeed(ProjectTemplate seed, int suffix, string name, string description)
    {
        Assert.Equal(Guid.Parse($"46a00000-0000-4000-8000-{suffix:D12}"), seed.Id);
        Assert.Equal(name, seed.Name);
        Assert.Equal(description, seed.Description);
        Assert.Null(seed.WorkspaceId);
        Assert.Null(seed.CreatedByUserId);
        Assert.Equal(SeedTime, seed.CreatedAt);
        Assert.Equal(SeedTime, seed.UpdatedAt);
        Assert.Equal(1, seed.RowVersion);
        Assert.Equal(1, seed.SchemaVersion);
        using var expected = JsonDocument.Parse(ProjectTemplatePayloadValidatorTests.EmptyPayload);
        Assert.True(JsonElement.DeepEquals(expected.RootElement.GetProperty("statuses"),
            seed.Payload.RootElement.GetProperty("statuses")));
        Assert.Equal(WorkItemResultStatus.Success,
            ProjectTemplatePayloadValidator.Validate(seed.SchemaVersion, seed.Payload.RootElement).Status);
    }

    private sealed record SeedSnapshot(Guid Id, string Name, string? Description, string Payload);
}
