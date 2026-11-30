using Microsoft.EntityFrameworkCore;
using TempoDesk.Infrastructure.WorkItems;
using TempoDesk.Infrastructure.WorkItems.Persistence;
using TempoDesk.Infrastructure.Workspaces;
using TempoDesk.Tests.Database;

namespace TempoDesk.Tests.WorkItems;

public sealed class ProjectTemplateProjectFlagTests
{
    [Fact]
    public async Task ExistingAndBlankProjectsEnableSprintsAndFalsePersists()
    {
        const string previous = "202611301200_create_project_templates.sql";
        await using var database = new PostgreSqlFixture();
        await database.InitializeAsync(previous);
        var now = DateTimeOffset.UtcNow;
        var scenario = await WorkItemScenario.CreateAsync(database, now);
        var workspace = scenario.TeamWorkspaceId;
        var actor = scenario.OwnerUserId;
        var legacy = Guid.NewGuid();
        await using var context = database.CreateContext();
        await context.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO public.projects (id, workspace_id, name, project_key)
            VALUES ({legacy}, {workspace}, 'Legacy', 'OLD')
            """);
        await database.ApplyMigrationsAsync(afterMigration: previous);

        var projects = new ProjectService(context, new WorkspaceAuthorizationService(context), TimeProvider.System);
        Assert.True((await projects.GetAsync(actor, workspace, legacy)).Value!.BacklogSprintEnabled);
        Assert.True((await projects.CreateAsync(actor, workspace, "Blank", null)).Value!.BacklogSprintEnabled);
        var disabled = new Project
        {
            Id = Guid.NewGuid(), WorkspaceId = workspace, Name = "Disabled", Key = "DIS",
            CreatedAt = now, UpdatedAt = now, BacklogSprintEnabled = false
        };
        context.Projects.Add(disabled);
        await context.SaveChangesAsync();
        Assert.False((await projects.GetAsync(actor, workspace, disabled.Id)).Value!.BacklogSprintEnabled);
    }
}
