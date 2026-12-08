namespace TempoDesk.Application.WorkItems;

public sealed record WorkSessionDraft(Guid AssignedUserId, DateTimeOffset? PlannedStart, DateTimeOffset? PlannedEnd);

public sealed record WorkSessionSummary(
    Guid Id, Guid WorkspaceId, Guid ProjectId, Guid TaskId, Guid AssignedUserId,
    Guid CreatedByUserId, DateTimeOffset PlannedStart, DateTimeOffset PlannedEnd,
    DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt, long RowVersion);

public interface IWorkSessionService
{
    Task<WorkItemResult<IReadOnlyList<WorkSessionSummary>>> ListAsync(
        Guid actor, Guid workspace, Guid project, DateTimeOffset? rangeStart, DateTimeOffset? rangeEnd,
        CancellationToken cancellationToken);

    Task<WorkItemResult<WorkSessionSummary>> CreateAsync(
        Guid actor, Guid workspace, Guid project, Guid taskId, WorkSessionDraft draft, CancellationToken cancellationToken);

    Task<WorkItemResult<WorkSessionSummary>> UpdateAsync(
        Guid actor, Guid workspace, Guid project, Guid sessionId, long rowVersion, WorkSessionDraft draft,
        CancellationToken cancellationToken);
}
