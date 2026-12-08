using Microsoft.EntityFrameworkCore;
using TempoDesk.Application.WorkItems;
using TempoDesk.Application.Workspaces;
using TempoDesk.Infrastructure.Identity;
using TempoDesk.Infrastructure.WorkItems;
using TempoDesk.Infrastructure.WorkItems.Persistence;
using TempoDesk.Infrastructure.Workspaces;
using TempoDesk.Tests.Database;

namespace TempoDesk.Tests.WorkItems;

[Collection(PostgreSqlTestGroup.Name)]
public sealed class TaskServiceTests(
    PostgreSqlFixture database) : IAsyncLifetime
{
    private static readonly DateTimeOffset Now =
        new(2026, 11, 17, 1, 0, 0, TimeSpan.Zero);

    public Task InitializeAsync() => database.ResetAsync();
    public Task DisposeAsync() => Task.CompletedTask;

    [Fact]
    public async Task StoryBugAndSubtaskShareTheNextAvailableNumber()
    {
        var scenario = await WorkItemScenario.CreateAsync(database, Now);
        var workspaceId = scenario.TeamWorkspaceId;
        var actor = scenario.MemberUserId;
        var projectId = await SeedProjectAsync(workspaceId, "Delivery");
        await using var context = database.CreateContext();
        var service = Service(context);
        var story = (await service.CreateAsync(actor, workspaceId, projectId,
            Mutation("Story") with { Type = WorkItemTypeValues.Story })).Value!;
        var child = (await service.CreateAsync(actor, workspaceId, projectId,
            Mutation("Child", story.Id))).Value!;
        Assert.Equal("DELI-1", story.Key);
        Assert.Equal("DELI-2", child.Key);

        var invalid = await service.CreateAsync(actor, workspaceId, projectId,
            Mutation("Invalid", story.Id) with { Type = WorkItemTypeValues.Bug });
        Assert.Equal(WorkItemResultStatus.Invalid, invalid.Status);
        Assert.Contains("type", invalid.Errors!);
        var deleted = await service.DeleteAsync(actor, workspaceId, child.Id, child.RowVersion);
        Assert.Equal(WorkItemResultStatus.Success, deleted.Status);

        var left = CreateAsync("Task", WorkItemTypeValues.Task);
        var right = CreateAsync("Bug", WorkItemTypeValues.Bug);
        var created = await Task.WhenAll(left, right);
        Assert.Equal(["DELI-3", "DELI-4"], created.Select(item => item.Key).Order().ToArray());

        var changed = await service.UpdateAsync(actor, workspaceId, story.Id,
            TitlePatch(story.Title) with { Type = new(true, WorkItemTypeValues.Bug) },
            story.RowVersion);
        Assert.Equal(story.Key, changed.Value!.Key);
        Assert.Equal(WorkItemTypeValues.Bug, changed.Value.Type);

        async Task<TaskSummary> CreateAsync(string title, string type)
        {
            await using var writer = database.CreateContext();
            return Assert.IsType<TaskSummary>((await Service(writer).CreateAsync(
                actor, workspaceId, projectId, Mutation(title) with { Type = type })).Value);
        }
    }

    [Fact]
    public async Task MemberCreatesParentAndOneLevelSubtask()
    {
        var scenario = await WorkItemScenario.CreateAsync(database, Now);
        var projectId = await SeedProjectAsync(
            scenario.TeamWorkspaceId, "Delivery");
        await using var context = database.CreateContext();
        var service = Service(context);

        var parent = await service.CreateAsync(
            scenario.MemberUserId, scenario.TeamWorkspaceId, projectId,
            Mutation("Parent"));
        var child = await service.CreateAsync(
            scenario.MemberUserId, scenario.TeamWorkspaceId, projectId,
            Mutation("Child", parent.Value!.Id));

        Assert.Equal(WorkItemResultStatus.Success, parent.Status);
        Assert.Equal(WorkItemResultStatus.Success, child.Status);
        Assert.Equal(parent.Value.Id, child.Value!.ParentTaskId);
        Assert.Equal("DELI-1", parent.Value.Key);
        Assert.Equal("DELI-2", child.Value.Key);
        Assert.Equal("subtask", child.Value.Type);
    }

    [Fact]
    public async Task ReporterRemainsTheCreatorWhenAnotherMemberUpdatesTask()
    {
        var scenario = await WorkItemScenario.CreateAsync(database, Now);
        var projectId = await SeedProjectAsync(scenario.TeamWorkspaceId, "Delivery");
        await using var context = database.CreateContext();
        var reporterEmail = await context.Users
            .Where(user => user.Id == scenario.MemberUserId)
            .Select(user => user.Email)
            .SingleAsync();
        var service = Service(context);
        var created = (await service.CreateAsync(
            scenario.MemberUserId, scenario.TeamWorkspaceId, projectId,
            Mutation("Reported task"))).Value!;
        var updated = (await service.UpdateAsync(
            scenario.OwnerUserId, scenario.TeamWorkspaceId, created.Id,
            TitlePatch("Updated by owner"), created.RowVersion)).Value!;
        var listed = (await service.ListAsync(
            scenario.OwnerUserId, scenario.TeamWorkspaceId, projectId)).Value!;

        Assert.NotNull(reporterEmail);
        Assert.Equal(reporterEmail, created.ReporterEmail);
        Assert.Equal(reporterEmail, updated.ReporterEmail);
        Assert.Equal(reporterEmail, Assert.Single(listed).ReporterEmail);
    }

    [Fact]
    public async Task CreateTaskUsesMatchingApplicationTimestampsAtDatabasePrecision()
    {
        var scenario = await WorkItemScenario.CreateAsync(database, Now);
        var projectId = await SeedProjectAsync(
            scenario.TeamWorkspaceId, "Delivery");
        var future = DateTimeOffset.UtcNow.AddMinutes(1);
        var expectedTimestamp = DateTimeOffset.FromUnixTimeSeconds(future.ToUnixTimeSeconds())
            .AddMicroseconds(123_456);
        await using var context = database.CreateContext();
        var service = Service(context, expectedTimestamp.AddTicks(9));

        var result = await service.CreateAsync(
            scenario.MemberUserId,
            scenario.TeamWorkspaceId,
            projectId,
            Mutation("Timestamped task"));

        Assert.Equal(WorkItemResultStatus.Success, result.Status);
        var task = Assert.IsType<TaskSummary>(result.Value);
        Assert.Equal(expectedTimestamp, task.CreatedAt);
        Assert.Equal(expectedTimestamp, task.UpdatedAt);

        var saved = await context.Tasks.AsNoTracking().SingleAsync(item => item.Id == task.Id);
        Assert.Equal(task.CreatedAt, saved.CreatedAt);
        Assert.Equal(task.UpdatedAt, saved.UpdatedAt);
    }

    [Fact]
    public async Task ViewerCannotCreateOrUpdateTask()
    {
        var scenario = await WorkItemScenario.CreateAsync(database, Now);
        var projectId = await SeedProjectAsync(
            scenario.TeamWorkspaceId, "Delivery");
        await using var context = database.CreateContext();
        var service = Service(context);

        var result = await service.CreateAsync(
            scenario.ViewerUserId, scenario.TeamWorkspaceId, projectId,
            Mutation("Denied"));

        Assert.Equal(WorkItemResultStatus.Forbidden, result.Status);
    }

    [Theory]
    [InlineData(WorkspaceRoles.Owner, true)]
    [InlineData(WorkspaceRoles.Admin, true)]
    [InlineData(WorkspaceRoles.Member, true)]
    [InlineData(WorkspaceRoles.Viewer, false)]
    public async Task CreateTaskFollowsPermissionMatrix(
        string role,
        bool allowed)
    {
        var scenario = await WorkItemScenario.CreateAsync(database, Now);
        var projectId = await SeedProjectAsync(
            scenario.TeamWorkspaceId, "Delivery");
        await using var context = database.CreateContext();

        var result = await Service(context).CreateAsync(
            scenario.UserForRole(role),
            scenario.TeamWorkspaceId,
            projectId,
            Mutation(role));

        Assert.Equal(
            allowed ? WorkItemResultStatus.Success :
                WorkItemResultStatus.Forbidden,
            result.Status);
    }

    [Fact]
    public async Task RemovedMemberAndForeignOrArchivedTaskReturnNotFound()
    {
        var scenario = await WorkItemScenario.CreateAsync(database, Now);
        var teamProject = await SeedProjectAsync(
            scenario.TeamWorkspaceId, "Team");
        var otherProject = await SeedProjectAsync(
            scenario.OtherWorkspaceId, "Other");
        await using var context = database.CreateContext();
        var teamTask = await Service(context).CreateAsync(
            scenario.MemberUserId,
            scenario.TeamWorkspaceId,
            teamProject,
            Mutation("Team task"));
        var foreignTask = new WorkTask
        {
            Id = Guid.NewGuid(),
            WorkspaceId = scenario.OtherWorkspaceId,
            ProjectId = otherProject,
            Number = 1,
            CreatedByUserId = scenario.UnrelatedUserId,
            Title = "Foreign",
            StatusId = await context.ProjectTaskStatuses
                .Where(status => status.ProjectId == otherProject && status.IsDefault)
                .Select(status => status.Id).SingleAsync(),
            SortKey = 1000m,
            CreatedAt = Now,
            UpdatedAt = Now
        };
        context.Tasks.Add(foreignTask);
        var membership = await context.WorkspaceMembers.SingleAsync(member =>
            member.WorkspaceId == scenario.TeamWorkspaceId &&
            member.UserId == scenario.MemberUserId);
        membership.RemovedAt = Now;
        await context.SaveChangesAsync();

        var removed = await Service(context).GetAsync(
            scenario.MemberUserId,
            scenario.TeamWorkspaceId,
            teamTask.Value!.Id);
        var foreign = await Service(context).GetAsync(
            scenario.OwnerUserId,
            scenario.TeamWorkspaceId,
            foreignTask.Id);
        var project = await context.Projects.SingleAsync(item =>
            item.Id == teamProject);
        project.ArchivedAt = Now;
        await context.SaveChangesAsync();
        var archived = await Service(context).GetAsync(
            scenario.OwnerUserId,
            scenario.TeamWorkspaceId,
            teamTask.Value.Id);

        Assert.Equal(WorkItemResultStatus.NotFound, removed.Status);
        Assert.Equal(WorkItemResultStatus.NotFound, foreign.Status);
        Assert.Equal(WorkItemResultStatus.NotFound, archived.Status);
    }

    [Fact]
    public async Task ParentFromAnotherProjectOrSubtaskIsInvalid()
    {
        var scenario = await WorkItemScenario.CreateAsync(database, Now);
        var firstProject = await SeedProjectAsync(
            scenario.TeamWorkspaceId, "First");
        var secondProject = await SeedProjectAsync(
            scenario.TeamWorkspaceId, "Second");
        await using var context = database.CreateContext();
        var service = Service(context);
        var parent = await service.CreateAsync(
            scenario.MemberUserId, scenario.TeamWorkspaceId, firstProject,
            Mutation("Parent"));
        var child = await service.CreateAsync(
            scenario.MemberUserId, scenario.TeamWorkspaceId, firstProject,
            Mutation("Child", parent.Value!.Id));

        var wrongProject = await service.CreateAsync(
            scenario.MemberUserId, scenario.TeamWorkspaceId, secondProject,
            Mutation("Wrong", parent.Value.Id));
        var grandchild = await service.CreateAsync(
            scenario.MemberUserId, scenario.TeamWorkspaceId, firstProject,
            Mutation("Grandchild", child.Value!.Id));
        var otherRoot = await service.CreateAsync(
            scenario.MemberUserId, scenario.TeamWorkspaceId, firstProject,
            Mutation("Other root"));
        var reparentedParent = await service.UpdateAsync(
            scenario.MemberUserId,
            scenario.TeamWorkspaceId,
            parent.Value.Id,
            new TaskPatch(
                default, default, default, default, default, default, default,
                new(true, otherRoot.Value!.Id)),
            parent.Value.RowVersion);

        Assert.Equal(WorkItemResultStatus.Invalid, wrongProject.Status);
        Assert.Contains("parentTaskId", wrongProject.Errors!.Keys);
        Assert.Equal(WorkItemResultStatus.Invalid, grandchild.Status);
        Assert.Contains("parentTaskId", grandchild.Errors!.Keys);
        Assert.Equal(WorkItemResultStatus.Invalid, reparentedParent.Status);
        Assert.Contains("parentTaskId", reparentedParent.Errors!.Keys);
    }

    [Fact]
    public async Task BoardMovePersistsStatusAndPosition()
    {
        var scenario = await WorkItemScenario.CreateAsync(database, Now);
        var projectId = await SeedProjectAsync(scenario.TeamWorkspaceId, "Board");
        await using var context = database.CreateContext();
        var service = Service(context);
        var actor = scenario.MemberUserId;
        var workspace = scenario.TeamWorkspaceId;
        var first = (await service.CreateAsync(actor, workspace, projectId,
            Mutation("First"))).Value!;
        var second = (await service.CreateAsync(actor, workspace, projectId,
            Mutation("Second"))).Value!;

        var moved = await service.UpdateAsync(actor, workspace, second.Id,
            new TaskPatch(default, default, default, default, default, default,
                default, default, new TaskBoardPosition(first.Id)),
            second.RowVersion);
        Assert.Equal(WorkItemResultStatus.Success, moved.Status);
        var reordered = await service.ListAsync(actor, workspace, projectId);
        Assert.Equal(new[] { second.Id, first.Id },
            reordered.Value!.Select(task => task.Id));

        var done = await context.ProjectTaskStatuses.SingleAsync(status =>
            status.ProjectId == projectId && status.Category == WorkItemStatusValues.Done);
        var completed = await service.UpdateAsync(actor, workspace, second.Id,
            new TaskPatch(default, default, default,
                new(true, done.Id), default, default, default,
                default, new TaskBoardPosition(null)), moved.Value!.RowVersion);
        Assert.Equal(WorkItemResultStatus.Success, completed.Status);
        var saved = await service.ListAsync(actor, workspace, projectId);
        Assert.Equal(done.Id,
            saved.Value!.Single(task => task.Id == second.Id).Status.Id);
    }

    [Fact]
    public async Task BoardMoveOrdersSubtasksWithinTheirParent()
    {
        var scenario = await WorkItemScenario.CreateAsync(database, Now);
        var workspace = scenario.TeamWorkspaceId;
        var project = await SeedProjectAsync(workspace, "Grouped board");
        var actor = scenario.MemberUserId;
        await using var context = database.CreateContext();
        var service = Service(context);
        var parent = (await service.CreateAsync(actor, workspace, project, Mutation("Parent"))).Value!;
        var other = (await service.CreateAsync(actor, workspace, project, Mutation("Other parent"))).Value!;
        var done = await context.ProjectTaskStatuses.SingleAsync(status =>
            status.ProjectId == project && status.Category == WorkItemStatusValues.Done);
        var child = (await service.CreateAsync(actor, workspace, project,
            Mutation("Child") with { ParentTaskId = parent.Id, Type = WorkItemTypeValues.Subtask })).Value!;
        var sibling = (await service.CreateAsync(actor, workspace, project,
            Mutation("Sibling") with { ParentTaskId = parent.Id, Type = WorkItemTypeValues.Subtask, StatusId = done.Id })).Value!;
        var unrelated = (await service.CreateAsync(actor, workspace, project,
            Mutation("Unrelated") with { ParentTaskId = other.Id, Type = WorkItemTypeValues.Subtask, StatusId = done.Id })).Value!;

        TaskPatch MoveBefore(Guid id) => new(default, default, default,
            new(true, done.Id), default, default, default, default, new TaskBoardPosition(id));

        var invalid = await service.UpdateAsync(actor, workspace, child.Id,
            MoveBefore(unrelated.Id), child.RowVersion);
        Assert.Equal(WorkItemResultStatus.Invalid, invalid.Status);
        var moved = await service.UpdateAsync(actor, workspace, child.Id,
            MoveBefore(sibling.Id), child.RowVersion);
        Assert.Equal(WorkItemResultStatus.Success, moved.Status);
        Assert.Equal(parent.Id, moved.Value!.ParentTaskId);
        Assert.Equal(done.Id, moved.Value.Status.Id);
        var saved = await service.ListAsync(actor, workspace, project);
        Assert.Equal(new[] { child.Id, sibling.Id },
            saved.Value!.Where(task => task.ParentTaskId == parent.Id).Select(task => task.Id));
    }

    [Fact]
    public async Task StaleUpdateReturnsConflictWithoutOverwriting()
    {
        var scenario = await WorkItemScenario.CreateAsync(database, Now);
        var projectId = await SeedProjectAsync(
            scenario.TeamWorkspaceId, "Delivery");
        long originalVersion;
        Guid taskId;
        await using (var create = database.CreateContext())
        {
            var result = await Service(create).CreateAsync(
                scenario.MemberUserId, scenario.TeamWorkspaceId, projectId,
                Mutation("Original"));
            taskId = result.Value!.Id;
            originalVersion = result.Value.RowVersion;
            var storedVersion = await create.Tasks.AsNoTracking()
                .Where(task => task.Id == taskId)
                .Select(task => task.RowVersion)
                .SingleAsync();
            Assert.Equal(storedVersion, originalVersion);
        }

        await using (var first = database.CreateContext())
        {
            var result = await Service(first).UpdateAsync(
                scenario.MemberUserId, scenario.TeamWorkspaceId, taskId,
                TitlePatch("First"), originalVersion);
            Assert.Equal(WorkItemResultStatus.Success, result.Status);
        }

        await using (var stale = database.CreateContext())
        {
            var result = await Service(stale).UpdateAsync(
                scenario.MemberUserId, scenario.TeamWorkspaceId, taskId,
                TitlePatch("Stale"), originalVersion);
            Assert.Equal(WorkItemResultStatus.Conflict, result.Status);
            Assert.True(result.CurrentRowVersion > originalVersion);
        }

        await using var verification = database.CreateContext();
        Assert.Equal("First", (await verification.Tasks.SingleAsync(
            task => task.Id == taskId)).Title);
    }

    [Fact]
    public async Task DeleteRestoreUsesTimestampMatchedChildCascade()
    {
        var scenario = await WorkItemScenario.CreateAsync(database, Now);
        var projectId = await SeedProjectAsync(
            scenario.TeamWorkspaceId, "Delivery");
        await using var context = database.CreateContext();
        var service = Service(context);
        var parent = await service.CreateAsync(
            scenario.MemberUserId, scenario.TeamWorkspaceId, projectId,
            Mutation("Parent"));
        var keptDeleted = await service.CreateAsync(
            scenario.MemberUserId, scenario.TeamWorkspaceId, projectId,
            Mutation("Deleted first", parent.Value!.Id));
        var cascaded = await service.CreateAsync(
            scenario.MemberUserId, scenario.TeamWorkspaceId, projectId,
            Mutation("Cascade", parent.Value.Id));

        await service.DeleteAsync(
            scenario.MemberUserId, scenario.TeamWorkspaceId,
            keptDeleted.Value!.Id, keptDeleted.Value.RowVersion);
        var deletedParent = await service.DeleteAsync(
            scenario.MemberUserId, scenario.TeamWorkspaceId,
            parent.Value.Id, parent.Value.RowVersion);
        var restored = await service.RestoreAsync(
            scenario.MemberUserId, scenario.TeamWorkspaceId,
            parent.Value.Id, deletedParent.Value!.RowVersion);

        var deletedAgain = await service.DeleteAsync(
            scenario.MemberUserId, scenario.TeamWorkspaceId,
            parent.Value.Id, restored.Value!.RowVersion);
        var restoredAgain = await service.RestoreAsync(
            scenario.MemberUserId, scenario.TeamWorkspaceId,
            parent.Value.Id, deletedAgain.Value!.RowVersion);

        Assert.Equal(WorkItemResultStatus.Success, restored.Status);
        Assert.Equal(WorkItemResultStatus.Success, restoredAgain.Status);
        var rows = await context.Tasks.IgnoreQueryFilters()
            .Where(task => task.ProjectId == projectId)
            .ToDictionaryAsync(task => task.Id);
        Assert.Null(rows[parent.Value.Id].DeletedAt);
        Assert.Null(rows[cascaded.Value!.Id].DeletedAt);
        Assert.NotNull(rows[keptDeleted.Value.Id].DeletedAt);
        var parentDeletions = await context.TaskActivityLogs
            .Where(activity => activity.TaskId == parent.Value.Id &&
                activity.EventType == TaskActivityTypes.Deleted)
            .OrderBy(activity => activity.CreatedAt)
            .Select(activity => activity.CreatedAt)
            .ToListAsync();
        Assert.Equal(2, parentDeletions.Count);
        Assert.True(parentDeletions[1] > parentDeletions[0]);
    }

    [Fact]
    public async Task StaleRestoreReturnsConflictForDeletedTask()
    {
        var scenario = await WorkItemScenario.CreateAsync(database, Now);
        var projectId = await SeedProjectAsync(
            scenario.TeamWorkspaceId, "Delivery");
        Guid taskId;
        long deletedVersion;
        await using (var first = database.CreateContext())
        {
            var service = Service(first);
            var created = await service.CreateAsync(
                scenario.MemberUserId,
                scenario.TeamWorkspaceId,
                projectId,
                Mutation("Task"));
            taskId = created.Value!.Id;
            var deleted = await service.DeleteAsync(
                scenario.MemberUserId,
                scenario.TeamWorkspaceId,
                taskId,
                created.Value.RowVersion);
            deletedVersion = deleted.Value!.RowVersion;
        }

        await using (var concurrent = database.CreateContext())
        {
            var task = await concurrent.Tasks.IgnoreQueryFilters()
                .SingleAsync(item => item.Id == taskId);
            task.Description = "Concurrent change";
            await concurrent.SaveChangesAsync();
        }

        await using var stale = database.CreateContext();
        var result = await Service(stale).RestoreAsync(
            scenario.MemberUserId,
            scenario.TeamWorkspaceId,
            taskId,
            deletedVersion);

        Assert.Equal(WorkItemResultStatus.Conflict, result.Status);
        Assert.True(result.CurrentRowVersion > deletedVersion);
    }

    [Fact]
    public async Task ConcurrentUpdatesAllowExactlyOneWriter()
    {
        var scenario = await WorkItemScenario.CreateAsync(database, Now);
        var workspaceId = scenario.TeamWorkspaceId;
        var actor = scenario.MemberUserId;
        var projectId = await SeedProjectAsync(workspaceId, "Delivery");
        await using var create = database.CreateContext();
        var original = Assert.IsType<TaskSummary>((await Service(create).CreateAsync(
            actor, workspaceId, projectId, Mutation("Original"))).Value);

        var ready = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        async Task<(string Title, WorkItemResult<TaskSummary> Result)> Write(string title)
        {
            await using var context = database.CreateContext();
            await ready.Task;
            return (title, await Service(context).UpdateAsync(
                actor, workspaceId, original.Id, TitlePatch(title), original.RowVersion));
        }

        var writers = new[] { Write("Writer one"), Write("Writer two") };
        ready.SetResult();
        var results = await Task.WhenAll(writers);
        var winner = Assert.Single(results, result =>
            result.Result.Status == WorkItemResultStatus.Success);
        var loser = Assert.Single(results, result =>
            result.Result.Status == WorkItemResultStatus.Conflict);
        Assert.Equal(winner.Result.Value!.RowVersion, loser.Result.CurrentRowVersion);

        await using var verification = database.CreateContext();
        var stored = await verification.Tasks.SingleAsync(item => item.Id == original.Id);
        Assert.Equal(winner.Title, stored.Title);
    }

    private async Task<Guid> SeedProjectAsync(
        Guid workspaceId,
        string name)
    {
        var project = new Project
        {
            Id = Guid.NewGuid(),
            WorkspaceId = workspaceId,
            Name = name,
            Key = ProjectKey.Suggest(name),
            CreatedAt = Now,
            UpdatedAt = Now
        };
        await using var context = database.CreateContext();
        context.Projects.Add(project);
        context.ProjectTaskStatuses.AddRange(ProjectTaskStatus.Defaults(project));
        await context.SaveChangesAsync();
        return project.Id;
    }

    private static TaskMutation Mutation(
        string title,
        Guid? parentTaskId = null) => new(
        title,
        null,
        WorkItemPriorityValues.None,
        null,
        null,
        null,
        null,
        parentTaskId);

    private static TaskPatch TitlePatch(string title) => new(
        new(true, title),
        default,
        default,
        default,
        default,
        default,
        default,
        default);

    private static TaskService Service(
        TempoDeskIdentityDbContext context,
        DateTimeOffset? now = null) =>
        new(
            context,
            new WorkspaceAuthorizationService(context),
            new FixedTimeProvider(now ?? Now));

    private sealed class FixedTimeProvider(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }
}
