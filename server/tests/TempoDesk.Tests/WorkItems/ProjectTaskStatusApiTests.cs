using Microsoft.EntityFrameworkCore;
using Npgsql;
using TempoDesk.Application.WorkItems;
using TempoDesk.Infrastructure.Identity;
using TempoDesk.Infrastructure.WorkItems;
using TempoDesk.Infrastructure.Workspaces;
using TempoDesk.Tests.Database;

namespace TempoDesk.Tests.WorkItems;

[Collection(PostgreSqlTestGroup.Name)]
public sealed class ProjectTaskStatusApiTests(PostgreSqlFixture database) : IAsyncLifetime
{
    public Task InitializeAsync() => database.ResetAsync();
    public Task DisposeAsync() => Task.CompletedTask;

    [Fact]
    public async Task OnlyOneConcurrentDefaultChangeSucceeds()
    {
        var (scenario, project) = await CreateProjectAsync();
        var workspace = scenario.TeamWorkspaceId;
        var owner = scenario.OwnerUserId;
        await using var setup = database.CreateContext();
        var service = Service(setup);
        var current = (await service.ListAsync(owner, workspace, project))
            .Value!.Single(item => item.IsDefault);
        var first = (await service.CreateAsync(owner, workspace, project, "Ready", "blue", "todo")).Value!;
        var second = (await service.CreateAsync(owner, workspace, project, "Next", "orange", "todo")).Value!;

        await using var left = database.CreateContext();
        await using var right = database.CreateContext();
        var results = await Task.WhenAll(
            Service(left).SetDefaultAsync(owner, workspace, project, new(Version(current), Version(first))),
            Service(right).SetDefaultAsync(owner, workspace, project, new(Version(current), Version(second))));
        Assert.Single(results, result => result.Status == WorkItemResultStatus.Success);
        Assert.Single(results, result => result.Status == WorkItemResultStatus.Conflict);
        var defaults = await setup.ProjectTaskStatuses.AsNoTracking()
            .Where(item => item.ProjectId == project && item.IsDefault).ToListAsync();
        Assert.NotEqual(current.Id, Assert.Single(defaults).Id);
    }

    [Fact]
    public async Task ConfigurationIsScopedAndNamesAreUnique()
    {
        var (scenario, project) = await CreateProjectAsync();
        var workspace = scenario.TeamWorkspaceId;
        await using var context = database.CreateContext();
        var service = Service(context);
        Assert.Equal(WorkItemResultStatus.Success,
            (await service.ListAsync(scenario.ViewerUserId, workspace, project)).Status);
        Assert.Equal(WorkItemResultStatus.NotFound,
            (await service.ListAsync(scenario.UnrelatedUserId, workspace, project)).Status);
        foreach (var actor in new[] { scenario.MemberUserId, scenario.ViewerUserId })
            Assert.Equal(WorkItemResultStatus.Forbidden,
                (await service.CreateAsync(actor, workspace, project, "Review", "purple", "in_progress")).Status);

        var result = await service.CreateAsync(scenario.AdminUserId, workspace, project, " Review ", "purple", "in_progress");
        Assert.Equal("Review", result.Value!.Name);
        Assert.Equal(WorkItemResultStatus.Invalid,
            (await service.CreateAsync(scenario.OwnerUserId, workspace, project, "rEviEw", "blue", "todo")).Status);
        var done = (await service.ListAsync(scenario.OwnerUserId, workspace, project))
            .Value!.Single(item => item.Category == "done");
        Assert.Equal(WorkItemResultStatus.Invalid,
            (await service.DeleteAsync(scenario.OwnerUserId, workspace, project, done.Id,
                new(done.RowVersion, 0, null, false))).Status);

        var projects = new ProjectService(context, new WorkspaceAuthorizationService(context), TimeProvider.System);
        Assert.Equal(WorkItemResultStatus.Success,
            (await projects.ArchiveAsync(scenario.OwnerUserId, workspace, project)).Status);
        Assert.Equal(WorkItemResultStatus.NotFound,
            (await service.CreateAsync(scenario.OwnerUserId, workspace, project, "Blocked", "red", "todo")).Status);
    }

    [Fact]
    public async Task ReorderRejectsAnOlderColumnList()
    {
        var (scenario, project) = await CreateProjectAsync();
        var workspace = scenario.TeamWorkspaceId;
        var owner = scenario.OwnerUserId;
        await using var context = database.CreateContext();
        var service = Service(context);
        var initial = (await service.ListAsync(owner, workspace, project)).Value!;
        var reordered = await service.ReorderAsync(owner, workspace, project,
            initial.Reverse().Select(Version).ToArray());
        Assert.Equal(initial.Reverse().Select(status => status.Id),
            reordered.Value!.Select(status => status.Id));
        Assert.Equal(WorkItemResultStatus.Conflict,
            (await service.ReorderAsync(owner, workspace, project, initial.Select(Version).ToArray())).Status);
    }

