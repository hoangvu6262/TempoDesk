namespace TempoDesk.Application.WorkItems;

public static class WorkItemTypeValues
{
    public const string Task = "task";
    public const string Subtask = "subtask";
    public const string Story = "story";
    public const string Bug = "bug";

    public static bool IsValid(string? type, Guid? parentTaskId) =>
        parentTaskId is null ? type is Task or Story or Bug : type == Subtask;

    public static string ForParent(Guid? parentTaskId) =>
        parentTaskId is null ? Task : Subtask;
}

public static class WorkItemStatusValues
{
    public const int NameLimit = 100;
    public const string Todo = "todo";
    public const string InProgress = "in_progress";
    public const string Done = "done";

    public static bool IsValidCategory(string? category) => category is Todo or InProgress or Done;

    public static bool IsValidColor(string? color) =>
        color is "gray" or "blue" or "green" or "purple" or "orange" or "red";

    public static bool IsValidName(string? name) =>
        name is { Length: > 0 and <= NameLimit } && !name.Contains('\0');
}

public static class WorkItemPriorityValues
{
    public const string None = "none";
    public const string Low = "low";
    public const string Medium = "medium";
    public const string High = "high";
    public const string Urgent = "urgent";
}

public static class WorkItemSourceTypeValues
{
    public const string Manual = "manual";
    public const string Jira = "jira";
}

public static class WorkItemLimits
{
    public const int ProjectName = 200;
    public const int TaskTitle = 300;
    public const int LabelName = 100;
}

public static class TaskActivityTypes
{
    public const string Created = "task_created";
    public const string Updated = "task_updated";
    public const string AssigneesChanged = "assignees_changed";
    public const string LabelsChanged = "labels_changed";
    public const string CommentAdded = "comment_added";
    public const string CommentEdited = "comment_edited";
    public const string Deleted = "task_deleted";
    public const string Restored = "task_restored";
    public const string SprintChanged = "sprint_changed";
    public const string SprintCompleted = "sprint_completed";
}
