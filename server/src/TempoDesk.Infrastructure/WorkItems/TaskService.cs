using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TempoDesk.Application.WorkItems;
using TempoDesk.Application.Workspaces;
using TempoDesk.Infrastructure.Identity;
using TempoDesk.Infrastructure.WorkItems.Persistence;

namespace TempoDesk.Infrastructure.WorkItems;

internal sealed class TaskService(
    TempoDeskIdentityDbContext context,
    IWorkspaceAuthorizationService authorization,
    TimeProvider timeProvider) : ITaskService
{
    public async Task<WorkItemResult<IReadOnlyList<TaskSummary>>> ListAsync(
        Guid actorUserId,
        Guid workspaceId,
        Guid projectId,
        CancellationToken cancellationToken = default)
    {
        var access = await AuthorizeAsync(
            actorUserId, workspaceId, WorkspaceAction.ViewWorkItems,
            cancellationToken);
        if (access is not null)
            return ConvertFailure<IReadOnlyList<TaskSummary>>(access);

        if (!await ActiveProjectExistsAsync(
            workspaceId, projectId, cancellationToken))
        {
            return new(WorkItemResultStatus.NotFound);
        }

        var tasks = await TaskWithDetails(workspaceId)
            .Where(task => task.ProjectId == projectId)
            .AsNoTracking()
            .OrderBy(task => task.ParentTaskId)
            .ThenBy(task => task.SortKey)
            .ThenBy(task => task.Id)
            .ToListAsync(cancellationToken);

        return new(
            WorkItemResultStatus.Success,
            tasks.Select(ToSummary).ToList());
    }

    public async Task<WorkItemResult<TaskSummary>> CreateAsync(
        Guid actorUserId,
        Guid workspaceId,
        Guid projectId,
        TaskMutation task,
        CancellationToken cancellationToken = default)
    {
        var errors = WorkItemValidation.Task(task);
        if (errors.Count > 0)
            return Invalid<TaskSummary>(errors);
        var type = task.Type ?? WorkItemTypeValues.ForParent(task.ParentTaskId);
        if (!WorkItemTypeValues.IsValid(type, task.ParentTaskId))
            return InvalidType();

        await using var transaction = await WorkItemMutationLock.BeginAsync(
            context, workspaceId, cancellationToken);

        var access = await AuthorizeAsync(
            actorUserId, workspaceId, WorkspaceAction.ManageTasks,
            cancellationToken);
        if (access is not null)
            return ConvertFailure<TaskSummary>(access);

        var project = await context.Projects.SingleOrDefaultAsync(item =>
            item.WorkspaceId == workspaceId && item.Id == projectId &&
            item.ArchivedAt == null, cancellationToken);
        if (project is null)
            return new(WorkItemResultStatus.NotFound);

        var status = await FindStatusAsync(
            workspaceId, projectId, task.StatusId, cancellationToken);
        if (status is null)
            return Invalid<TaskSummary>("statusId", "Select a status in this project.");

        var parent = await FindParentAsync(workspaceId, projectId, task.ParentTaskId, null, cancellationToken);
        if (task.ParentTaskId is not null && parent is null)
        {
            return Invalid<TaskSummary>("parentTaskId",
                "Parent task must be an active top-level task in the project.");
        }
        if (parent?.Sprint?.Status == SprintStatuses.Completed)
            return new(WorkItemResultStatus.Conflict);

        if (task.SprintId is { } sprintId &&
            (parent is not null || !await context.ProjectSprints.AnyAsync(item =>
                item.Id == sprintId && item.WorkspaceId == workspaceId && item.ProjectId == projectId &&
                (item.Status == SprintStatuses.Draft || item.Status == SprintStatuses.Active), cancellationToken)))
        {
            return Invalid<TaskSummary>("sprintId", "Choose a draft or active sprint in this project for a top-level task.");
        }

        var sortKey = await context.Tasks
            .Where(item => item.WorkspaceId == workspaceId &&
                item.ProjectId == projectId &&
                item.ParentTaskId == task.ParentTaskId)
            .Select(item => (decimal?)item.SortKey)
            .MaxAsync(cancellationToken) ?? 0m;
        var now = timeProvider.GetUtcNow();
        // Match PostgreSQL's timestamp precision before EF tracks the new task.
        now = now.AddTicks(-(now.Ticks % TimeSpan.TicksPerMicrosecond));
        var entity = new WorkTask
        {
            Id = Guid.NewGuid(),
            WorkspaceId = workspaceId,
            Project = project,
            ParentTaskId = task.ParentTaskId,
            SprintId = parent?.SprintId ?? task.SprintId,
            Number = ++project.LastTaskNumber,
            Type = type,
            CreatedByUserId = actorUserId,
            Title = task.Title!.Trim(),
            Description = WorkItemValidation.NormalizeOptional(task.Description),
            Priority = task.Priority!,
            Status = status,
            StartDate = task.StartDate,
            DueDate = task.DueDate,
            EstimatedMinutes = task.EstimatedMinutes,
            SourceType = WorkItemSourceTypeValues.Manual,
            SortKey = sortKey + 1000m,
            CreatedAt = now,
            UpdatedAt = now
        };
        entity.ActivityLogs.Add(Activity(
            entity, actorUserId, TaskActivityTypes.Created,
            new { status = status.ActivityValue() }, now));

        context.Tasks.Add(entity);
        await context.SaveChangesAsync(cancellationToken);
        await context.Entry(entity).Reference(task => task.CreatedByUser)
            .LoadAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return new(WorkItemResultStatus.Success, ToSummary(entity));
    }

    public async Task<WorkItemResult<TaskSummary>> GetAsync(
        Guid actorUserId,
        Guid workspaceId,
        Guid taskId,
        CancellationToken cancellationToken = default)
    {
        var access = await AuthorizeAsync(
            actorUserId, workspaceId, WorkspaceAction.ViewWorkItems,
            cancellationToken);
        if (access is not null)
            return ConvertFailure<TaskSummary>(access);

        var task = await TaskWithDetails(workspaceId)
            .AsNoTracking()
            .SingleOrDefaultAsync(item => item.Id == taskId,
                cancellationToken);
        return task is null
            ? new(WorkItemResultStatus.NotFound)
            : new(WorkItemResultStatus.Success, ToSummary(task));
    }

    public async Task<WorkItemResult<TaskSummary>> UpdateAsync(
        Guid actorUserId,
        Guid workspaceId,
        Guid taskId,
        TaskPatch patch,
        long rowVersion,
        CancellationToken cancellationToken = default)
    {
        await using var transaction = await WorkItemMutationLock.BeginAsync(
            context, workspaceId, cancellationToken);
        var access = await AuthorizeAsync(
            actorUserId, workspaceId, WorkspaceAction.ManageTasks,
            cancellationToken);
        if (access is not null)
            return ConvertFailure<TaskSummary>(access);

        var task = await TaskWithDetails(workspaceId)
            .SingleOrDefaultAsync(item => item.Id == taskId,
                cancellationToken);
        if (task is null)
            return new(WorkItemResultStatus.NotFound);

        if (task.RowVersion != rowVersion)
            return new(WorkItemResultStatus.Conflict, CurrentRowVersion: task.RowVersion);

        var status = patch.StatusId.IsSpecified
            ? patch.StatusId.Value is { } requested
                ? await FindStatusAsync(workspaceId, task.ProjectId, requested, cancellationToken)
                : null
            : task.Status;
        if (status is null)
            return Invalid<TaskSummary>("statusId", "Select a status in this project.");

        var parentId = patch.ParentTaskId.IsSpecified ? patch.ParentTaskId.Value :
            task.ParentTaskId;
        var type = patch.Type.IsSpecified ? patch.Type.Value :
            (parentId is null) == (task.ParentTaskId is null) ? task.Type :
            WorkItemTypeValues.ForParent(parentId);
        if (type is null || !WorkItemTypeValues.IsValid(type, parentId))
            return InvalidType();

        var next = new TaskMutation(
            patch.Title.IsSpecified ? patch.Title.Value : task.Title,
            patch.Description.IsSpecified ? patch.Description.Value :
                task.Description,
            patch.Priority.IsSpecified ? patch.Priority.Value : task.Priority,
            status.Id,
            patch.StartDate.IsSpecified ? patch.StartDate.Value : task.StartDate,
            patch.DueDate.IsSpecified ? patch.DueDate.Value : task.DueDate,
            patch.EstimatedMinutes.IsSpecified ? patch.EstimatedMinutes.Value :
                task.EstimatedMinutes,
            parentId,
            type);
        var errors = WorkItemValidation.Task(next);
        if (errors.Count > 0)
            return Invalid<TaskSummary>(errors);

        var parent = await FindParentAsync(workspaceId, task.ProjectId, next.ParentTaskId, task.Id, cancellationToken);
        if (next.ParentTaskId is not null && parent is null)
        {
            return Invalid<TaskSummary>("parentTaskId",
                "Parent task must be an active top-level task in the project.");
        }
        if (next.ParentTaskId is not null &&
            await context.Tasks.IgnoreQueryFilters().AnyAsync(
                child => child.WorkspaceId == workspaceId && child.ProjectId == task.ProjectId && child.ParentTaskId == task.Id,
                cancellationToken))
        {
            return Invalid<TaskSummary>("parentTaskId",
                "A task with subtasks cannot become a subtask.");
        }
        if (task.ParentTaskId != next.ParentTaskId &&
            (task.Sprint?.Status == SprintStatuses.Completed || parent?.Sprint?.Status == SprintStatuses.Completed))
            return new(WorkItemResultStatus.Conflict, CurrentRowVersion: task.RowVersion);

        decimal? boardSortKey = null;
        if (patch.BoardPosition is { } position)
        {
            if (task.Sprint?.Status == SprintStatuses.Completed)
                return new(WorkItemResultStatus.Conflict, CurrentRowVersion: task.RowVersion);
            if (task.ParentTaskId != next.ParentTaskId)
                return Invalid<TaskSummary>("boardPosition",
                    "Board moves must keep the same parent.");
            boardSortKey = await GetBoardSortKeyAsync(
                task, status.Id, position.BeforeTaskId, cancellationToken);
            if (boardSortKey is null)
                return Invalid<TaskSummary>("boardPosition",
                    "The target must be another task in the destination column under the same parent.");
        }

        var changes = Apply(task, next);
        if (parent is not null)
            Change(changes, "sprintId", task.SprintId, parent.SprintId, value => task.SprintId = value);
        if (task.StatusId != status.Id)
        {
            changes["status"] = new { from = task.Status.ActivityValue(), to = status.ActivityValue() };
            task.Status = status;
        }
        if (boardSortKey is { } sortKey)
            Change(changes, "sortKey", task.SortKey, sortKey,
                value => task.SortKey = value);
        if (changes.Count == 0 &&
            (patch.BoardPosition is null || !context.ChangeTracker.HasChanges()))
            return new(WorkItemResultStatus.Success, ToSummary(task));

        context.Entry(task).Property(item => item.RowVersion)
            .OriginalValue = rowVersion;
        context.TaskActivityLogs.Add(Activity(
            task, actorUserId, TaskActivityTypes.Updated,
            new { changes }, timeProvider.GetUtcNow()));

        var result = await SaveMutationAsync(
            task, workspaceId, cancellationToken);
        if (result.Status == WorkItemResultStatus.Success)
            await transaction.CommitAsync(cancellationToken);
        return result;
    }

    private async Task<decimal?> GetBoardSortKeyAsync(
        WorkTask task, Guid statusId, Guid? beforeTaskId,
        CancellationToken cancellationToken)
    {
        var column = await ActiveTasks(task.WorkspaceId)
            .Where(item => item.ProjectId == task.ProjectId &&
                item.SprintId == task.SprintId &&
                item.ParentTaskId == task.ParentTaskId && item.StatusId == statusId)
            .OrderBy(item => item.SortKey).ThenBy(item => item.Id)
            .ToListAsync(cancellationToken);
        var currentIndex = column.FindIndex(item => item.Id == task.Id);
        if (currentIndex >= 0)
            column.RemoveAt(currentIndex);

        var index = beforeTaskId is null
            ? column.Count
            : column.FindIndex(item => item.Id == beforeTaskId);
        if (index < 0)
            return null;
        if (index == currentIndex)
            return task.SortKey;

        var lower = index > 0 ? column[index - 1].SortKey : (decimal?)null;
        var upper = index < column.Count ? column[index].SortKey : (decimal?)null;
        var rank = (lower, upper) switch
        {
            (decimal left, decimal right) => Math.Round((left + right) / 2, 15),
            (decimal left, null) => left + 1000m,
            (null, decimal right) => right - 1000m,
            _ => 1000m
        };
        if (Math.Abs(rank) < 999_999_999_999_000m &&
            (lower is null || rank > lower) && (upper is null || rank < upper))
            return rank;

        // Restore spacing when neighboring ranks can no longer be split.
        for (var i = 0; i < column.Count; i++)
            column[i].SortKey = (i < index ? i + 1 : i + 2) * 1000m;
        return (index + 1) * 1000m;
    }

    public async Task<WorkItemResult<TaskSummary>> DeleteAsync(
        Guid actorUserId,
        Guid workspaceId,
        Guid taskId,
        long rowVersion,
        CancellationToken cancellationToken = default)
    {
        await using var transaction = await WorkItemMutationLock.BeginAsync(
            context, workspaceId, cancellationToken);
        var access = await AuthorizeAsync(
            actorUserId, workspaceId, WorkspaceAction.ManageTasks,
            cancellationToken);
        if (access is not null)
            return ConvertFailure<TaskSummary>(access);

        var task = await TaskWithDetails(workspaceId)
            .SingleOrDefaultAsync(item => item.Id == taskId,
                cancellationToken);
        if (task is null)
            return new(WorkItemResultStatus.NotFound);

        if (task.Sprint?.Status == SprintStatuses.Completed)
            return new(WorkItemResultStatus.Conflict, CurrentRowVersion: task.RowVersion);

        var activeChildren = await ActiveTasks(workspaceId)
            .Where(child => child.ParentTaskId == task.Id)
            .ToListAsync(cancellationToken);

        context.Entry(task).Property(item => item.RowVersion)
            .OriginalValue = rowVersion;
        var affectedIds = activeChildren.Select(child => child.Id)
            .Prepend(task.Id).ToArray();
        var previousDeletion = await context.TaskActivityLogs
            .Where(activity => affectedIds.Contains(activity.TaskId) &&
                activity.EventType == TaskActivityTypes.Deleted)
            .Select(activity => (DateTimeOffset?)activity.CreatedAt)
            .MaxAsync(cancellationToken);
        var now = timeProvider.GetUtcNow();
        if (previousDeletion >= now)
            now = previousDeletion.Value.AddTicks(10);
        foreach (var affected in activeChildren.Prepend(task))
        {
            affected.DeletedAt = now;
            context.TaskActivityLogs.Add(Activity(
                affected, actorUserId, TaskActivityTypes.Deleted,
                new { cascadeRootTaskId = task.Id }, now));
        }

        var result = await SaveMutationAsync(
            task, workspaceId, cancellationToken);
        if (result.Status == WorkItemResultStatus.Success)
            await transaction.CommitAsync(cancellationToken);
        return result;
    }

    public async Task<WorkItemResult<TaskSummary>> RestoreAsync(
        Guid actorUserId,
        Guid workspaceId,
        Guid taskId,
        long rowVersion,
        CancellationToken cancellationToken = default)
    {
        await using var transaction = await WorkItemMutationLock.BeginAsync(
            context, workspaceId, cancellationToken);
        var access = await AuthorizeAsync(
            actorUserId, workspaceId, WorkspaceAction.ManageTasks,
            cancellationToken);
        if (access is not null)
            return ConvertFailure<TaskSummary>(access);

        var task = await context.Tasks.IgnoreQueryFilters()
            .Where(item => item.WorkspaceId == workspaceId &&
                item.Project.ArchivedAt == null)
            .Include(item => item.Children)
            .ThenInclude(child => child.ActivityLogs)
            .Include(item => item.Project)
            .Include(item => item.Sprint)
            .Include(item => item.Status)
            .Include(item => item.CreatedByUser)
            .Include(item => item.Assignees)
            .ThenInclude(link => link.User)
            .Include(item => item.TaskLabels)
            .ThenInclude(link => link.Label)
            .SingleOrDefaultAsync(item => item.Id == taskId,
                cancellationToken);
        if (task?.DeletedAt is null)
            return new(WorkItemResultStatus.NotFound);

        if (task.Sprint?.Status == SprintStatuses.Completed)
            return new(WorkItemResultStatus.Conflict, CurrentRowVersion: task.RowVersion);
        if (task.SprintId is not null && task.ParentTaskId is not null &&
            await FindParentAsync(workspaceId, task.ProjectId, task.ParentTaskId, task.Id, cancellationToken) is null)
            return new(WorkItemResultStatus.Conflict, CurrentRowVersion: task.RowVersion);

        context.Entry(task).Property(item => item.RowVersion)
            .OriginalValue = rowVersion;
        var deletedAt = task.DeletedAt;
        var now = timeProvider.GetUtcNow();
        foreach (var affected in task.Children
            .Where(child => child.DeletedAt == deletedAt &&
                WasCascadeDeletedBy(child, task.Id))
            .Prepend(task))
        {
            affected.DeletedAt = null;
            context.TaskActivityLogs.Add(Activity(
                affected, actorUserId, TaskActivityTypes.Restored,
                new { }, now));
        }

        var result = await SaveMutationAsync(
            task, workspaceId, cancellationToken, includeDeletedOnConflict: true);
        if (result.Status == WorkItemResultStatus.Success)
            await transaction.CommitAsync(cancellationToken);
        return result;
    }

    public Task<WorkItemResult<TaskSummary>> ReplaceAssigneesAsync(
        Guid actorUserId, Guid workspaceId, Guid taskId,
        IReadOnlyCollection<Guid> userIds,
        CancellationToken cancellationToken = default) => ReplaceAssignees(
        actorUserId, workspaceId, taskId, userIds, cancellationToken);

    public Task<WorkItemResult<TaskSummary>> ReplaceLabelsAsync(
        Guid actorUserId, Guid workspaceId, Guid taskId,
        IReadOnlyCollection<string?> names,
        CancellationToken cancellationToken = default) => ReplaceLabels(
        actorUserId, workspaceId, taskId, names, cancellationToken);

    public Task<WorkItemResult<IReadOnlyList<TaskCommentSummary>>>
        ListCommentsAsync(
            Guid actorUserId, Guid workspaceId, Guid taskId,
            CancellationToken cancellationToken = default) => ListComments(
        actorUserId, workspaceId, taskId, cancellationToken);

    public Task<WorkItemResult<TaskCommentSummary>> AddCommentAsync(
        Guid actorUserId, Guid workspaceId, Guid taskId, string? body,
        Guid? parentCommentId = null, CancellationToken cancellationToken = default) => AddComment(
        actorUserId, workspaceId, taskId, body, parentCommentId, cancellationToken);

    public Task<WorkItemResult<IReadOnlyList<TaskActivitySummary>>>
        ListActivityAsync(
            Guid actorUserId, Guid workspaceId, Guid taskId,
            CancellationToken cancellationToken = default) => ListActivity(
        actorUserId, workspaceId, taskId, cancellationToken);

    private async Task<WorkItemResult<TaskSummary>> ReplaceAssignees(
        Guid actorUserId,
        Guid workspaceId,
        Guid taskId,
        IReadOnlyCollection<Guid> userIds,
        CancellationToken cancellationToken)
    {
        await using var transaction = await WorkItemMutationLock.BeginAsync(
            context, workspaceId, cancellationToken);
        var access = await AuthorizeAsync(
            actorUserId, workspaceId, WorkspaceAction.ManageTasks,
            cancellationToken);
        if (access is not null)
            return ConvertFailure<TaskSummary>(access);

        var desired = userIds.Distinct().ToHashSet();
        var activeUsers = await context.WorkspaceMembers
            .Where(member => member.WorkspaceId == workspaceId &&
                member.RemovedAt == null && desired.Contains(member.UserId))
            .Select(member => member.UserId)
            .ToListAsync(cancellationToken);
        if (activeUsers.Count != desired.Count)
        {
            return Invalid<TaskSummary>("assigneeIds",
                "Every assignee must be an active workspace member.");
        }

        var task = await TaskWithDetails(workspaceId)
            .SingleOrDefaultAsync(item => item.Id == taskId,
                cancellationToken);
        if (task is null)
            return new(WorkItemResultStatus.NotFound);

        var current = task.Assignees.Select(link => link.UserId).ToHashSet();
        var added = desired.Except(current).Order().ToArray();
        var removed = current.Except(desired).Order().ToArray();
        if (added.Length == 0 && removed.Length == 0)
            return new(WorkItemResultStatus.Success, ToSummary(task));

        foreach (var link in task.Assignees
            .Where(link => removed.Contains(link.UserId)).ToList())
        {
            task.Assignees.Remove(link);
            context.TaskAssignees.Remove(link);
        }

        var now = timeProvider.GetUtcNow();
        foreach (var userId in added)
        {
            context.TaskAssignees.Add(new TaskAssignee
            {
                WorkspaceId = workspaceId,
                TaskId = task.Id,
                UserId = userId,
                AssignedAt = now
            });
        }
        context.TaskActivityLogs.Add(Activity(
            task, actorUserId, TaskActivityTypes.AssigneesChanged,
            new { addedUserIds = added, removedUserIds = removed }, now));

        await context.SaveChangesAsync(cancellationToken);
        var summary = await ReloadSummaryAsync(
            workspaceId, task.Id, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return new(WorkItemResultStatus.Success, summary);
    }

    private async Task<WorkItemResult<TaskSummary>> ReplaceLabels(
        Guid actorUserId,
        Guid workspaceId,
        Guid taskId,
        IReadOnlyCollection<string?> names,
        CancellationToken cancellationToken)
    {
        var normalized = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var name in names)
        {
            var validation = WorkItemValidation.Label(name);
            if (validation.Errors.Count > 0)
            {
                return Invalid<TaskSummary>("labels",
                    "Every label name must be non-blank and at most 100 characters.");
            }
            normalized.TryAdd(validation.NormalizedValue!, validation.Value!);
        }

        await using var transaction = await WorkItemMutationLock.BeginAsync(
            context, workspaceId, cancellationToken);

        var access = await AuthorizeAsync(
            actorUserId, workspaceId, WorkspaceAction.ManageTasks,
            cancellationToken);
        if (access is not null)
            return ConvertFailure<TaskSummary>(access);

        var task = await TaskWithDetails(workspaceId)
            .SingleOrDefaultAsync(item => item.Id == taskId,
                cancellationToken);
        if (task is null)
            return new(WorkItemResultStatus.NotFound);

        var now = timeProvider.GetUtcNow();
        var labels = await WorkspaceLabels.ResolveAsync(context, workspaceId, normalized, now, cancellationToken);
        var desired = labels.Select(label => label.Id).ToHashSet();
        var current = task.TaskLabels.Select(link => link.LabelId).ToHashSet();
        var added = desired.Except(current).Order().ToArray();
        var removed = current.Except(desired).Order().ToArray();

        foreach (var link in task.TaskLabels
            .Where(link => removed.Contains(link.LabelId)).ToList())
        {
            task.TaskLabels.Remove(link);
            context.TaskLabels.Remove(link);
        }
        foreach (var labelId in added)
        {
            context.TaskLabels.Add(new TaskLabel
            {
                WorkspaceId = workspaceId,
                TaskId = task.Id,
                LabelId = labelId
            });
        }

        if (added.Length > 0 || removed.Length > 0)
        {
            context.TaskActivityLogs.Add(Activity(
                task, actorUserId, TaskActivityTypes.LabelsChanged,
                new { addedLabelIds = added, removedLabelIds = removed }, now));
            await context.SaveChangesAsync(cancellationToken);
        }
        var summary = await ReloadSummaryAsync(
            workspaceId, task.Id, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return new(WorkItemResultStatus.Success, summary);
    }

    private async Task<WorkItemResult<IReadOnlyList<TaskCommentSummary>>>
        ListComments(
            Guid actorUserId,
            Guid workspaceId,
            Guid taskId,
            CancellationToken cancellationToken)
    {
        var access = await AuthorizeAsync(
            actorUserId, workspaceId, WorkspaceAction.ViewWorkItems,
            cancellationToken);
        if (access is not null)
            return ConvertFailure<IReadOnlyList<TaskCommentSummary>>(access);
        if (!await ActiveTasks(workspaceId).AnyAsync(
            task => task.Id == taskId, cancellationToken))
        {
            return new(WorkItemResultStatus.NotFound);
        }

        var comments = await context.TaskComments
            .AsNoTracking()
            .Where(comment => comment.WorkspaceId == workspaceId &&
                comment.TaskId == taskId)
            .OrderBy(comment => comment.CreatedAt)
            .ThenBy(comment => comment.Id)
            .Select(comment => new
            {
                comment.Id, comment.AuthorUserId, comment.AuthorUser.Email,
                comment.Body, comment.CreatedAt, comment.ParentCommentId,
                comment.Reactions
            })
            .ToListAsync(cancellationToken);
        return new(WorkItemResultStatus.Success, comments.Select(comment =>
            new TaskCommentSummary(comment.Id, comment.AuthorUserId, comment.Email!,
                comment.Body, comment.CreatedAt, comment.ParentCommentId,
                ReadReactions(comment.Reactions) is { Count: > 0 } reactions
                    ? SummarizeReactions(reactions, actorUserId)
                    : null))
            .ToArray());
    }

    private async Task<WorkItemResult<TaskCommentSummary>> AddComment(
        Guid actorUserId,
        Guid workspaceId,
        Guid taskId,
        string? body,
        Guid? parentCommentId, CancellationToken cancellationToken)
    {
        var validation = WorkItemValidation.Comment(body);
        if (validation.Errors.Count > 0)
            return Invalid<TaskCommentSummary>(validation.Errors);
        await using var transaction = await WorkItemMutationLock.BeginAsync(
            context, workspaceId, cancellationToken);
        var access = await AuthorizeAsync(
            actorUserId, workspaceId, WorkspaceAction.ManageTasks,
            cancellationToken);
        if (access is not null)
            return ConvertFailure<TaskCommentSummary>(access);
        var task = await ActiveTasks(workspaceId)
            .SingleOrDefaultAsync(item => item.Id == taskId,
                cancellationToken);
        if (task is null)
            return new(WorkItemResultStatus.NotFound);

        var now = timeProvider.GetUtcNow();
        Guid? threadId = null;
        if (parentCommentId is { } parentId)
        {
            var parent = await context.TaskComments
                .AsNoTracking()
                .SingleOrDefaultAsync(item => item.Id == parentId &&
                    item.WorkspaceId == workspaceId && item.TaskId == taskId,
                    cancellationToken);
            if (parent is null)
                return new(WorkItemResultStatus.NotFound);
            threadId = parent.ParentCommentId ?? parent.Id;
        }

        var comment = new TaskComment
        {
            Id = Guid.NewGuid(),
            WorkspaceId = workspaceId,
            TaskId = task.Id,
            AuthorUserId = actorUserId,
            Body = validation.Value!,
            ParentCommentId = threadId,
            CreatedAt = now
        };
        context.TaskComments.Add(comment);
        context.TaskActivityLogs.Add(Activity(
            task, actorUserId, TaskActivityTypes.CommentAdded,
            new { commentId = comment.Id }, now));

        await context.SaveChangesAsync(cancellationToken);
        var email = await context.Users
            .Where(user => user.Id == actorUserId)
            .Select(user => user.Email!)
            .SingleAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return new(
            WorkItemResultStatus.Success,
            new TaskCommentSummary(
                comment.Id, actorUserId, email, comment.Body, now, threadId));
    }

    public async Task<WorkItemResult<TaskCommentSummary>> EditCommentAsync(
        Guid actorUserId, Guid workspaceId, Guid taskId, Guid commentId,
        string? body, string? previousBody, CancellationToken cancellationToken = default)
    {
        var validation = WorkItemValidation.Comment(body);
        if (validation.Errors.Count > 0)
            return Invalid<TaskCommentSummary>(validation.Errors);
        if (previousBody is null)
            return Invalid<TaskCommentSummary>("previousBody", "The original comment is required.");

        await using var transaction = await WorkItemMutationLock.BeginAsync(
            context, workspaceId, cancellationToken);
        var access = await AuthorizeAsync(
            actorUserId, workspaceId, WorkspaceAction.ManageTasks, cancellationToken);
        if (access is not null)
            return ConvertFailure<TaskCommentSummary>(access);

        var comment = await ActiveTaskComments(workspaceId, taskId)
            .Include(item => item.Task)
            .Include(item => item.AuthorUser)
            .SingleOrDefaultAsync(item => item.Id == commentId, cancellationToken);
        if (comment is null)
            return new(WorkItemResultStatus.NotFound);
        if (comment.AuthorUserId != actorUserId)
            return new(WorkItemResultStatus.Forbidden);

        if (comment.Body != validation.Value)
        {
            if (comment.Body != previousBody)
                return new(WorkItemResultStatus.Conflict);
            comment.Body = validation.Value!;
            context.TaskActivityLogs.Add(Activity(
                comment.Task, actorUserId, TaskActivityTypes.CommentEdited,
                new { commentId }, timeProvider.GetUtcNow()));
            await context.SaveChangesAsync(cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        return new(WorkItemResultStatus.Success, new TaskCommentSummary(
            comment.Id, comment.AuthorUserId, comment.AuthorUser.Email!,
            comment.Body, comment.CreatedAt, comment.ParentCommentId,
            SummarizeReactions(ReadReactions(comment.Reactions), actorUserId)));
    }

    private IQueryable<TaskComment> ActiveTaskComments(Guid workspaceId, Guid taskId) =>
        context.TaskComments.Where(comment => comment.WorkspaceId == workspaceId &&
            comment.TaskId == taskId && ActiveTasks(workspaceId)
                .Any(task => task.Id == comment.TaskId));

    public async Task<WorkItemResult<IReadOnlyList<CommentReaction>>> SetCommentReactionAsync(
        Guid actorUserId, Guid workspaceId, Guid taskId, Guid commentId,
        string emoji, bool reacted, CancellationToken cancellationToken = default)
    {
        await using var transaction = await WorkItemMutationLock.BeginAsync(
            context, workspaceId, cancellationToken);
        var access = await AuthorizeAsync(actorUserId, workspaceId,
            WorkspaceAction.ManageTasks, cancellationToken);
        if (access is not null)
            return ConvertFailure<IReadOnlyList<CommentReaction>>(access);
        if (emoji is not ("like" or "heart" or "celebrate"))
            return new(WorkItemResultStatus.NotFound);

        var comment = await ActiveTaskComments(workspaceId, taskId)
            .SingleOrDefaultAsync(item => item.Id == commentId, cancellationToken);
        if (comment is null)
            return new(WorkItemResultStatus.NotFound);

        var reactions = ReadReactions(comment.Reactions);
        if (reacted)
        {
            if (!reactions.TryGetValue(emoji, out var users))
                reactions[emoji] = users = [];
            users.Add(actorUserId);
        }
        else if (reactions.TryGetValue(emoji, out var users))
        {
            users.Remove(actorUserId);
            if (users.Count == 0)
                reactions.Remove(emoji);
        }

        comment.Reactions = JsonSerializer.Serialize(reactions);
        await context.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return new(WorkItemResultStatus.Success, SummarizeReactions(reactions, actorUserId));
    }

    private static Dictionary<string, HashSet<Guid>> ReadReactions(string value) =>
        JsonSerializer.Deserialize<Dictionary<string, HashSet<Guid>>>(value) ?? [];

    private static CommentReaction[] SummarizeReactions(
        Dictionary<string, HashSet<Guid>> reactions, Guid actorUserId) =>
        reactions.Select(entry => new CommentReaction(
            entry.Key, entry.Value.Count, entry.Value.Contains(actorUserId))).ToArray();

    private async Task<WorkItemResult<IReadOnlyList<TaskActivitySummary>>>
        ListActivity(
            Guid actorUserId,
            Guid workspaceId,
            Guid taskId,
            CancellationToken cancellationToken)
    {
        var access = await AuthorizeAsync(
            actorUserId, workspaceId, WorkspaceAction.ViewWorkItems,
            cancellationToken);
        if (access is not null)
            return ConvertFailure<IReadOnlyList<TaskActivitySummary>>(access);
        if (!await ActiveTasks(workspaceId).AnyAsync(
            task => task.Id == taskId, cancellationToken))
        {
            return new(WorkItemResultStatus.NotFound);
        }

        var rows = await context.TaskActivityLogs
            .Where(activity => activity.WorkspaceId == workspaceId &&
                activity.TaskId == taskId)
            .Include(activity => activity.ActorUser)
            .AsNoTracking()
            .OrderBy(activity => activity.CreatedAt)
            .ThenBy(activity => activity.Id)
            .ToListAsync(cancellationToken);
        var activity = rows.Select(item => new TaskActivitySummary(
            item.Id,
            item.ActorUserId,
            item.ActorUser.Email!,
            item.EventType,
            item.Details.RootElement.Clone(),
            item.CreatedAt)).ToList();
        return new(WorkItemResultStatus.Success, activity);
    }

    private async Task<TaskSummary> ReloadSummaryAsync(
        Guid workspaceId,
        Guid taskId,
        CancellationToken cancellationToken)
    {
        context.ChangeTracker.Clear();
        var task = await TaskWithDetails(workspaceId)
            .AsNoTracking()
            .SingleAsync(item => item.Id == taskId, cancellationToken);
        return ToSummary(task);
    }

    private async Task<WorkItemResult<TaskSummary>> SaveMutationAsync(
        WorkTask task,
        Guid workspaceId,
        CancellationToken cancellationToken,
        bool includeDeletedOnConflict = false)
    {
        try
        {
            await context.SaveChangesAsync(cancellationToken);
            return new(WorkItemResultStatus.Success, ToSummary(task));
        }
        catch (DbUpdateConcurrencyException)
        {
            context.ChangeTracker.Clear();
            var candidates = includeDeletedOnConflict
                ? context.Tasks.IgnoreQueryFilters().Where(item =>
                    item.WorkspaceId == workspaceId &&
                    item.Project.ArchivedAt == null)
                : ActiveTasks(workspaceId);
            var currentVersion = await candidates
                .Where(item => item.Id == task.Id)
                .Select(item => (long?)item.RowVersion)
                .SingleOrDefaultAsync(cancellationToken);
            return currentVersion is null
                ? new(WorkItemResultStatus.NotFound)
                : new(
                    WorkItemResultStatus.Conflict,
                    CurrentRowVersion: currentVersion);
        }
    }

    private async Task<WorkItemResult<object>?> AuthorizeAsync(
        Guid actorUserId,
        Guid workspaceId,
        WorkspaceAction action,
        CancellationToken cancellationToken)
    {
        var access = await authorization.AuthorizeAsync(
            actorUserId, workspaceId, action, cancellationToken);
        return access.Status switch
        {
            WorkspaceAuthorizationStatus.Allowed => null,
            WorkspaceAuthorizationStatus.NotFound =>
                new(WorkItemResultStatus.NotFound),
            WorkspaceAuthorizationStatus.Forbidden =>
                new(WorkItemResultStatus.Forbidden),
            _ => throw new InvalidOperationException(
                "Unsupported authorization result.")
        };
    }

    private static WorkItemResult<T> ConvertFailure<T>(
        WorkItemResult<object> failure) => new(failure.Status);

    private Task<bool> ActiveProjectExistsAsync(
        Guid workspaceId,
        Guid projectId,
        CancellationToken cancellationToken) => context.Projects.AnyAsync(
        project => project.Id == projectId &&
            project.WorkspaceId == workspaceId &&
            project.ArchivedAt == null,
        cancellationToken);

    private Task<WorkTask?> FindParentAsync(
        Guid workspaceId,
        Guid projectId,
        Guid? parentTaskId,
        Guid? currentTaskId,
        CancellationToken cancellationToken) => parentTaskId is null ? Task.FromResult<WorkTask?>(null) :
        ActiveTasks(workspaceId).Include(parent => parent.Sprint)
        .SingleOrDefaultAsync(parent => parent.Id == parentTaskId &&
            parent.ProjectId == projectId &&
            parent.ParentTaskId == null &&
            parent.Id != currentTaskId,
            cancellationToken);

    private IQueryable<WorkTask> ActiveTasks(Guid workspaceId) =>
        context.Tasks.Where(task =>
            task.WorkspaceId == workspaceId &&
            task.Project.ArchivedAt == null);

    private IQueryable<WorkTask> TaskWithDetails(Guid workspaceId) => WithDetails(ActiveTasks(workspaceId));

    internal static IQueryable<WorkTask> WithDetails(IQueryable<WorkTask> tasks) =>
        tasks
            .Include(task => task.Project)
            .Include(task => task.Sprint)
            .Include(task => task.Status)
            .Include(task => task.CreatedByUser)
            .Include(task => task.Assignees)
            .ThenInclude(link => link.User)
            .Include(task => task.TaskLabels)
            .ThenInclude(link => link.Label);

    private static Dictionary<string, object?> Apply(
        WorkTask task,
        TaskMutation next)
    {
        var changes = new Dictionary<string, object?>();
        Change(changes, "title", task.Title, next.Title!.Trim(),
            value => task.Title = value);
        Change(changes, "description", task.Description,
            WorkItemValidation.NormalizeOptional(next.Description),
            value => task.Description = value);
        Change(changes, "priority", task.Priority, next.Priority!,
            value => task.Priority = value);
        Change(changes, "startDate", task.StartDate, next.StartDate,
            value => task.StartDate = value);
        Change(changes, "dueDate", task.DueDate, next.DueDate,
            value => task.DueDate = value);
        Change(changes, "estimatedMinutes", task.EstimatedMinutes,
            next.EstimatedMinutes, value => task.EstimatedMinutes = value);
        Change(changes, "parentTaskId", task.ParentTaskId, next.ParentTaskId,
            value => task.ParentTaskId = value);
        Change(changes, "type", task.Type, next.Type!, value => task.Type = value);
        return changes;
    }

    private static void Change<T>(
        Dictionary<string, object?> changes,
        string field,
        T before,
        T after,
        Action<T> apply)
    {
        if (EqualityComparer<T>.Default.Equals(before, after))
            return;

        changes[field] = new { from = before, to = after };
        apply(after);
    }

    internal static TaskActivityLog Activity(
        WorkTask task,
        Guid actorUserId,
        string eventType,
        object details,
        DateTimeOffset now) => new()
        {
            Id = Guid.NewGuid(),
            WorkspaceId = task.WorkspaceId,
            TaskId = task.Id,
            ActorUserId = actorUserId,
            EventType = eventType,
            Details = JsonSerializer.SerializeToDocument(details),
            CreatedAt = now
        };

    private static bool WasCascadeDeletedBy(
        WorkTask task,
        Guid cascadeRootTaskId)
    {
        return task.DeletedAt is not null && task.ActivityLogs.Any(deletion =>
            deletion.EventType == TaskActivityTypes.Deleted &&
            deletion.CreatedAt == task.DeletedAt &&
            deletion.Details.RootElement.TryGetProperty(
                "cascadeRootTaskId", out var root) &&
            root.ValueKind == JsonValueKind.String &&
            root.TryGetGuid(out var rootId) &&
            rootId == cascadeRootTaskId);
    }

    internal static TaskSummary ToSummary(WorkTask task) => new(
        task.Id,
        task.WorkspaceId,
        task.ProjectId,
        task.ParentTaskId,
        task.Title,
        task.Description,
        task.Priority,
        task.Status.ToSummary(),
        task.StartDate,
        task.DueDate,
        task.EstimatedMinutes,
        task.SourceType,
        task.SortKey,
        task.RowVersion,
        task.CreatedAt,
        task.UpdatedAt,
        task.Assignees
            .OrderBy(link => link.User.Email)
            .Select(link => new AssigneeSummary(
                link.UserId, link.User.Email!))
            .ToList(),
        task.TaskLabels
            .OrderBy(link => link.Label.Name)
            .Select(link => new LabelSummary(
                link.LabelId, link.Label.Name))
            .ToList(),
        task.CreatedByUser?.Email,
        FormattableString.Invariant($"{task.Project.Key}-{task.Number}"),
        task.Type,
        task.SprintId);

    private Task<ProjectTaskStatus?> FindStatusAsync(
        Guid workspaceId, Guid projectId, Guid? statusId,
        CancellationToken cancellationToken) => context.ProjectTaskStatuses.SingleOrDefaultAsync(
        status => status.WorkspaceId == workspaceId && status.ProjectId == projectId &&
            (statusId == null ? status.IsDefault : status.Id == statusId),
        cancellationToken);

    private static WorkItemResult<T> Invalid<T>(
        IReadOnlyDictionary<string, string[]> errors) =>
        new(WorkItemResultStatus.Invalid, Errors: errors);

    private static WorkItemResult<T> Invalid<T>(
        string field,
        string error) => Invalid<T>(
        new Dictionary<string, string[]> { [field] = [error] });

    private static WorkItemResult<TaskSummary> InvalidType() =>
        Invalid<TaskSummary>("type",
            "Select Task, Story or Bug for a top-level item. A child item must be a Subtask.");
}
