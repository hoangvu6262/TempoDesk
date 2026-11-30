using System.Text.Json;

namespace TempoDesk.Infrastructure.WorkItems.Persistence;

public sealed class ProjectTemplateRequest
{
    public Guid WorkspaceId { get; set; }
    public Guid ActorUserId { get; set; }
    public Guid RequestId { get; set; }
    public string Fingerprint { get; set; } = null!;
    public JsonDocument Response { get; set; } = null!;
}
