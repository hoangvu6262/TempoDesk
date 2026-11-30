using Microsoft.EntityFrameworkCore;
using TempoDesk.Application.WorkItems;
using TempoDesk.Application.Workspaces;
using TempoDesk.Infrastructure.Identity;
using TempoDesk.Infrastructure.WorkItems.Persistence;

namespace TempoDesk.Infrastructure.WorkItems;

internal sealed class ProjectTemplateReader(
    TempoDeskIdentityDbContext context,
    IWorkspaceAuthorizationService authorization) : IProjectTemplateReader
{
    public async Task<WorkItemResult<IReadOnlyList<ProjectTemplateSummary>>> ListAsync(
        Guid actorUserId, Guid workspaceId, CancellationToken cancellationToken = default)
    {
        var access = await AuthorizeAsync(actorUserId, workspaceId, cancellationToken);
        if (access != WorkItemResultStatus.Success)
            return new(access);

        var templates = await VisibleTemplates(workspaceId)
            .OrderBy(template => template.WorkspaceId != null)
            .ThenBy(template => template.Name)
            .ThenBy(template => template.Id)
            .Select(template => new ProjectTemplateSummary(
                template.Id, template.Name, template.Description, template.Kind, template.SchemaVersion,
                template.WorkspaceId, template.CreatedByUserId, template.CreatedAt, template.UpdatedAt, template.RowVersion))
            .ToListAsync(cancellationToken);
        return new(WorkItemResultStatus.Success, templates);
    }

    public async Task<WorkItemResult<ProjectTemplatePreview>> GetAsync(
        Guid actorUserId, Guid workspaceId, Guid templateId, CancellationToken cancellationToken = default)
    {
        var access = await AuthorizeAsync(actorUserId, workspaceId, cancellationToken);
        if (access != WorkItemResultStatus.Success)
            return new(access);

        var template = await VisibleTemplates(workspaceId)
            .SingleOrDefaultAsync(item => item.Id == templateId, cancellationToken);
        if (template is null)
            return new(WorkItemResultStatus.NotFound);

        using var payload = template.Payload;
        var snapshot = ProjectTemplatePayloadValidator.Validate(template.SchemaVersion, payload.RootElement);
        if (snapshot.Status != WorkItemResultStatus.Success)
            return new(snapshot.Status, Errors: snapshot.Errors);

        var summary = new ProjectTemplateSummary(
            template.Id, template.Name, template.Description, template.Kind, template.SchemaVersion,
            template.WorkspaceId, template.CreatedByUserId, template.CreatedAt, template.UpdatedAt, template.RowVersion);
        return new(WorkItemResultStatus.Success, new(summary, snapshot.Value!));
    }

    private IQueryable<ProjectTemplate> VisibleTemplates(Guid workspaceId) =>
        context.ProjectTemplates.AsNoTracking()
            .Where(template => template.WorkspaceId == null || template.WorkspaceId == workspaceId);

    private async Task<WorkItemResultStatus> AuthorizeAsync(
        Guid actorUserId, Guid workspaceId, CancellationToken cancellationToken)
    {
        var access = await authorization.AuthorizeAsync(
            actorUserId, workspaceId, WorkspaceAction.ViewWorkItems, cancellationToken);
        return access.Status switch
        {
            WorkspaceAuthorizationStatus.Allowed => WorkItemResultStatus.Success,
            WorkspaceAuthorizationStatus.Forbidden => WorkItemResultStatus.Forbidden,
            _ => WorkItemResultStatus.NotFound
        };
    }
}
