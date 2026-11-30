using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using TempoDesk.Application.WorkItems;
using TempoDesk.Application.Workspaces;
using TempoDesk.Infrastructure.Identity;
using TempoDesk.Infrastructure.WorkItems.Persistence;

namespace TempoDesk.Infrastructure.WorkItems;

internal sealed class ProjectSprintService(
    TempoDeskIdentityDbContext context,
    IWorkspaceAuthorizationService authorization,
    TimeProvider clock) : IProjectSprintService
{
    public Task<WorkItemResult<IReadOnlyList<SprintSummary>>> ListAsync(
        Guid actor, Guid workspace, Guid project, CancellationToken cancellationToken = default) =>
        ReadAsync<IReadOnlyList<SprintSummary>>(actor, workspace, project, async () =>
        {
            var sprints = await Sprints(workspace, project)
                .OrderBy(sprint => sprint.CreatedAt).ThenBy(sprint => sprint.Id)
                .Select(sprint => new SprintSummary(
                    sprint.Id, sprint.WorkspaceId, sprint.ProjectId, sprint.Name, sprint.Goal,
                    sprint.StartDate, sprint.EndDate, sprint.Status, sprint.StartedAt, sprint.CompletedAt,
                    sprint.CreatedByUserId, sprint.CompletedByUserId, sprint.CreatedAt, sprint.UpdatedAt,
                    sprint.RowVersion))
                .ToListAsync(cancellationToken);
            return Success<IReadOnlyList<SprintSummary>>(sprints);
        }, cancellationToken);

    public Task<WorkItemResult<SprintSummary>> CreateAsync(
        Guid actor, Guid workspace, Guid project, SprintDraft draft, CancellationToken cancellationToken = default) =>
        MutateAsync(actor, workspace, project, WorkspaceAction.ManageProjects, _ =>
        {
            var invalid = ValidateDraft(draft);
            if (invalid is not null) return Task.FromResult(invalid);
            var now = clock.GetUtcNow();
            var sprint = new ProjectSprint
            {
                Id = Guid.NewGuid(), WorkspaceId = workspace, ProjectId = project,
                CreatedByUserId = actor, CreatedAt = now, UpdatedAt = now
            };
            ApplyDraft(sprint, draft);
            context.ProjectSprints.Add(sprint);
            return Task.FromResult(Success(sprint.ToSummary()));
        }, cancellationToken);

    public Task<WorkItemResult<SprintSummary>> UpdateAsync(
        Guid actor, Guid workspace, Guid project, Guid sprintId, long rowVersion,
        SprintDraft draft, CancellationToken cancellationToken = default) =>
        MutateSprintAsync(actor, workspace, project, sprintId, rowVersion, SprintStatuses.Draft,
            (sprint, _) =>
            {
                var invalid = ValidateDraft(draft);
                if (invalid is not null) return Task.FromResult(invalid);
                ApplyDraft(sprint, draft);
                Touch(sprint, clock.GetUtcNow());
                return Task.FromResult(Success(sprint.ToSummary()));
            }, cancellationToken);

    public Task<WorkItemResult<SprintSummary>> StartAsync(
        Guid actor, Guid workspace, Guid project, Guid sprintId, long rowVersion,
        CancellationToken cancellationToken = default) =>
        MutateSprintAsync(actor, workspace, project, sprintId, rowVersion, SprintStatuses.Draft,
            async (sprint, _) =>
            {
                if (await Sprints(workspace, project).AnyAsync(item => item.Status == SprintStatuses.Active, cancellationToken))
                    return Conflict<SprintSummary>(sprint.RowVersion);
                var now = clock.GetUtcNow();
                sprint.Status = SprintStatuses.Active;
                sprint.StartedAt = now;
                Touch(sprint, now);
                return Success(sprint.ToSummary());
            }, cancellationToken);

    public Task<WorkItemResult<SprintSummary>> DeleteAsync(
        Guid actor, Guid workspace, Guid project, Guid sprintId, long rowVersion,
        CancellationToken cancellationToken = default) =>
        MutateSprintAsync(actor, workspace, project, sprintId, rowVersion, SprintStatuses.Draft,
            async (sprint, _) =>
            {
                if (await AllTasks(workspace, project).AnyAsync(task => task.SprintId == sprintId, cancellationToken))
                    return Invalid<SprintSummary>("sprintId", "Move all tasks out of the draft before deleting it.");
                context.ProjectSprints.Remove(sprint);
                return Success(sprint.ToSummary());
            }, cancellationToken);

    public Task<WorkItemResult<SprintCompletionPreview>> PreviewAsync(
        Guid actor, Guid workspace, Guid project, Guid sprintId, CancellationToken cancellationToken = default) =>
        ReadAsync(actor, workspace, project, async () =>
        {
            var sprint = await Sprints(workspace, project).AsNoTracking()
                .SingleOrDefaultAsync(item => item.Id == sprintId, cancellationToken);
            if (sprint is null) return Missing<SprintCompletionPreview>();
            if (sprint.Status != SprintStatuses.Active) return Conflict<SprintCompletionPreview>(sprint.RowVersion);
            var tasks = await SprintTasks(workspace, project, sprintId).AsNoTracking().ToListAsync(cancellationToken);
            var completion = PlanCompletion(tasks);
            var done = completion.Visible.Count(task => task.Status.Category == WorkItemStatusValues.Done &&
                !completion.CarryRoots.Contains(task.ParentTaskId ?? task.Id));
            var finished = completion.Visible.Count(task => task.Status.Category == WorkItemStatusValues.Done);
            return Success(new SprintCompletionPreview(sprint.RowVersion, CompletionToken(sprint, tasks),
                done, completion.CarriedCount, completion.BlockedParents, finished, completion.Visible.Count - finished));
        }, cancellationToken);

    public Task<WorkItemResult<SprintSummary>> CompleteAsync(
        Guid actor, Guid workspace, Guid project, Guid sprintId, long rowVersion,
        string completionToken, Guid? destinationSprintId, CancellationToken cancellationToken = default) =>
        MutateSprintAsync(actor, workspace, project, sprintId, rowVersion, SprintStatuses.Active,
            async (sprint, projectEntity) =>
            {
                var tasks = await SprintTasks(workspace, project, sprintId).ToListAsync(cancellationToken);
                if (!string.Equals(CompletionToken(sprint, tasks), completionToken, StringComparison.Ordinal))
                    return Conflict<SprintSummary>(sprint.RowVersion);
                var completion = PlanCompletion(tasks);
                if (completion.BlockedParents.Count != 0)
                    return Invalid<SprintSummary>("tasks", "Finish the subtasks of completed parent tasks before closing the sprint.");
                if (destinationSprintId is { } destination &&
                    !await Sprints(workspace, project).AnyAsync(
                        item => item.Id == destination && item.Status == SprintStatuses.Draft, cancellationToken))
                    return Invalid<SprintSummary>("destinationSprintId", "Choose a draft sprint in this project or move tasks to backlog.");

                var now = clock.GetUtcNow();
                sprint.CompletionSnapshot = JsonSerializer.SerializeToDocument(completion.Visible
                    .OrderBy(task => task.Status.SortKey).ThenBy(task => task.SortKey).ThenBy(task => task.Id)
                    .Select(task =>
                {
                    var carried = completion.CarryRoots.Contains(task.ParentTaskId ?? task.Id);
                    return new SprintTaskSnapshot(
                        task.Id, task.ParentTaskId, FormattableString.Invariant($"{projectEntity.Key}-{task.Number}"),
                        task.Title, task.Description, task.Type, task.Priority, task.StartDate, task.DueDate,
                        task.EstimatedMinutes, task.StatusId, task.Status.Name, task.Status.Category,
                        task.Status.Color, carried, carried ? destinationSprintId : null);
                }).ToArray());

                foreach (var task in tasks)
                {
                    var carried = completion.CarryRoots.Contains(task.ParentTaskId ?? task.Id);
                    if (carried) task.SprintId = destinationSprintId;
                    if (task.DeletedAt is null || carried)
                        context.TaskActivityLogs.Add(TaskService.Activity(task, actor, TaskActivityTypes.SprintCompleted,
                            new { sprintId, carried, destinationSprintId = carried ? destinationSprintId : null }, now));
                }

                sprint.Status = SprintStatuses.Completed;
                sprint.CompletedAt = now < sprint.StartedAt ? sprint.StartedAt : now;
                sprint.CompletedByUserId = actor;
                Touch(sprint, now);
                return Success(sprint.ToSummary());
            }, cancellationToken);

    public Task<WorkItemResult<IReadOnlyList<SprintTaskSnapshot>>> SnapshotAsync(
        Guid actor, Guid workspace, Guid project, Guid sprintId, CancellationToken cancellationToken = default) =>
        ReadAsync<IReadOnlyList<SprintTaskSnapshot>>(actor, workspace, project, async () =>
        {
            var sprint = await Sprints(workspace, project).AsNoTracking()
                .SingleOrDefaultAsync(item => item.Id == sprintId, cancellationToken);
            if (sprint is null) return Missing<IReadOnlyList<SprintTaskSnapshot>>();
            if (sprint.CompletionSnapshot is null) return Conflict<IReadOnlyList<SprintTaskSnapshot>>(sprint.RowVersion);
            return Success<IReadOnlyList<SprintTaskSnapshot>>(
                sprint.CompletionSnapshot.Deserialize<SprintTaskSnapshot[]>()!);
        }, cancellationToken);

    public Task<WorkItemResult<TaskSummary>> MoveTaskAsync(
        Guid actor, Guid workspace, Guid project, Guid taskId, long rowVersion,
        Guid? destinationSprintId, CancellationToken cancellationToken = default) =>
        MutateAsync(actor, workspace, project, WorkspaceAction.ManageTasks, async _ =>
        {
            var task = await TaskService.WithDetails(context.Tasks.Where(task =>
                    task.WorkspaceId == workspace && task.ProjectId == project))
                .SingleOrDefaultAsync(item => item.Id == taskId, cancellationToken);
            if (task is null) return Missing<TaskSummary>();
            if (rowVersion != task.RowVersion || task.Sprint?.Status == SprintStatuses.Completed)
                return Conflict<TaskSummary>(task.RowVersion);
            if (task.ParentTaskId is not null)
                return Invalid<TaskSummary>("taskId", "Move the parent task to change its subtasks' sprint.");
            if (destinationSprintId is { } destination &&
                !await Sprints(workspace, project).AnyAsync(
                    item => item.Id == destination && item.Status != SprintStatuses.Completed, cancellationToken))
                return Invalid<TaskSummary>("destinationSprintId", "Choose a draft or active sprint in this project, or backlog.");
            if (task.SprintId == destinationSprintId) return Success(TaskService.ToSummary(task));

            var children = await AllTasks(workspace, project).Where(child => child.ParentTaskId == taskId)
                .ToListAsync(cancellationToken);
            var now = clock.GetUtcNow();
            foreach (var item in children.Prepend(task))
            {
                var fromSprintId = item.SprintId;
                item.SprintId = destinationSprintId;
                context.TaskActivityLogs.Add(TaskService.Activity(item, actor, TaskActivityTypes.SprintChanged,
                    new { fromSprintId, destinationSprintId }, now));
            }
            await context.SaveChangesAsync(cancellationToken);
            return Success(TaskService.ToSummary(task));
        }, cancellationToken);

    private IQueryable<ProjectSprint> Sprints(Guid workspace, Guid project) =>
        context.ProjectSprints.Where(sprint => sprint.WorkspaceId == workspace && sprint.ProjectId == project);

    private IQueryable<WorkTask> AllTasks(Guid workspace, Guid project) =>
        context.Tasks.IgnoreQueryFilters().Where(task => task.WorkspaceId == workspace && task.ProjectId == project);

    private IQueryable<WorkTask> SprintTasks(Guid workspace, Guid project, Guid sprintId) =>
        AllTasks(workspace, project).Where(task => task.SprintId == sprintId)
            .Include(task => task.Status).OrderBy(task => task.Id);

    private async Task<WorkItemResult<T>> ReadAsync<T>(
        Guid actor, Guid workspace, Guid project, Func<Task<WorkItemResult<T>>> action,
        CancellationToken cancellationToken)
    {
        var access = await AuthorizeAsync(actor, workspace, WorkspaceAction.ViewWorkItems, cancellationToken);
        if (access != WorkItemResultStatus.Success) return new(access);
        if (!await context.Projects.AnyAsync(item => item.WorkspaceId == workspace && item.Id == project, cancellationToken))
            return Missing<T>();
        return await action();
    }

    private Task<WorkItemResult<SprintSummary>> MutateSprintAsync(
        Guid actor, Guid workspace, Guid project, Guid sprintId, long rowVersion, string requiredStatus,
        Func<ProjectSprint, Project, Task<WorkItemResult<SprintSummary>>> action,
        CancellationToken cancellationToken) =>
        MutateAsync(actor, workspace, project, WorkspaceAction.ManageProjects, async projectEntity =>
        {
            var sprint = await Sprints(workspace, project).SingleOrDefaultAsync(item => item.Id == sprintId, cancellationToken);
            if (sprint is null) return Missing<SprintSummary>();
            if (sprint.RowVersion != rowVersion || sprint.Status != requiredStatus)
                return Conflict<SprintSummary>(sprint.RowVersion);
            return await action(sprint, projectEntity);
        }, cancellationToken);

    private async Task<WorkItemResult<T>> MutateAsync<T>(
        Guid actor, Guid workspace, Guid project, WorkspaceAction permission,
        Func<Project, Task<WorkItemResult<T>>> action, CancellationToken cancellationToken)
    {
        await using var transaction = await WorkItemMutationLock.BeginAsync(context, workspace, cancellationToken);
        var access = await AuthorizeAsync(actor, workspace, permission, cancellationToken);
        if (access != WorkItemResultStatus.Success) return new(access);
        var projectEntity = await context.Projects.AsNoTracking()
            .SingleOrDefaultAsync(item => item.WorkspaceId == workspace && item.Id == project, cancellationToken);
        if (projectEntity is null) return Missing<T>();
        if (projectEntity.ArchivedAt is not null) return Conflict<T>();

        try
        {
            var result = await action(projectEntity);
            if (result.Status == WorkItemResultStatus.Success)
            {
                await context.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
            }
            return result;
        }
        catch (DbUpdateConcurrencyException)
        {
            context.ChangeTracker.Clear();
            return Conflict<T>();
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException
            { SqlState: PostgresErrorCodes.UniqueViolation, ConstraintName: "uq_project_sprints_one_active" })
        {
            context.ChangeTracker.Clear();
            return Conflict<T>();
        }
    }

    private async Task<WorkItemResultStatus> AuthorizeAsync(
        Guid actor, Guid workspace, WorkspaceAction action, CancellationToken cancellationToken) =>
        (await authorization.AuthorizeAsync(actor, workspace, action, cancellationToken)).Status switch
        {
            WorkspaceAuthorizationStatus.Allowed => WorkItemResultStatus.Success,
            WorkspaceAuthorizationStatus.Forbidden => WorkItemResultStatus.Forbidden,
            _ => WorkItemResultStatus.NotFound
        };

    private static WorkItemResult<SprintSummary>? ValidateDraft(SprintDraft draft)
    {
        if (string.IsNullOrWhiteSpace(draft.Name) || draft.Name.Trim().Length > WorkItemLimits.ProjectName)
            return Invalid<SprintSummary>("name", "Enter a sprint name of 1 to 200 characters.");
        if (draft.EndDate < draft.StartDate)
            return Invalid<SprintSummary>("endDate", "End date must be on or after the start date.");
        return null;
    }

    private static void ApplyDraft(ProjectSprint sprint, SprintDraft draft)
    {
        sprint.Name = draft.Name!.Trim();
        sprint.Goal = WorkItemValidation.NormalizeOptional(draft.Goal);
        sprint.StartDate = draft.StartDate;
        sprint.EndDate = draft.EndDate;
    }

    private static void Touch(ProjectSprint sprint, DateTimeOffset now)
    {
        sprint.RowVersion++;
        sprint.UpdatedAt = now < sprint.UpdatedAt ? sprint.UpdatedAt : now;
    }

    private static string CompletionToken(ProjectSprint sprint, IReadOnlyList<WorkTask> tasks) =>
        Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new
        {
            sprint.Id, sprint.RowVersion,
            Tasks = tasks.Select(task => new { task.Id, task.RowVersion, task.StatusId, StatusVersion = task.Status.RowVersion })
        })));

    private static CompletionPlan PlanCompletion(IReadOnlyList<WorkTask> tasks)
    {
        var visible = tasks.Where(task => task.DeletedAt is null).ToList();
        var subtasks = visible.ToLookup(task => task.ParentTaskId);
        var roots = subtasks[null];
        var carryRoots = roots.Where(task => task.Status.Category != WorkItemStatusValues.Done)
            .Select(task => task.Id).ToHashSet();
        var blocked = roots.Where(task => task.Status.Category == WorkItemStatusValues.Done &&
                subtasks[task.Id].Any(child => child.Status.Category != WorkItemStatusValues.Done))
            .Select(task => task.Id).ToList();
        var liveRootIds = roots.Select(task => task.Id).ToHashSet();
        blocked.AddRange(visible.Where(task => task.ParentTaskId is { } parent && !liveRootIds.Contains(parent))
            .Select(task => task.ParentTaskId!.Value).Distinct());
        return new(visible, carryRoots, visible.Count(task => carryRoots.Contains(task.ParentTaskId ?? task.Id)), blocked);
    }

    private sealed record CompletionPlan(
        List<WorkTask> Visible, HashSet<Guid> CarryRoots, int CarriedCount, List<Guid> BlockedParents);

    private static WorkItemResult<T> Success<T>(T value) => new(WorkItemResultStatus.Success, value);
    private static WorkItemResult<T> Missing<T>() => new(WorkItemResultStatus.NotFound);
    private static WorkItemResult<T> Conflict<T>(long? version = null) =>
        new(WorkItemResultStatus.Conflict, CurrentRowVersion: version);
    private static WorkItemResult<T> Invalid<T>(string field, string message) =>
        new(WorkItemResultStatus.Invalid, Errors: new Dictionary<string, string[]> { [field] = [message] });
}
