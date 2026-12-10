namespace TempoDesk.Application.WorkItems;

public sealed record WorkSessionDraft(
    IReadOnlyList<Guid>? AssignedUserIds, DateTimeOffset? PlannedStart, DateTimeOffset? PlannedEnd,
    int? EstimatedMinutes = null, string Status = "planned");

public sealed record WorkSessionSummary(
    Guid Id, Guid WorkspaceId, Guid ProjectId, Guid TaskId, IReadOnlyList<Guid> AssignedUserIds,
    Guid CreatedByUserId, DateTimeOffset PlannedStart, DateTimeOffset PlannedEnd,
    DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt, long RowVersion, int? EstimatedMinutes, string Status);

public interface IWorkSessionService
{
    Task<WorkItemResult<IReadOnlyList<Guid>>> ListUnscheduledTaskIdsAsync(
        Guid actor, Guid workspace, Guid project, CancellationToken cancellationToken);

    Task<WorkItemResult<IReadOnlyList<WorkSessionSummary>>> ListAsync(
        Guid actor, Guid workspace, Guid project, DateTimeOffset? rangeStart, DateTimeOffset? rangeEnd,
        IReadOnlyList<Guid> memberIds, CancellationToken cancellationToken);

    Task<WorkItemResult<WorkSessionSummary>> CreateAsync(
        Guid actor, Guid workspace, Guid project, Guid taskId, WorkSessionDraft draft, CancellationToken cancellationToken);

    Task<WorkItemResult<WorkSessionSummary>> UpdateAsync(
        Guid actor, Guid workspace, Guid project, Guid sessionId, long rowVersion, WorkSessionDraft draft,
        CancellationToken cancellationToken);

    Task<WorkItemResult<WorkSessionSummary>> CopyAsync(
        Guid actor, Guid workspace, Guid project, Guid sessionId, long rowVersion, WorkSessionDraft draft,
        CancellationToken cancellationToken);

    Task<WorkItemResult<WorkSessionSummary>> DeleteAsync(
        Guid actor, Guid workspace, Guid project, Guid sessionId, long rowVersion, CancellationToken cancellationToken);
}
