using System.Text.Json.Serialization;

namespace TempoDesk.Application.WorkItems;

public sealed record ProjectTemplatePayload(
    [property: JsonRequired] bool BacklogSprintEnabled,
    [property: JsonRequired] IReadOnlyList<ProjectTemplateStatus> Statuses,
    [property: JsonRequired] IReadOnlyList<ProjectTemplateTask> Tasks);

public sealed record ProjectTemplateStatus(
    [property: JsonRequired] string Name,
    [property: JsonRequired] string Color,
    [property: JsonRequired] string Category,
    [property: JsonRequired] bool IsDefault);

public sealed record ProjectTemplateTask(
    [property: JsonRequired] string Key,
    string? ParentKey,
    [property: JsonRequired] string Type,
    [property: JsonRequired] string Title,
    string? Description,
    [property: JsonRequired] string Priority,
    int? EstimatedMinutes,
    [property: JsonRequired] IReadOnlyList<string> Labels);
