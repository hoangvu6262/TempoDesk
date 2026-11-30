using Microsoft.EntityFrameworkCore;
using Npgsql;
using TempoDesk.Application.WorkItems;
using TempoDesk.Infrastructure.Identity;
using TempoDesk.Infrastructure.WorkItems;
using TempoDesk.Infrastructure.Workspaces;
using TempoDesk.Tests.Database;

namespace TempoDesk.Tests.WorkItems;

[Collection(PostgreSqlTestGroup.Name)]
public sealed class ProjectSprintTests(PostgreSqlFixture database) : IAsyncLifetime
{
    public Task InitializeAsync() => database.ResetAsync();
    public Task DisposeAsync() => Task.CompletedTask;

    [Fact]
    public async Task BoardPositionIsScopedToSprint()
    {
        var scenario = await ArrangeAsync();
        await using var context = database.CreateContext();
        var sprint = await StartDraftAsync(context, scenario);
        var first = await CreateTaskAsync(context, scenario, "First");
        var moving = await CreateTaskAsync(context, scenario, "Moving");
        var backlog = await CreateTaskAsync(context, scenario, "Backlog");
        await AssignAsync(context, scenario, first, sprint.Id);
        await AssignAsync(context, scenario, moving, sprint.Id);
        var tasks = Tasks(context);
        var listed = (await tasks.ListAsync(scenario.Member, scenario.Workspace, scenario.Project)).Value!;
        moving = listed.Single(item => item.Id == moving.Id);

        static TaskPatch Before(Guid? anchor) =>
            new(default, default, default, default, default, default,
                default, default, new TaskBoardPosition(anchor));

        Assert.Equal(WorkItemResultStatus.Invalid,
            (await tasks.UpdateAsync(scenario.Member, scenario.Workspace, moving.Id,
                Before(backlog.Id), moving.RowVersion)).Status);
        Assert.Equal(WorkItemResultStatus.Forbidden,
            (await tasks.UpdateAsync(scenario.Viewer, scenario.Workspace, moving.Id,
                Before(first.Id), moving.RowVersion)).Status);
        var reordered = (await tasks.UpdateAsync(scenario.Member, scenario.Workspace, moving.Id,
            Before(first.Id), moving.RowVersion)).Value!;
        Assert.Equal(sprint.Id, reordered.SprintId);
        Assert.Equal(WorkItemResultStatus.Conflict,
            (await tasks.UpdateAsync(scenario.Member, scenario.Workspace, moving.Id,
                Before(null), moving.RowVersion)).Status);
        var doneStatus = await context.ProjectTaskStatuses.SingleAsync(status =>
            status.ProjectId == scenario.Project && status.Category == WorkItemStatusValues.Done);
        var done = await CreateTaskAsync(context, scenario, "Finished", statusId: doneStatus.Id);
        await AssignAsync(context, scenario, done, sprint.Id);
        var preview = await PreviewAsync(context, scenario, sprint);
        Assert.Equal(WorkItemResultStatus.Success,
            (await CompleteAsync(context, scenario, sprint, preview, null)).Status);
        var snapshot = (await Sprints(context).SnapshotAsync(scenario.Viewer, scenario.Workspace,
            scenario.Project, sprint.Id)).Value!;
        Assert.Equal(new[] { moving.Id, first.Id, done.Id }, snapshot.Select(item => item.TaskId));
        var finished = (await tasks.ListAsync(scenario.Member, scenario.Workspace, scenario.Project)).Value!
            .Single(item => item.Id == done.Id);
        Assert.Equal(sprint.Id, finished.SprintId);
        Assert.Equal(WorkItemResultStatus.Conflict,
            (await tasks.UpdateAsync(scenario.Member, scenario.Workspace, finished.Id,
                Before(null), finished.RowVersion)).Status);
    }

    [Fact]
    public async Task MigrationCreatesSprintStorageAndNullableTaskMembership()
    {
        await using var context = database.CreateContext();
        var hasSprintTable = await context.Database.SqlQuery<bool>($"""
            SELECT to_regclass('public.project_sprints') IS NOT NULL AS "Value"
            """).SingleAsync();
        Assert.True(hasSprintTable);
        var nullable = await context.Database.SqlQuery<string>($"""
            SELECT is_nullable::text AS "Value" FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'tasks' AND column_name = 'sprint_id'
            """).SingleAsync();
        Assert.Equal("YES", nullable);
    }

