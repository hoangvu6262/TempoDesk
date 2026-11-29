using System.Text.Json;
using TempoDesk.Application.WorkItems;

namespace TempoDesk.Infrastructure.WorkItems.Persistence;

public sealed class ProjectSprint
{
    public Guid Id { get; set; }
    public Guid WorkspaceId { get; set; }
    public Guid ProjectId { get; set; }
    public string Name { get; set; } = "";
    public string? Goal { get; set; }
    public DateOnly? StartDate { get; set; }
    public DateOnly? EndDate { get; set; }
    public string Status { get; set; } = SprintStatuses.Draft;
    public DateTimeOffset? StartedAt { get; set; }
    public DateTimeOffset? CompletedAt { get; set; }
    public Guid CreatedByUserId { get; set; }
    public Guid? CompletedByUserId { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public long RowVersion { get; set; } = 1;
    public JsonDocument? CompletionSnapshot { get; set; }

    internal SprintSummary ToSummary() => new(
        Id, WorkspaceId, ProjectId, Name, Goal, StartDate, EndDate, Status,
        StartedAt, CompletedAt, CreatedByUserId, CompletedByUserId,
        CreatedAt, UpdatedAt, RowVersion);
}
