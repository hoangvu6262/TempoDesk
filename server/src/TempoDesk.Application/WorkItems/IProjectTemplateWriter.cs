namespace TempoDesk.Application.WorkItems;

public interface IProjectTemplateWriter
{
    Task<WorkItemResult<ProjectTemplatePreview>> SaveAsync(
        Guid actor, Guid workspace, Guid projectId, string? name, string? description, CancellationToken ct = default);

    Task<WorkItemResult<ProjectTemplateSummary>> UpdateAsync(
        Guid actor, Guid workspace, Guid templateId, long rowVersion,
        FieldUpdate<string> name, FieldUpdate<string?> description, CancellationToken ct = default);

    Task<WorkItemResult<object>> DeleteAsync(
        Guid actor, Guid workspace, Guid templateId, long rowVersion, CancellationToken ct = default);
}
