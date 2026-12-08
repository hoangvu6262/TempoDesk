using System.Text.Json;

namespace TempoDesk.Api.Controllers;

public sealed record CreateProjectRequestDto(
    string? Name,
    string? Description,
    string? Key = null);

public sealed record UpdateProjectRequestDto(
    JsonElement? Name,
    JsonElement? Description);

public sealed record CreateTaskRequestDto(
    string? Title,
    string? Description,
    string? Priority,
    Guid? StatusId,
    DateOnly? StartDate,
    DateOnly? DueDate,
    int? EstimatedMinutes,
    Guid? ParentTaskId,
    string? Type = null,
    Guid? SprintId = null);

public sealed record UpdateTaskRequestDto(
    JsonElement Title = default,
    JsonElement Description = default,
    JsonElement Priority = default,
    JsonElement StatusId = default,
    JsonElement StartDate = default,
    JsonElement DueDate = default,
    JsonElement EstimatedMinutes = default,
    JsonElement ParentTaskId = default,
    TaskBoardPositionRequestDto? BoardPosition = null,
    JsonElement Type = default);

public sealed record TaskBoardPositionRequestDto(Guid? BeforeTaskId);

public sealed record ReplaceTaskAssigneesRequestDto(
    IReadOnlyList<Guid>? UserIds);

public sealed record ReplaceTaskLabelsRequestDto(
    IReadOnlyList<string?>? Names);

public sealed record AddTaskCommentRequestDto(string? Body, Guid? ParentCommentId = null);

public sealed record EditTaskCommentRequestDto(string? Body, string? PreviousBody);

public sealed record SetTaskCommentReactionRequestDto(bool Reacted);
