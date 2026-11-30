using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using TempoDesk.Application.WorkItems;
using TempoDesk.Infrastructure.Identity;
using TempoDesk.Tests.Database;

namespace TempoDesk.Tests.WorkItems;

public sealed class ProjectTemplateReaderTests
{
    [Fact]
    public async Task WorkspaceMembersCanPreviewAllThreeSystemTemplates()
    {
        await using var database = new PostgreSqlFixture();
        await database.InitializeAsync();
        var scenario = await WorkItemScenario.CreateAsync(database, DateTimeOffset.UtcNow);
        await using var services = Services(database);
        await using var scope = services.CreateAsyncScope();
        var reader = scope.ServiceProvider.GetRequiredService<IProjectTemplateReader>();
        var workspace = scenario.TeamWorkspaceId;
        var actors = new[] { scenario.OwnerUserId, scenario.AdminUserId, scenario.MemberUserId, scenario.ViewerUserId };
        foreach (var actor in actors)
        {
            var list = await reader.ListAsync(actor, workspace);
            Assert.Equal(WorkItemResultStatus.Success, list.Status);
            Assert.Equal(["Simple Kanban", "Sprint Scrum", "Work Checklist"], list.Value!.Select(item => item.Name));
            Assert.All(list.Value!, summary =>
            {
                Assert.Equal("system", summary.Kind);
                Assert.Null(summary.WorkspaceId);
            });
        }

        var catalog = (await reader.ListAsync(scenario.ViewerUserId, workspace)).Value!;
        foreach (var summary in catalog)
        {
            var preview = (await reader.GetAsync(scenario.ViewerUserId, workspace, summary.Id)).Value!;
            Assert.Equal(summary, preview.Summary);
            Assert.Equal(["To do", "In progress", "Done"], preview.Payload.Statuses.Select(status => status.Name));
            Assert.Equal("todo", Assert.Single(preview.Payload.Statuses, status => status.IsDefault).Category);
            Assert.Equal(summary.Name == "Sprint Scrum", preview.Payload.BacklogSprintEnabled);
            if (summary.Name == "Work Checklist")
            {
                Assert.Collection(preview.Payload.Tasks,
                    root =>
                    {
                        Assert.Equal("prepare", root.Key);
                        Assert.Null(root.ParentKey);
                    },
                    first => AssertChild(first, "gather"),
                    second => AssertChild(second, "review"));
            }
            else
                Assert.Empty(preview.Payload.Tasks);
        }

        Assert.Equal(WorkItemResultStatus.NotFound, (await reader.ListAsync(scenario.UnrelatedUserId, workspace)).Status);
        Assert.Equal(WorkItemResultStatus.NotFound,
            (await reader.GetAsync(scenario.UnrelatedUserId, workspace, catalog[0].Id)).Status);

        static void AssertChild(ProjectTemplateTask task, string key)
        {
            Assert.Equal(key, task.Key);
            Assert.Equal("prepare", task.ParentKey);
            Assert.Equal(WorkItemTypeValues.Subtask, task.Type);
        }
    }

    [Fact]
    public async Task CatalogAndPreviewAreScopedToTheRequestedWorkspace()
    {
        await using var database = new PostgreSqlFixture();
        await database.InitializeAsync();
        var scenario = await WorkItemScenario.CreateAsync(database, DateTimeOffset.UtcNow);
        var owner = scenario.OwnerUserId;
        var team = scenario.TeamWorkspaceId;
        var personal = scenario.PersonalWorkspaceId;
        await using var services = Services(database);
        await using var scope = services.CreateAsyncScope();
        var context = scope.ServiceProvider.GetRequiredService<TempoDeskIdentityDbContext>();
        var teamId = await InsertAsync(team, "Alpha Team", ProjectTemplatePayloadValidatorTests.EmptyPayload);
        var personalId = await InsertAsync(personal, "Alpha Personal", ProjectTemplatePayloadValidatorTests.EmptyPayload);
        var invalidId = await InsertAsync(team, "Invalid Template",
            ProjectTemplatePayloadValidatorTests.EmptyPayload.Replace("\"category\":\"todo\"", "\"category\":\"invalid\"",
                StringComparison.Ordinal));
        var reader = scope.ServiceProvider.GetRequiredService<IProjectTemplateReader>();

        var teamCatalog = (await reader.ListAsync(scenario.ViewerUserId, team)).Value!;
        var personalCatalog = (await reader.ListAsync(owner, personal)).Value!;
        Assert.Equal(["system", "system", "system", "workspace", "workspace"], teamCatalog.Select(item => item.Kind));
        Assert.Equal([teamId, invalidId], teamCatalog.Where(item => item.Kind == "workspace").Select(item => item.Id));
        Assert.Equal(personalId, Assert.Single(personalCatalog, item => item.Kind == "workspace").Id);
        Assert.Equal(WorkItemResultStatus.Success, (await reader.GetAsync(scenario.ViewerUserId, team, teamId)).Status);
        Assert.Equal(WorkItemResultStatus.Success, (await reader.GetAsync(owner, personal, personalId)).Status);

        var missing = await reader.GetAsync(owner, team, Guid.NewGuid());
        Assert.Equal(WorkItemResultStatus.NotFound, missing.Status);
        Assert.Null(missing.Value);
        Assert.Equal(missing, await reader.GetAsync(owner, team, personalId));
        Assert.Equal(missing, await reader.GetAsync(owner, personal, teamId));
        var invalid = await reader.GetAsync(owner, team, invalidId);
        Assert.Equal(WorkItemResultStatus.Invalid, invalid.Status);
        Assert.Contains("statuses[0].category", invalid.Errors!.Keys);

        async Task<Guid> InsertAsync(Guid workspace, string name, string payload)
        {
            var id = Guid.NewGuid();
            await context.Database.ExecuteSqlInterpolatedAsync($"""
                INSERT INTO public.project_templates
                    (id, name, kind, schema_version, workspace_id, created_by_user_id, payload)
                VALUES ({id}, {name}, 'workspace', 1, {workspace}, {owner}, {payload}::jsonb)
                """);
            return id;
        }
    }

    private static ServiceProvider Services(PostgreSqlFixture database) =>
        new ServiceCollection()
            .AddSingleton(Options.Create(database.RuntimeOptions))
            .AddTempoDeskIdentity()
            .BuildServiceProvider();
}
