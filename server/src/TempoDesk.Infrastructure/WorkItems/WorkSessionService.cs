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

    public async Task<WorkItemResult<IReadOnlyList<WorkSessionSummary>>> ListAsync(
        Guid actor, Guid workspace, Guid project, DateTimeOffset? rangeStart, DateTimeOffset? rangeEnd,
        CancellationToken cancellationToken)
    {
        var access = await AuthorizeAsync(actor, workspace, WorkspaceAction.ViewWorkItems, cancellationToken);
        if (access != WorkItemResultStatus.Success) return new(access);
        if (!await Projects(workspace, project).AnyAsync(cancellationToken))
            return new(WorkItemResultStatus.NotFound);
        if (rangeStart is not { } start || rangeEnd is not { } end || end <= start || end - start > MaximumRange)
            return Invalid<IReadOnlyList<WorkSessionSummary>>("range", "Choose a positive calendar range of at most 90 days.");

        start = start.ToUniversalTime();
        end = end.ToUniversalTime();
        var sessions = await ActiveTaskSessions(workspace, project).AsNoTracking()
            .Where(session => session.PlannedStart < end && session.PlannedEnd > start)
            .OrderBy(session => session.PlannedStart).ThenBy(session => session.Id)
            .ToListAsync(cancellationToken);
        return new(WorkItemResultStatus.Success, sessions.Select(session => session.ToSummary()).ToList());
    }

    public Task<WorkItemResult<WorkSessionSummary>> CreateAsync(
        Guid actor, Guid workspace, Guid project, Guid taskId, WorkSessionDraft draft, CancellationToken cancellationToken) =>
        SaveAsync(actor, workspace, project, taskId, null, draft, cancellationToken);

    public Task<WorkItemResult<WorkSessionSummary>> UpdateAsync(
        Guid actor, Guid workspace, Guid project, Guid sessionId, long rowVersion, WorkSessionDraft draft,
        CancellationToken cancellationToken) =>
        SaveAsync(actor, workspace, project, sessionId, rowVersion, draft, cancellationToken);

    private async Task<WorkItemResult<WorkSessionSummary>> SaveAsync(
        Guid actor, Guid workspace, Guid project, Guid targetId, long? rowVersion, WorkSessionDraft draft,
        CancellationToken cancellationToken)
    {
        await using var transaction = await WorkItemMutationLock.BeginAsync(context, workspace, cancellationToken);
        var access = await AuthorizeAsync(actor, workspace, WorkspaceAction.ManageTasks, cancellationToken);
        if (access != WorkItemResultStatus.Success) return new(access);
        var ownerProject = await Projects(workspace, project).SingleOrDefaultAsync(cancellationToken);
        if (ownerProject is null) return new(WorkItemResultStatus.NotFound);
        if (ownerProject.ArchivedAt is not null) return new(WorkItemResultStatus.Conflict);

        WorkSession session;
        var now = AtDatabasePrecision(clock.GetUtcNow());
        if (rowVersion is { } expected)
        {
            var existing = await ActiveTaskSessions(workspace, project)
                .SingleOrDefaultAsync(item => item.Id == targetId, cancellationToken);
            if (existing is null) return new(WorkItemResultStatus.NotFound);
            if (existing.RowVersion != expected)
                return new(WorkItemResultStatus.Conflict, CurrentRowVersion: existing.RowVersion);
            session = existing;
        }
        else
        {
            if (!await Tasks(workspace, project).AnyAsync(task => task.Id == targetId, cancellationToken))
                return new(WorkItemResultStatus.NotFound);
            session = new WorkSession
            {
                Id = Guid.NewGuid(), WorkspaceId = workspace, ProjectId = project, TaskId = targetId,
                CreatedByUserId = actor, CreatedAt = now, UpdatedAt = now
            };
        }

        if (draft.PlannedStart is not { } start || draft.PlannedEnd is not { } end ||
            AtDatabasePrecision(end) <= AtDatabasePrecision(start))
            return Invalid<WorkSessionSummary>("plannedEnd", "Enter a start and an end after the start.");
        if (!await context.WorkspaceMembers.AnyAsync(member => member.WorkspaceId == workspace &&
            member.UserId == draft.AssignedUserId && member.RemovedAt == null, cancellationToken))
            return Invalid<WorkSessionSummary>("assignedUserId", "Choose an active member of this workspace.");

        session.AssignedUserId = draft.AssignedUserId;
        session.PlannedStart = AtDatabasePrecision(start);
        session.PlannedEnd = AtDatabasePrecision(end);
        if (rowVersion is null)
            context.WorkSessions.Add(session);
        else
        {
            session.RowVersion++;
            if (now > session.UpdatedAt) session.UpdatedAt = now;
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
