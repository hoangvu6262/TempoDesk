using System.Text.Json;
using System.Text.Json.Serialization;

namespace TempoDesk.Application.WorkItems;

public static class ProjectTemplatePayloadValidator
{
    public const int SchemaVersion = 1;
    public const int MaximumEntries = 200;
    public const int MaximumPayloadBytes = 1_048_576;

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        AllowDuplicateProperties = false,
        PropertyNameCaseInsensitive = false,
        NumberHandling = JsonNumberHandling.Strict,
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow
    };

    public static WorkItemResult<ProjectTemplatePayload> Validate(int schemaVersion, JsonElement payload)
    {
        if (schemaVersion != SchemaVersion)
            return Invalid("schemaVersion", "Template schema version is not supported.");
        if (payload.ValueKind != JsonValueKind.Object)
            return Invalid("payload", "Template payload must be a JSON object.");
        if (JsonSerializer.SerializeToUtf8Bytes(payload).Length > MaximumPayloadBytes)
            return Invalid("payload", "Template payload must not exceed 1 MiB.");

        ProjectTemplatePayload snapshot;
        try
        {
            snapshot = payload.Deserialize<ProjectTemplatePayload>(JsonOptions)!;
        }
        catch (JsonException error)
        {
            var field = error.Path is { Length: > 2 } path ? path[2..] : "payload";
            return Invalid(field, "Template field is missing or has an invalid value.");
        }

        if (snapshot.Tasks is { Count: > MaximumEntries })
            return Invalid("tasks", $"Template must contain at most {MaximumEntries} tasks and subtasks combined.");

        var errors = new Dictionary<string, string[]>();
        ValidateStatuses(snapshot.Statuses, errors);
        ValidateTasks(snapshot.Tasks, errors);
        if (errors.Count > 0)
            return new(WorkItemResultStatus.Invalid, Errors: errors);

        return new(WorkItemResultStatus.Success, snapshot with
        {
            Statuses = snapshot.Statuses.Select(status => status with { Name = status.Name.Trim() }).ToArray(),
            Tasks = snapshot.Tasks.Select(task => task with
            {
                Title = task.Title.Trim(),
                Description = WorkItemValidation.NormalizeOptional(task.Description),
                Labels = task.Labels.Select(label => label.Trim()).ToArray()
            }).ToArray()
        });
    }

    private static void ValidateStatuses(
        IReadOnlyList<ProjectTemplateStatus>? statuses, Dictionary<string, string[]> errors)
    {
        if (statuses is null)
        {
            errors["statuses"] = ["Statuses must be an array."];
            return;
        }

        var names = new HashSet<string>(StringComparer.Ordinal);
        var categories = new HashSet<string>(StringComparer.Ordinal);
        var defaults = 0;
        for (var index = 0; index < statuses.Count; index++)
        {
            var status = statuses[index];
            var field = $"statuses[{index}]";
            if (status is null)
            {
                errors[field] = ["Status must be an object."];
                continue;
            }

            var name = status.Name?.Trim();
            if (!WorkItemStatusValues.IsValidName(name))
                errors[$"{field}.name"] = [$"Status name must contain 1 to {WorkItemStatusValues.NameLimit} characters."];
            else if (!names.Add(name!.ToUpperInvariant()))
                errors[$"{field}.name"] = ["Status name must be unique."];

            if (!WorkItemStatusValues.IsValidColor(status.Color))
                errors[$"{field}.color"] = ["Status color is invalid."];
            if (WorkItemStatusValues.IsValidCategory(status.Category))
                categories.Add(status.Category);
            else
                errors[$"{field}.category"] = ["Status category is invalid."];
            if (status.IsDefault)
            {
                defaults++;
                if (status.Category != WorkItemStatusValues.Todo)
                    errors[$"{field}.isDefault"] = ["The default status must belong to the todo category."];
            }
        }

        var boardErrors = new List<string>();
        if (categories.Count != 3)
            boardErrors.Add("Include at least one status in each category: todo, in_progress, and done.");
        if (defaults != 1)
            boardErrors.Add("Set exactly one default status.");
        if (boardErrors.Count > 0)
            errors["statuses"] = boardErrors.ToArray();
    }

    private static void ValidateTasks(
        IReadOnlyList<ProjectTemplateTask>? tasks, Dictionary<string, string[]> errors)
    {
        if (tasks is null)
        {
            errors["tasks"] = ["Tasks must be an array."];
            return;
        }

        var byKey = new Dictionary<string, ProjectTemplateTask>(StringComparer.Ordinal);
        for (var index = 0; index < tasks.Count; index++)
        {
            var task = tasks[index];
            if (task is null)
                errors[$"tasks[{index}]"] = ["Task must be an object."];
            else if (string.IsNullOrWhiteSpace(task.Key) || task.Key.Contains('\0') || !byKey.TryAdd(task.Key, task))
                errors[$"tasks[{index}].key"] = ["Task key must be nonblank and unique."];
        }

        for (var index = 0; index < tasks.Count; index++)
        {
            var task = tasks[index];
            if (task is null)
                continue;

            var field = $"tasks[{index}]";
            if (task.ParentKey is { } parentKey &&
                (parentKey == task.Key || !byKey.TryGetValue(parentKey, out var parent) || parent.ParentKey is not null))
                errors[$"{field}.parentKey"] = ["Parent key must refer to a different root task in this template."];
            if (!WorkItemTypeValues.IsValid(task.Type, task.ParentKey is null ? null : Guid.Empty))
                errors[$"{field}.type"] = ["Task type is invalid for its parent relationship."];

            var mutation = new TaskMutation(task.Title, task.Description, task.Priority,
                null, null, null, task.EstimatedMinutes, ParentTaskId: null);
            foreach (var error in WorkItemValidation.Task(mutation))
                errors[$"{field}.{error.Key}"] = error.Value;
            if (task.Title?.Contains('\0') == true)
                errors[$"{field}.title"] = ["Title contains an invalid character."];
            if (task.Description?.Contains('\0') == true)
                errors[$"{field}.description"] = ["Description contains an invalid character."];
            ValidateLabels(task.Labels, field, errors);
        }
    }

    private static void ValidateLabels(IReadOnlyList<string>? labels, string field, Dictionary<string, string[]> errors)
    {
        if (labels is null)
        {
            errors[$"{field}.labels"] = ["Labels must be an array."];
            return;
        }

        var names = new HashSet<string>(StringComparer.Ordinal);
        for (var index = 0; index < labels.Count; index++)
        {
            var path = $"{field}.labels[{index}]";
            var label = WorkItemValidation.Label(labels[index]);
            if (label.Errors.TryGetValue("name", out var nameErrors))
                errors[path] = nameErrors;
            else if (label.Value!.Contains('\0'))
                errors[path] = ["Label contains an invalid character."];
            else if (!names.Add(label.NormalizedValue!))
                errors[path] = ["Label name must be unique on the task."];
        }
    }

    private static WorkItemResult<ProjectTemplatePayload> Invalid(string field, string message) =>
        new(WorkItemResultStatus.Invalid, Errors: new Dictionary<string, string[]> { [field] = [message] });
}
