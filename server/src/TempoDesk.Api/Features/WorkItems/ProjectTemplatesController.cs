using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TempoDesk.Application.WorkItems;

namespace TempoDesk.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/workspaces/{workspaceId:guid}/project-templates")]
public sealed class ProjectTemplatesController(IProjectTemplateReader reader, IProjectTemplateWriter writer)
    : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List(Guid workspaceId, CancellationToken cancellationToken)
    {
        var result = await reader.ListAsync(WorkItemControllerSupport.UserId(this), workspaceId, cancellationToken);
        return result.Status == WorkItemResultStatus.Success ? Ok(result.Value) : WorkItemControllerSupport.Failure(this, result);
    }

    [HttpGet("{templateId:guid}")]
    public async Task<IActionResult> Read(Guid workspaceId, Guid templateId, CancellationToken cancellationToken)
    {
        var result = await reader.GetAsync(WorkItemControllerSupport.UserId(this), workspaceId, templateId, cancellationToken);
        return result.Status == WorkItemResultStatus.Success ? Ok(result.Value) : WorkItemControllerSupport.Failure(this, result);
    }

    [HttpPost("from-project")]
    public async Task<IActionResult> Save(
        Guid workspaceId, SaveProjectTemplateRequestDto request, CancellationToken cancellationToken)
    {
        var result = await writer.SaveAsync(WorkItemControllerSupport.UserId(this), workspaceId,
            request.ProjectId, request.Name, request.Description, cancellationToken);
        if (result.Status != WorkItemResultStatus.Success)
            return WorkItemControllerSupport.Failure(this, result);

        var preview = result.Value!;
        return CreatedAtAction(nameof(Read), new { workspaceId, templateId = preview.Summary.Id }, preview);
    }

    [HttpPatch("{templateId:guid}")]
    public async Task<IActionResult> Update(
        Guid workspaceId, Guid templateId, UpdateProjectTemplateRequestDto request, CancellationToken cancellationToken)
    {
        var errors = new Dictionary<string, string[]>();
        if (!WorkItemControllerSupport.TryRequiredString(Present(request.Name), out var name, out var nameError))
            errors["name"] = [nameError!];
        if (!WorkItemControllerSupport.TryNullableString(Present(request.Description), out var description, out var descriptionError))
            errors["description"] = [descriptionError!];
        if (request.RowVersion <= 0)
            errors["rowVersion"] = ["Row version must be positive."];
        if (errors.Count > 0)
            return WorkItemControllerSupport.Validation(this, errors);

        var result = await writer.UpdateAsync(WorkItemControllerSupport.UserId(this), workspaceId,
            templateId, request.RowVersion, name, description, cancellationToken);
        return result.Status == WorkItemResultStatus.Success ? Ok(result.Value) : WorkItemControllerSupport.Failure(this, result);
    }

    [HttpDelete("{templateId:guid}")]
    public async Task<IActionResult> Delete(
        Guid workspaceId, Guid templateId, DeleteProjectTemplateRequestDto request, CancellationToken cancellationToken)
    {
        var result = await writer.DeleteAsync(WorkItemControllerSupport.UserId(this), workspaceId,
            templateId, request.RowVersion, cancellationToken);
        return result.Status == WorkItemResultStatus.Success ? NoContent() : WorkItemControllerSupport.Failure(this, result);
    }

    private static JsonElement? Present(JsonElement element) =>
        element.ValueKind == JsonValueKind.Undefined ? null : element;
}
