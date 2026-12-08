using TempoDesk.Application.WorkItems;

namespace TempoDesk.Api.Controllers;

public sealed record ProjectResponseDto(
    Guid Id,
    string Name,
    string? Description,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt,
    string Key,
    bool BacklogSprintEnabled = true);

public sealed record AssigneeResponseDto(Guid UserId, string Email);

public sealed record LabelResponseDto(Guid Id, string Name);

public sealed record TaskResponseDto(
    Guid Id,
    Guid WorkspaceId,
    Guid ProjectId,
    Guid? ParentTaskId,
    string Title,
    string? Description,
    string Priority,
    ProjectTaskStatusSummary Status,
    DateOnly? StartDate,
    DateOnly? DueDate,
    int? EstimatedMinutes,
    string SourceType,
    decimal SortKey,
    long RowVersion,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt,
    IReadOnlyList<AssigneeResponseDto> Assignees,
    IReadOnlyList<LabelResponseDto> Labels,
    string? ReporterEmail,
    string Key,
    string Type,
    Guid? SprintId);

public sealed record TaskCommentResponseDto(
    Guid Id,
    Guid AuthorUserId,
    string AuthorEmail,
    string Body,
    DateTimeOffset CreatedAt,
    Guid? ParentCommentId,
    IReadOnlyList<CommentReaction> Reactions,
    bool IsAuthor);

public sealed record TaskActivityResponseDto(
    Guid Id,
    Guid ActorUserId,
    string ActorEmail,
    string EventType,
    System.Text.Json.JsonElement Details,
    DateTimeOffset CreatedAt);

public sealed record MyWorkResponseDto(
    IReadOnlyList<TaskResponseDto> RecentlyCompleted,
    IReadOnlyList<TaskResponseDto> Overdue,
    IReadOnlyList<TaskResponseDto> Today,
    IReadOnlyList<TaskResponseDto> Upcoming,
    IReadOnlyList<TaskResponseDto> Later,
    IReadOnlyList<TaskResponseDto> Unscheduled);