    [Fact]
    public async Task ConcurrentStartsAllowOneActiveSprint()
    {
        var scenario = await ArrangeAsync();
        await using var setup = database.CreateContext();
        var first = await DraftAsync(setup, scenario, "First");
        var second = await DraftAsync(setup, scenario, "Second");
        await using var left = database.CreateContext();
        await using var right = database.CreateContext();

        var results = await Task.WhenAll(
            Sprints(left).StartAsync(scenario.Owner, scenario.Workspace, scenario.Project, first.Id, first.RowVersion),
            Sprints(right).StartAsync(scenario.Admin, scenario.Workspace, scenario.Project, second.Id, second.RowVersion));

        var started = Assert.Single(results, result => result.Status == WorkItemResultStatus.Success).Value!;
        Assert.Single(results, result => result.Status == WorkItemResultStatus.Conflict);
        Assert.Equal(SprintStatuses.Active, started.Status);
        Assert.Equal(TimeSpan.Zero, started.StartedAt!.Value.Offset);
        Assert.Equal(2, started.RowVersion);
        var losingId = started.Id == first.Id ? second.Id : first.Id;
        var violation = await Assert.ThrowsAsync<PostgresException>(() =>
            setup.Database.ExecuteSqlInterpolatedAsync($"""
                UPDATE public.project_sprints SET status = 'active', started_at = CURRENT_TIMESTAMP
                WHERE id = {losingId}
                """));
        Assert.Equal("uq_project_sprints_one_active", violation.ConstraintName);
    }

    [Fact]
    public async Task MovingTaskKeepsItsTimestampWhenDatabaseClockIsBehind()
    {
        var scenario = await ArrangeAsync();
        await using var context = database.CreateContext();
        var sprint = await DraftAsync(context, scenario, "Draft");
        var ahead = new DateTimeOffset(DateTime.UtcNow.Date.AddDays(1), TimeSpan.Zero).AddTicks(9);
        var tasks = new TaskService(context, new WorkspaceAuthorizationService(context),
            new FixedTimeProvider(ahead));
        var task = Assert.IsType<TaskSummary>((await tasks.CreateAsync(scenario.Member, scenario.Workspace,
            scenario.Project, new("Move me", null, "none", null, null, null, null, null))).Value);

        var moved = Assert.IsType<TaskSummary>((await Sprints(context).MoveTaskAsync(scenario.Member,
            scenario.Workspace, scenario.Project, task.Id, task.RowVersion, sprint.Id)).Value);

        Assert.Equal(sprint.Id, moved.SprintId);
        Assert.Equal(moved.CreatedAt, moved.UpdatedAt);
        Assert.True(moved.RowVersion > task.RowVersion);
    }

    [Fact]
    public async Task MovesInheritSprintAndRejectStaleOrForeignDestinations()
    {
        var scenario = await ArrangeAsync();
        await using var context = database.CreateContext();
        var sprint = await DraftAsync(context, scenario, "Sprint");
        var other = await DraftAsync(context, scenario with { Project = scenario.OtherProject }, "Other");
        var parent = await CreateTaskAsync(context, scenario, "Parent");
        var child = await CreateTaskAsync(context, scenario, "Child", parent.Id);
        var service = Sprints(context);
        var foreign = await service.MoveTaskAsync(scenario.Member, scenario.Workspace, scenario.Project,
            parent.Id, parent.RowVersion, other.Id);
        Assert.Equal(WorkItemResultStatus.Invalid, foreign.Status);
        var violation = await Assert.ThrowsAsync<PostgresException>(() =>
            context.Database.ExecuteSqlInterpolatedAsync($"""
                UPDATE public.tasks SET sprint_id = {other.Id} WHERE id = {parent.Id}
                """));
        Assert.Equal("fk_tasks_project_sprint", violation.ConstraintName);

        var moved = (await service.MoveTaskAsync(scenario.Member, scenario.Workspace, scenario.Project,
            parent.Id, parent.RowVersion, sprint.Id)).Value!;
        Assert.Equal(sprint.Id, moved.SprintId);
        Assert.True(moved.RowVersion > parent.RowVersion);
        var movedChild = (await Tasks(context).GetAsync(scenario.Member, scenario.Workspace, child.Id)).Value!;
        Assert.Equal(sprint.Id, movedChild.SprintId);
        Assert.Equal(sprint.Id, (await CreateTaskAsync(context, scenario, "New Child", parent.Id)).SprintId);

        Assert.Equal(WorkItemResultStatus.Conflict,
            (await service.MoveTaskAsync(scenario.Member, scenario.Workspace, scenario.Project, parent.Id,
                parent.RowVersion, null)).Status);
        Assert.Equal(WorkItemResultStatus.Invalid,
            (await service.MoveTaskAsync(scenario.Member, scenario.Workspace, scenario.Project, child.Id,
                movedChild.RowVersion, null)).Status);
        Assert.Equal(WorkItemResultStatus.Invalid,
            (await service.DeleteAsync(scenario.Owner, scenario.Workspace, scenario.Project, sprint.Id,
                sprint.RowVersion)).Status);

        var newParent = await CreateTaskAsync(context, scenario, "Other parent");
        var reparented = (await Tasks(context).UpdateAsync(scenario.Member, scenario.Workspace, child.Id,
            new(default, default, default, default, default, default, default, new(true, newParent.Id)),
            movedChild.RowVersion)).Value!;
        Assert.Null(reparented.SprintId);
        Assert.Equal(newParent.Id, reparented.ParentTaskId);
        Assert.Equal(sprint.Id, (await Tasks(context).GetAsync(scenario.Member, scenario.Workspace, parent.Id)).Value!.SprintId);
    }

