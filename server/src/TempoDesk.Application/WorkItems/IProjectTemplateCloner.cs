namespace TempoDesk.Application.WorkItems;

public sealed record CreateProjectFromTemplate(
    Guid TemplateId, Guid RequestId, string? Name, string? Description, string? Key);

public interface IProjectTemplateCloner
{
    Task<WorkItemResult<ProjectSummary>> CreateAsync(
        Guid actor, Guid workspace, CreateProjectFromTemplate request, CancellationToken ct = default);
}
