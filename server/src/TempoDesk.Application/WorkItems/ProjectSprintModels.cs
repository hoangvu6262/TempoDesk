namespace TempoDesk.Application.WorkItems;

public static class SprintStatuses
{
    public const string Draft = "draft";
    public const string Active = "active";
    public const string Completed = "completed";
}

public sealed record SprintDraft(string? Name, string? Goal, DateOnly? StartDate, DateOnly? EndDate);

public sealed record SprintSummary(
    Guid Id, Guid WorkspaceId, Guid ProjectId, string Name, string? Goal,
    DateOnly? StartDate, DateOnly? EndDate, string Status,
    DateTimeOffset? StartedAt, DateTimeOffset? CompletedAt,
    Guid CreatedByUserId, Guid? CompletedByUserId,
    DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt, long RowVersion);

public sealed record SprintCompletionPreview(
    long RowVersion, string CompletionToken, int DoneCount, int CarriedCount,
    IReadOnlyList<Guid> BlockedParentIds, int FinishedCount, int UnfinishedCount);

public sealed record SprintTaskSnapshot(
    Guid TaskId, Guid? ParentTaskId, string Key, string Title, string? Description,
    string Type, string Priority, DateOnly? StartDate, DateOnly? DueDate,
    int? EstimatedMinutes, Guid StatusId, string StatusName, string StatusCategory,
    string StatusColor, bool Carried, Guid? DestinationSprintId);
