using TempoDesk.Application.WorkItems;

namespace TempoDesk.Infrastructure.WorkItems.Persistence;

public sealed class ProjectTaskStatus
{
    public Guid Id { get; set; }
    public Guid WorkspaceId { get; set; }
    public Guid ProjectId { get; set; }
    public string Name { get; set; } = null!;
    public string NormalizedName { get; set; } = null!;
    public string Color { get; set; } = null!;
    public string Category { get; set; } = null!;
    public decimal SortKey { get; set; }
    public bool IsDefault { get; set; }
    public long RowVersion { get; set; } = 1;
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }

    internal ProjectTaskStatusSummary ToSummary() =>
        new(Id, Name, Color, Category, SortKey, IsDefault, RowVersion);

    internal object ActivityValue() => new { id = Id, name = Name, category = Category };

    internal static IEnumerable<ProjectTaskStatus> Defaults(Project project)
    {
        yield return Create("To do", "gray", WorkItemStatusValues.Todo, 0);
        yield return Create("In progress", "blue", WorkItemStatusValues.InProgress, 1);
        yield return Create("Done", "green", WorkItemStatusValues.Done, 2);

        ProjectTaskStatus Create(string name, string color, string category, decimal order) => new()
        {
            Id = Guid.NewGuid(),
            WorkspaceId = project.WorkspaceId,
            ProjectId = project.Id,
            Name = name,
            NormalizedName = name.ToUpperInvariant(),
            Color = color,
            Category = category,
            SortKey = order,
            IsDefault = category == WorkItemStatusValues.Todo,
            CreatedAt = project.CreatedAt,
            UpdatedAt = project.CreatedAt
        };
    }
}
