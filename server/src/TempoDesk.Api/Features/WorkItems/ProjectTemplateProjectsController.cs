using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TempoDesk.Application.WorkItems;

namespace TempoDesk.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/workspaces/{workspaceId:guid}/projects/from-template")]
public sealed class ProjectTemplateProjectsController(IProjectTemplateCloner cloner) : ControllerBase
{
    [HttpPost]
    public async Task<IActionResult> Create(
        Guid workspaceId, CreateProjectFromTemplateRequestDto request, CancellationToken cancellationToken)
    {
        var result = await cloner.CreateAsync(WorkItemControllerSupport.UserId(this), workspaceId,
            new(request.TemplateId, request.RequestId, request.Name, request.Description, request.Key),
            cancellationToken);
        if (result.Status != WorkItemResultStatus.Success)
            return WorkItemControllerSupport.Failure(this, result);

        var response = WorkItemControllerSupport.ToDto(result.Value!);
        return CreatedAtAction(nameof(ProjectsController.Read), "Projects",
            new { workspaceId, projectId = response.Id }, response);
    }
}