    [Fact]
    public async Task ReplaceStatusMovesDeletedSubtaskAndRecordsActivity()
    {
        var (scenario, project) = await CreateProjectAsync();
        var workspace = scenario.TeamWorkspaceId;
        var owner = scenario.OwnerUserId;
        await using var context = database.CreateContext();
        var authorization = new WorkspaceAuthorizationService(context);
        var tasks = new TaskService(context, authorization, TimeProvider.System);
        var service = Service(context);
        var review = (await service.CreateAsync(owner, workspace, project, "Review", "purple", "in_progress")).Value!;
        var done = (await service.ListAsync(owner, workspace, project)).Value!.Single(status => status.Category == "done");
        var parent = (await tasks.CreateAsync(scenario.MemberUserId, workspace, project,
            new("Parent", null, "none", review.Id, null, null, null, null))).Value!;
        var child = (await tasks.CreateAsync(scenario.MemberUserId, workspace, project,
            new("Child", null, "none", review.Id, null, null, null, parent.Id))).Value!;
        var deleted = (await tasks.DeleteAsync(scenario.MemberUserId, workspace, child.Id, child.RowVersion)).Value!;

        var impact = (await service.DeleteImpactAsync(owner, workspace, project, review.Id)).Value!;
        Assert.Equal(2, impact.TaskCount);
        var request = new DeleteProjectTaskStatus(impact.RowVersion, impact.TaskCount, Version(done), false);
        Assert.Equal(WorkItemResultStatus.Invalid,
            (await service.DeleteAsync(owner, workspace, project, review.Id, request)).Status);
        Assert.Equal(WorkItemResultStatus.Conflict,
            (await service.DeleteAsync(owner, workspace, project, review.Id,
                request with { ExpectedTaskCount = 1, ConfirmCategoryChange = true })).Status);
        Assert.Equal(WorkItemResultStatus.Success,
            (await service.DeleteAsync(owner, workspace, project, review.Id,
                request with { ConfirmCategoryChange = true })).Status);

        var affected = await context.Tasks.IgnoreQueryFilters().AsNoTracking()
            .Where(task => task.ProjectId == project).ToDictionaryAsync(task => task.Id);
        Assert.Equal(2, affected.Count);
        Assert.All(affected.Values, task => Assert.Equal(done.Id, task.StatusId));
        Assert.Equal(parent.RowVersion + 1, affected[parent.Id].RowVersion);
        Assert.Equal(deleted.RowVersion + 1, affected[child.Id].RowVersion);
        Assert.Equal(parent.Id, affected[child.Id].ParentTaskId);
        Assert.NotNull(affected[child.Id].DeletedAt);
        var logs = await context.TaskActivityLogs.AsNoTracking()
            .Where(log => log.ActorUserId == owner && log.EventType == TaskActivityTypes.Updated)
            .ToListAsync();
        Assert.Equal(2, logs.Count);
        Assert.All(logs, log =>
        {
            var status = log.Details.RootElement.GetProperty("changes").GetProperty("status");
            Assert.Equal(review.Id, status.GetProperty("from").GetProperty("id").GetGuid());
            Assert.Equal(done.Id, status.GetProperty("to").GetProperty("id").GetGuid());
        });
        Assert.False(await context.ProjectTaskStatuses.AnyAsync(status => status.Id == review.Id));
    }

    [Fact]
    public async Task FailedStatusDeleteRollsBackTaskMovesAndActivity()
    {
        var (scenario, project) = await CreateProjectAsync();
        var workspace = scenario.TeamWorkspaceId;
        var owner = scenario.OwnerUserId;
        await using var context = database.CreateContext();
        var tasks = new TaskService(context, new WorkspaceAuthorizationService(context), TimeProvider.System);
        var service = Service(context);
        var review = (await service.CreateAsync(owner, workspace, project, "Review", "purple", "in_progress")).Value!;
        var replacement = (await service.ListAsync(owner, workspace, project)).Value!
            .Single(status => status.Id != review.Id && status.Category == "in_progress");
        var task = (await tasks.CreateAsync(owner, workspace, project,
            new("Task", null, "none", review.Id, null, null, null, null))).Value!;

        await database.ExecuteAsMigratorAsync("""
            CREATE FUNCTION public.reject_status_delete_for_test() RETURNS trigger
            LANGUAGE plpgsql AS $$
            BEGIN
                RAISE EXCEPTION 'Test rejects deletion';
            END;
            $$;
            CREATE TRIGGER reject_status_delete_for_test
            BEFORE DELETE ON public.project_task_statuses
            FOR EACH ROW EXECUTE FUNCTION public.reject_status_delete_for_test();
            """);
        try
        {
            var error = await Assert.ThrowsAsync<DbUpdateException>(
                () => service.DeleteAsync(owner, workspace, project, review.Id,
                    new(review.RowVersion, 1, Version(replacement), false)));
            Assert.Equal("Test rejects deletion", Assert.IsType<PostgresException>(error.InnerException).MessageText);

            await using var check = database.CreateContext();
            var unchanged = await check.Tasks.SingleAsync(item => item.Id == task.Id);
            Assert.Equal(review.Id, unchanged.StatusId);
            Assert.Equal(task.RowVersion, unchanged.RowVersion);
            Assert.True(await check.ProjectTaskStatuses.AnyAsync(status => status.Id == review.Id));
            Assert.False(await check.TaskActivityLogs.AnyAsync(log =>
                log.TaskId == task.Id && log.EventType == TaskActivityTypes.Updated));
        }
        finally
        {
            await database.ExecuteAsMigratorAsync("""
                DROP TRIGGER reject_status_delete_for_test ON public.project_task_statuses;
                DROP FUNCTION public.reject_status_delete_for_test();
                """);
        }
    }

    private async Task<(WorkItemScenario Scenario, Guid Project)> CreateProjectAsync()
    {
        var scenario = await WorkItemScenario.CreateAsync(database, DateTimeOffset.UtcNow);
        await using var context = database.CreateContext();
        var projects = new ProjectService(context, new WorkspaceAuthorizationService(context), TimeProvider.System);
        var result = await projects.CreateAsync(scenario.OwnerUserId, scenario.TeamWorkspaceId, "Board", null);
        return (scenario, result.Value!.Id);
    }

    private static ProjectTaskStatusService Service(TempoDeskIdentityDbContext context) =>
        new(context, new WorkspaceAuthorizationService(context), TimeProvider.System);

    private static ExpectedStatus Version(ProjectTaskStatusSummary status) =>
        new(status.Id, status.RowVersion);
}
