using System.Text.Json;

namespace TempoDesk.Infrastructure.WorkItems.Persistence;

public sealed class ProjectTemplate
{
    public Guid Id { get; set; }
    public string Name { get; set; } = null!;
    public string? Description { get; set; }
    public string Kind { get; set; } = null!;
    public int SchemaVersion { get; set; }
    public Guid? WorkspaceId { get; set; }
    public Guid? CreatedByUserId { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public long RowVersion { get; set; } = 1;
    public JsonDocument Payload { get; set; } = null!;
}