    [Fact]
    public async Task CompletionRejectsBlockedAndStaleTreesThenCarriesAllUnfinishedTreeMembers()
    {
        var scenario = await ArrangeAsync();
        await using var context = database.CreateContext();
        var service = Sprints(context);
        var taskService = Tasks(context);
        var done = await context.ProjectTaskStatuses.SingleAsync(status => status.ProjectId == scenario.Project &&
            status.Category == WorkItemStatusValues.Done);
        var next = await DraftAsync(context, scenario, "Next");
        var foreignDraft = await DraftAsync(context, scenario with { Project = scenario.OtherProject }, "Foreign");
        var active = await StartDraftAsync(context, scenario);
        var finished = await CreateTaskAsync(context, scenario, "Done parent", statusId: done.Id);
        await AssignAsync(context, scenario, finished, active.Id);
        var blocked = await CreateTaskAsync(context, scenario, "Open child", finished.Id);
        var unfinished = await CreateTaskAsync(context, scenario, "Open parent");
        await AssignAsync(context, scenario, unfinished, active.Id);
        var carriedDone = await CreateTaskAsync(context, scenario, "Done child", unfinished.Id, done.Id);
        var deleted = await CreateTaskAsync(context, scenario, "Deleted child", unfinished.Id);
        Assert.Equal(WorkItemResultStatus.Success,
            (await taskService.DeleteAsync(scenario.Member, scenario.Workspace, deleted.Id, deleted.RowVersion)).Status);

        var preview = await PreviewAsync(context, scenario, active);
        Assert.Equal([finished.Id], preview.BlockedParentIds);
        var rejected = await CompleteAsync(context, scenario, active, preview, next.Id);
        Assert.Equal(WorkItemResultStatus.Invalid, rejected.Status);
        Assert.Null((await service.SnapshotAsync(scenario.Owner, scenario.Workspace, scenario.Project, active.Id)).Value);

        Assert.Equal(WorkItemResultStatus.Success, (await taskService.UpdateAsync(scenario.Member, scenario.Workspace,
            blocked.Id, new(default, default, default, new(true, done.Id), default, default, default, default),
            blocked.RowVersion)).Status);
        Assert.Equal(WorkItemResultStatus.Conflict, (await CompleteAsync(context, scenario, active, preview, next.Id)).Status);
        preview = await PreviewAsync(context, scenario, active);
        Assert.Empty(preview.BlockedParentIds);
        Assert.Equal(2, preview.DoneCount);
        Assert.Equal(2, preview.CarriedCount);
        Assert.Equal(3, preview.FinishedCount);
        Assert.Equal(1, preview.UnfinishedCount);
        Assert.Equal(WorkItemResultStatus.Invalid, (await CompleteAsync(context, scenario, active, preview, foreignDraft.Id)).Status);

        var completed = (await CompleteAsync(context, scenario, active, preview, next.Id)).Value!;
        Assert.Equal(SprintStatuses.Completed, completed.Status);
        Assert.Equal(scenario.Owner, completed.CompletedByUserId);
        Assert.Equal(TimeSpan.Zero, completed.CompletedAt!.Value.Offset);
        Assert.Equal(WorkItemResultStatus.Conflict, (await CompleteAsync(context, scenario, active, preview, next.Id)).Status);
        Assert.Equal(WorkItemResultStatus.Conflict,
            (await service.UpdateAsync(scenario.Owner, scenario.Workspace, scenario.Project, completed.Id,
                completed.RowVersion, new("Read only", null, null, null))).Status);
        var tasks = await context.Tasks.IgnoreQueryFilters().AsNoTracking()
            .Where(task => task.ProjectId == scenario.Project).ToDictionaryAsync(task => task.Id);
        Assert.Equal(completed.Id, tasks[finished.Id].SprintId);
        Assert.Equal(completed.Id, tasks[blocked.Id].SprintId);
        Assert.Equal(next.Id, tasks[unfinished.Id].SprintId);
        Assert.Equal(next.Id, tasks[carriedDone.Id].SprintId);
        Assert.Equal(next.Id, tasks[deleted.Id].SprintId);
        Assert.Equal(done.Id, tasks[carriedDone.Id].StatusId);
        Assert.Equal(WorkItemResultStatus.Conflict,
            (await service.MoveTaskAsync(scenario.Member, scenario.Workspace, scenario.Project, finished.Id,
                tasks[finished.Id].RowVersion, null)).Status);
        Assert.Equal(5, await context.TaskActivityLogs.CountAsync(log => log.EventType == TaskActivityTypes.SprintCompleted));
    }

