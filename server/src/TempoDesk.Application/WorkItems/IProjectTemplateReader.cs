namespace TempoDesk.Application.WorkItems;

public sealed record ProjectTemplateSummary(
    Guid Id,
    string Name,
    string? Description,
    string Kind,
    int SchemaVersion,
    Guid? WorkspaceId,
    Guid? CreatedByUserId,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt,
    long RowVersion);

public sealed record ProjectTemplatePreview(ProjectTemplateSummary Summary, ProjectTemplatePayload Payload);

public interface IProjectTemplateReader
{
    Task<WorkItemResult<IReadOnlyList<ProjectTemplateSummary>>> ListAsync(
        Guid actorUserId, Guid workspaceId, CancellationToken cancellationToken = default);

    Task<WorkItemResult<ProjectTemplatePreview>> GetAsync(
        Guid actorUserId, Guid workspaceId, Guid templateId, CancellationToken cancellationToken = default);
}
