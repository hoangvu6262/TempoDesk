using Microsoft.EntityFrameworkCore;
using TempoDesk.Application.WorkItems;
using TempoDesk.Application.Workspaces;
using TempoDesk.Infrastructure.Identity;
using TempoDesk.Infrastructure.WorkItems.Persistence;

namespace TempoDesk.Infrastructure.WorkItems;

internal sealed class WorkSessionService(
    TempoDeskIdentityDbContext context,
    IWorkspaceAuthorizationService authorization,
    TimeProvider clock) : IWorkSessionService
{
    private static readonly TimeSpan MaximumRange = TimeSpan.FromDays(90);

    public async Task<WorkItemResult<IReadOnlyList<Guid>>> ListUnscheduledTaskIdsAsync(
        Guid actor, Guid workspace, Guid project, CancellationToken cancellationToken)
    {
        var access = await AuthorizeAsync(actor, workspace, WorkspaceAction.ViewWorkItems, cancellationToken);
        if (access != WorkItemResultStatus.Success) return new(access);
        if (!await Projects(workspace, project).AnyAsync(cancellationToken))
            return new(WorkItemResultStatus.NotFound);

        var ids = await Tasks(workspace, project)
            .Where(task => !context.WorkSessions.Any(session =>
                session.WorkspaceId == workspace && session.ProjectId == project && session.TaskId == task.Id))
            .Select(task => task.Id)
            .ToListAsync(cancellationToken);
        return new(WorkItemResultStatus.Success, ids);
    }

    public async Task<WorkItemResult<IReadOnlyList<WorkSessionSummary>>> ListAsync(
        Guid actor, Guid workspace, Guid project, DateTimeOffset? rangeStart, DateTimeOffset? rangeEnd,
        IReadOnlyList<Guid> memberIds, CancellationToken cancellationToken)
    {
        var access = await AuthorizeAsync(actor, workspace, WorkspaceAction.ViewWorkItems, cancellationToken);
        if (access != WorkItemResultStatus.Success) return new(access);
        if (!await Projects(workspace, project).AnyAsync(cancellationToken))
            return new(WorkItemResultStatus.NotFound);
        if (rangeStart is not { } start || rangeEnd is not { } end || end <= start || end - start > MaximumRange)
            return Invalid<IReadOnlyList<WorkSessionSummary>>("range", "Choose a positive calendar range of at most 90 days.");

        start = start.ToUniversalTime();
        end = end.ToUniversalTime();
        var query = ActiveTaskSessions(workspace, project).AsNoTracking()
            .Where(session => session.PlannedStart < end && session.PlannedEnd > start);
        if (memberIds.Count > 0)
            query = query.Where(session => session.Assignees.Any(link => memberIds.Contains(link.UserId)));
        var sessions = await query.Include(session => session.Assignees)
            .OrderBy(session => session.PlannedStart).ThenBy(session => session.Id)
            .ToListAsync(cancellationToken);
        return new(WorkItemResultStatus.Success, sessions.Select(session => session.ToSummary()).ToList());
    }

    public Task<WorkItemResult<WorkSessionSummary>> CreateAsync(
        Guid actor, Guid workspace, Guid project, Guid taskId, WorkSessionDraft draft, CancellationToken cancellationToken) =>
        SaveAsync(actor, workspace, project, taskId, null, draft, false, cancellationToken);

    public Task<WorkItemResult<WorkSessionSummary>> UpdateAsync(
        Guid actor, Guid workspace, Guid project, Guid sessionId, long rowVersion, WorkSessionDraft draft,
        CancellationToken cancellationToken) =>
        SaveAsync(actor, workspace, project, sessionId, rowVersion, draft, false, cancellationToken);

    public Task<WorkItemResult<WorkSessionSummary>> CopyAsync(
        Guid actor, Guid workspace, Guid project, Guid sessionId, long rowVersion, WorkSessionDraft draft,
        CancellationToken cancellationToken) =>
        SaveAsync(actor, workspace, project, sessionId, rowVersion, draft, true, cancellationToken);

    public async Task<WorkItemResult<WorkSessionSummary>> DeleteAsync(
        Guid actor, Guid workspace, Guid project, Guid sessionId, long rowVersion, CancellationToken cancellationToken)
    {
        await using var transaction = await WorkItemMutationLock.BeginAsync(context, workspace, cancellationToken);
        var access = await WriteAccessAsync(actor, workspace, project, cancellationToken);
        if (access != WorkItemResultStatus.Success) return new(access);
        var session = await ActiveTaskSessions(workspace, project)
            .SingleOrDefaultAsync(item => item.Id == sessionId, cancellationToken);
        if (session is null) return new(WorkItemResultStatus.NotFound);
        if (session.RowVersion != rowVersion)
            return new(WorkItemResultStatus.Conflict, CurrentRowVersion: session.RowVersion);
        context.WorkSessions.Remove(session);
        try
        {
            await context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            return new(WorkItemResultStatus.Success);
        }
        catch (DbUpdateConcurrencyException)
        {
            return new(WorkItemResultStatus.Conflict);
        }
    }

    private async Task<WorkItemResult<WorkSessionSummary>> SaveAsync(
        Guid actor, Guid workspace, Guid project, Guid targetId, long? rowVersion, WorkSessionDraft draft,
        bool copy, CancellationToken cancellationToken)
    {
        await using var transaction = await WorkItemMutationLock.BeginAsync(context, workspace, cancellationToken);
        var access = await WriteAccessAsync(actor, workspace, project, cancellationToken);
        if (access != WorkItemResultStatus.Success) return new(access);

        WorkSession? existing = null;
        var taskId = targetId;
        var now = AtDatabasePrecision(clock.GetUtcNow());
        if (rowVersion is { } expected)
        {
            existing = await ActiveTaskSessions(workspace, project).Include(item => item.Assignees)
                .SingleOrDefaultAsync(item => item.Id == targetId, cancellationToken);
            if (existing is null) return new(WorkItemResultStatus.NotFound);
            if (existing.RowVersion != expected)
                return new(WorkItemResultStatus.Conflict, CurrentRowVersion: existing.RowVersion);
            taskId = existing.TaskId;
        }
        else if (!await Tasks(workspace, project).AnyAsync(task => task.Id == taskId, cancellationToken))
            return new(WorkItemResultStatus.NotFound);

        if (draft.PlannedStart is not { } start || draft.PlannedEnd is not { } end ||
            AtDatabasePrecision(end) <= AtDatabasePrecision(start))
            return Invalid<WorkSessionSummary>("plannedEnd", "Enter a start and an end after the start.");
        var assignees = draft.AssignedUserIds?.Distinct().ToArray() ?? [];
        if (assignees.Length == 0 || await context.WorkspaceMembers.CountAsync(member => member.WorkspaceId == workspace &&
            assignees.Contains(member.UserId) && member.RemovedAt == null, cancellationToken) != assignees.Length)
            return Invalid<WorkSessionSummary>("assignedUserIds", "Choose active members of this workspace.");
        if (draft.EstimatedMinutes is <= 0)
            return Invalid<WorkSessionSummary>("estimatedMinutes", "Enter a positive estimate in minutes.");
        if (draft.Status is not ("planned" or "completed" or "cancelled"))
            return Invalid<WorkSessionSummary>("status", "Choose a valid session status.");

        var session = !copy && existing is not null ? existing : new WorkSession
        {
            Id = Guid.NewGuid(), WorkspaceId = workspace, ProjectId = project, TaskId = taskId,
            CreatedByUserId = actor, CreatedAt = now, UpdatedAt = now
        };
        foreach (var link in session.Assignees.Where(item => !assignees.Contains(item.UserId)).ToArray())
            session.Assignees.Remove(link);
        foreach (var userId in assignees.Except(session.Assignees.Select(item => item.UserId)).ToArray())
            session.Assignees.Add(new SessionAssignee { SessionId = session.Id, UserId = userId });
        session.PlannedStart = AtDatabasePrecision(start);
        session.PlannedEnd = AtDatabasePrecision(end);
        session.EstimatedMinutes = draft.EstimatedMinutes;
        session.Status = draft.Status;
        if (session != existing)
            context.WorkSessions.Add(session);
        else
        {
            session.RowVersion++;
            if (now > session.UpdatedAt) session.UpdatedAt = now;
        }
        if (copy)
        {
            var task = await Tasks(workspace, project).SingleAsync(item => item.Id == taskId, cancellationToken);
            context.TaskActivityLogs.Add(TaskService.Activity(task, actor, "work_session_copied",
                new { sourceSessionId = targetId, sessionId = session.Id }, now));
        }

        try
        {
            await context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            context.Entry(session).State = EntityState.Detached;
            return new(WorkItemResultStatus.Conflict);
        }
        return new(WorkItemResultStatus.Success, session.ToSummary());
    }

    private async Task<WorkItemResultStatus> WriteAccessAsync(Guid actor, Guid workspace, Guid project,
        CancellationToken cancellationToken)
    {
        var access = await AuthorizeAsync(actor, workspace, WorkspaceAction.ManageTasks, cancellationToken);
        if (access != WorkItemResultStatus.Success) return access;
        var ownerProject = await Projects(workspace, project).SingleOrDefaultAsync(cancellationToken);
        return ownerProject is null ? WorkItemResultStatus.NotFound
            : ownerProject.ArchivedAt is not null ? WorkItemResultStatus.Conflict : WorkItemResultStatus.Success;
    }

    private IQueryable<Project> Projects(Guid workspace, Guid project) => context.Projects.AsNoTracking()
        .Where(item => item.WorkspaceId == workspace && item.Id == project);

    private IQueryable<WorkTask> Tasks(Guid workspace, Guid project) => context.Tasks
        .Where(task => task.WorkspaceId == workspace && task.ProjectId == project);

    private IQueryable<WorkSession> ActiveTaskSessions(Guid workspace, Guid project)
    {
        var tasks = Tasks(workspace, project);
        return context.WorkSessions.Where(session => session.WorkspaceId == workspace && session.ProjectId == project &&
            tasks.Any(task => task.Id == session.TaskId));
    }

    private async Task<WorkItemResultStatus> AuthorizeAsync(
        Guid actor, Guid workspace, WorkspaceAction action, CancellationToken cancellationToken) =>
        (await authorization.AuthorizeAsync(actor, workspace, action, cancellationToken)).Status switch
        {
            WorkspaceAuthorizationStatus.Allowed => WorkItemResultStatus.Success,
            WorkspaceAuthorizationStatus.Forbidden => WorkItemResultStatus.Forbidden,
            _ => WorkItemResultStatus.NotFound
        };

    private static WorkItemResult<T> Invalid<T>(string field, string error) =>
        new(WorkItemResultStatus.Invalid, Errors: new Dictionary<string, string[]> { [field] = [error] });

    private static DateTimeOffset AtDatabasePrecision(DateTimeOffset timestamp) =>
        new(timestamp.UtcTicks - timestamp.UtcTicks % TimeSpan.TicksPerMicrosecond, TimeSpan.Zero);
}