    [Fact]
    public async Task SnapshotSurvivesStatusReplacementAndProjectArchive()
    {
        var scenario = await ArrangeAsync();
        await using var context = database.CreateContext();
        var service = Sprints(context);
        var statuses = new ProjectTaskStatusService(context, new WorkspaceAuthorizationService(context), TimeProvider.System);
        var shipped = (await statuses.CreateAsync(scenario.Owner, scenario.Workspace, scenario.Project,
            "Shipped", "purple", WorkItemStatusValues.Done)).Value!;
        var active = await StartDraftAsync(context, scenario);
        var item = await CreateTaskAsync(context, scenario, "Deploy", statusId: shipped.Id);
        await AssignAsync(context, scenario, item, active.Id);
        var unfinished = await CreateTaskAsync(context, scenario, "Unfinished");
        await AssignAsync(context, scenario, unfinished, active.Id);

        var stale = await PreviewAsync(context, scenario, active);
        var renamed = (await statuses.UpdateAsync(scenario.Owner, scenario.Workspace, scenario.Project,
            shipped.Id, shipped.RowVersion, "Released", shipped.Color)).Value!;
        Assert.Equal(WorkItemResultStatus.Conflict, (await CompleteAsync(context, scenario, active, stale, null)).Status);
        var preview = await PreviewAsync(context, scenario, active);
        Assert.Equal(WorkItemResultStatus.Success, (await CompleteAsync(context, scenario, active, preview, null)).Status);
        Assert.Null((await Tasks(context).GetAsync(scenario.Member, scenario.Workspace, unfinished.Id)).Value!.SprintId);
        var expected = (await service.SnapshotAsync(scenario.Viewer, scenario.Workspace, scenario.Project, active.Id)).Value!;
        Assert.Contains(expected, snapshot => snapshot.TaskId == item.Id && snapshot.StatusName == "Released" && !snapshot.Carried);
        Assert.Contains(expected, snapshot => snapshot.TaskId == unfinished.Id && snapshot.Carried && snapshot.DestinationSprintId is null);

        var replacement = await context.ProjectTaskStatuses.AsNoTracking().SingleAsync(status =>
            status.ProjectId == scenario.Project && status.Id != renamed.Id && status.Category == WorkItemStatusValues.Done);
        Assert.Equal(WorkItemResultStatus.Success, (await statuses.UpdateAsync(scenario.Owner, scenario.Workspace, scenario.Project,
            renamed.Id, renamed.RowVersion, "Shipping", "green")).Status);
        Assert.Equal(WorkItemResultStatus.Success, (await statuses.DeleteAsync(scenario.Owner, scenario.Workspace, scenario.Project,
            renamed.Id, new(renamed.RowVersion + 1, 1, new(replacement.Id, replacement.RowVersion), false))).Status);
        var draft = await DraftAsync(context, scenario, "Keep draft");
        Assert.Equal(WorkItemResultStatus.Success, (await Projects(context).ArchiveAsync(scenario.Owner, scenario.Workspace, scenario.Project)).Status);
        Assert.Equal(expected, (await service.SnapshotAsync(scenario.Viewer, scenario.Workspace, scenario.Project, active.Id)).Value);
        Assert.Equal(2, (await service.ListAsync(scenario.Viewer, scenario.Workspace, scenario.Project)).Value!.Count);
        Assert.Equal(WorkItemResultStatus.Conflict,
            (await service.StartAsync(scenario.Owner, scenario.Workspace, scenario.Project, draft.Id, draft.RowVersion)).Status);
        Assert.Equal(WorkItemResultStatus.Conflict,
            (await service.MoveTaskAsync(scenario.Member, scenario.Workspace, scenario.Project,
                unfinished.Id, unfinished.RowVersion, draft.Id)).Status);
    }

    [Fact]
    public async Task ActivityFailureRollsBackCompletionAndAllowsRetry()
    {
        var scenario = await ArrangeAsync();
        await using var context = database.CreateContext();
        var sprint = await StartDraftAsync(context, scenario);
        var task = await CreateTaskAsync(context, scenario, "Carry over");
        await AssignAsync(context, scenario, task, sprint.Id);
        var preview = await PreviewAsync(context, scenario, sprint);
        await database.ExecuteAsMigratorAsync("""
            CREATE FUNCTION public.reject_sprint_completion_test() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                IF NEW.event_type = 'sprint_completed' THEN
                    RAISE EXCEPTION 'Test completion failure';
                END IF;
                RETURN NEW;
            END;
            $$;
            CREATE TRIGGER reject_sprint_completion_test
            BEFORE INSERT ON public.task_activity_logs
            FOR EACH ROW EXECUTE FUNCTION public.reject_sprint_completion_test();
            """);
        try
        {
            await Assert.ThrowsAsync<DbUpdateException>(() => CompleteAsync(context, scenario, sprint, preview, null));
            await using var check = database.CreateContext();
            var original = await check.ProjectSprints.SingleAsync(item => item.Id == sprint.Id);
            Assert.Equal(sprint.RowVersion, original.RowVersion);
            Assert.Equal(SprintStatuses.Active, original.Status);
            Assert.Null(original.CompletionSnapshot);
            Assert.Equal(sprint.Id, (await check.Tasks.SingleAsync(item => item.Id == task.Id)).SprintId);
            Assert.False(await check.TaskActivityLogs.AnyAsync(item => item.EventType == TaskActivityTypes.SprintCompleted));
        }
        finally
        {
            await database.ExecuteAsMigratorAsync("""
                DROP TRIGGER reject_sprint_completion_test ON public.task_activity_logs;
                DROP FUNCTION public.reject_sprint_completion_test();
                """);
        }
        await using var retry = database.CreateContext();
        Assert.Equal(WorkItemResultStatus.Success, (await CompleteAsync(retry, scenario, sprint, preview, null)).Status);
    }

    [Fact]
    public async Task DraftValidationAndPermissionsRespectWorkspaceRoles()
    {
        var scenario = await ArrangeAsync();
        await using var context = database.CreateContext();
        var service = Sprints(context);
        var invalid = await service.CreateAsync(scenario.Owner, scenario.Workspace, scenario.Project,
            new("Invalid", null, new(2026, 12, 4), new(2026, 12, 3)));
        Assert.Equal(WorkItemResultStatus.Invalid, invalid.Status);
        Assert.Contains("endDate", invalid.Errors!);
        var draft = await DraftAsync(context, scenario, "Valid");
        var task = await CreateTaskAsync(context, scenario, "Task");
        Assert.Equal(WorkItemResultStatus.Forbidden,
            (await service.CreateAsync(scenario.Member, scenario.Workspace, scenario.Project, new("Denied", null, null, null))).Status);
        Assert.Equal(WorkItemResultStatus.Forbidden,
            (await service.CreateAsync(scenario.Viewer, scenario.Workspace, scenario.Project, new("Denied", null, null, null))).Status);
        Assert.Equal(WorkItemResultStatus.Forbidden,
            (await service.MoveTaskAsync(scenario.Viewer, scenario.Workspace, scenario.Project, task.Id, task.RowVersion, draft.Id)).Status);
        Assert.Equal(WorkItemResultStatus.NotFound,
            (await service.ListAsync(scenario.Outsider, scenario.Workspace, scenario.Project)).Status);
        Assert.Single((await service.ListAsync(scenario.Viewer, scenario.Workspace, scenario.Project)).Value!);
        var updated = (await service.UpdateAsync(scenario.Admin, scenario.Workspace, scenario.Project, draft.Id, draft.RowVersion,
            new(" Updated ", " Goal ", new(2026, 12, 3), new(2026, 12, 4)))).Value!;
        Assert.Equal("Updated", updated.Name);
        Assert.Equal("Goal", updated.Goal);
        Assert.Equal(new DateOnly(2026, 12, 4), updated.EndDate);
        Assert.Equal(WorkItemResultStatus.Success,
            (await service.DeleteAsync(scenario.Admin, scenario.Workspace, scenario.Project, updated.Id, updated.RowVersion)).Status);
    }

    private async Task<Scenario> ArrangeAsync()
    {
        var users = await WorkItemScenario.CreateAsync(database, DateTimeOffset.UtcNow);
        await using var context = database.CreateContext();
        var projects = Projects(context);
        var first = (await projects.CreateAsync(users.OwnerUserId, users.TeamWorkspaceId, "Project", null)).Value!;
        var second = (await projects.CreateAsync(users.OwnerUserId, users.TeamWorkspaceId, "Other", null)).Value!;
        return new(users.TeamWorkspaceId, first.Id, second.Id, users.OwnerUserId, users.AdminUserId,
            users.MemberUserId, users.ViewerUserId, users.UnrelatedUserId);
    }

    private static async Task<SprintSummary> DraftAsync(TempoDeskIdentityDbContext context, Scenario scenario, string name) =>
        Assert.IsType<SprintSummary>((await Sprints(context).CreateAsync(scenario.Owner, scenario.Workspace, scenario.Project,
            new(name, null, null, null))).Value);

    private static async Task<SprintSummary> StartDraftAsync(TempoDeskIdentityDbContext context, Scenario scenario)
    {
        var draft = await DraftAsync(context, scenario, "Current");
        return Assert.IsType<SprintSummary>((await Sprints(context).StartAsync(scenario.Owner, scenario.Workspace, scenario.Project,
            draft.Id, draft.RowVersion)).Value);
    }

    private static async Task<TaskSummary> CreateTaskAsync(
        TempoDeskIdentityDbContext context, Scenario scenario, string title, Guid? parent = null, Guid? statusId = null) =>
        Assert.IsType<TaskSummary>((await Tasks(context).CreateAsync(scenario.Member, scenario.Workspace, scenario.Project,
            new(title, null, "none", statusId, null, null, null, parent))).Value);

    private static async Task AssignAsync(TempoDeskIdentityDbContext context, Scenario scenario, TaskSummary task, Guid sprintId) =>
        Assert.Equal(WorkItemResultStatus.Success, (await Sprints(context).MoveTaskAsync(scenario.Member,
            scenario.Workspace, scenario.Project, task.Id, task.RowVersion, sprintId)).Status);

    private static async Task<SprintCompletionPreview> PreviewAsync(
        TempoDeskIdentityDbContext context, Scenario scenario, SprintSummary sprint) =>
        Assert.IsType<SprintCompletionPreview>((await Sprints(context).PreviewAsync(scenario.Owner, scenario.Workspace,
            scenario.Project, sprint.Id)).Value);

    private static Task<WorkItemResult<SprintSummary>> CompleteAsync(
        TempoDeskIdentityDbContext context, Scenario scenario, SprintSummary sprint,
        SprintCompletionPreview preview, Guid? destination) =>
        Sprints(context).CompleteAsync(scenario.Owner, scenario.Workspace, scenario.Project,
            sprint.Id, sprint.RowVersion, preview.CompletionToken, destination);

    private static ProjectSprintService Sprints(TempoDeskIdentityDbContext context) =>
        new(context, new WorkspaceAuthorizationService(context), TimeProvider.System);

    private static TaskService Tasks(TempoDeskIdentityDbContext context) =>
        new(context, new WorkspaceAuthorizationService(context), TimeProvider.System);

    private static ProjectService Projects(TempoDeskIdentityDbContext context) =>
        new(context, new WorkspaceAuthorizationService(context), TimeProvider.System);

    private sealed class FixedTimeProvider(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }

    private sealed record Scenario(Guid Workspace, Guid Project, Guid OtherProject, Guid Owner,
        Guid Admin, Guid Member, Guid Viewer, Guid Outsider);
}
