using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TempoDesk.Application.WorkItems;

namespace TempoDesk.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/workspaces/{workspaceId:guid}/projects/{projectId:guid}/statuses")]
public sealed class ProjectTaskStatusesController(IProjectTaskStatusService statuses) : ControllerBase
{
    private Guid Actor => WorkItemControllerSupport.UserId(this);

    [HttpGet]
    public async Task<IActionResult> List(Guid workspaceId, Guid projectId, CancellationToken cancellationToken) =>
        Respond(await statuses.ListAsync(Actor, workspaceId, projectId, cancellationToken));

    [HttpPost]
    public async Task<IActionResult> Create(Guid workspaceId, Guid projectId, CreateStatusRequest request,
        CancellationToken cancellationToken) =>
        Respond(await statuses.CreateAsync(Actor, workspaceId, projectId,
            request.Name, request.Color, request.Category, cancellationToken));

    [HttpPatch("{statusId:guid}")]
    public async Task<IActionResult> Update(Guid workspaceId, Guid projectId, Guid statusId,
        UpdateStatusRequest request, CancellationToken cancellationToken) =>
        Respond(await statuses.UpdateAsync(Actor, workspaceId, projectId, statusId,
            request.RowVersion, request.Name, request.Color, cancellationToken));

    [HttpPut("order")]
    public async Task<IActionResult> Reorder(Guid workspaceId, Guid projectId,
        IReadOnlyList<ExpectedStatus> order, CancellationToken cancellationToken)
    {
        if (order.Any(item => item is null))
            return Invalid("order", "Each ordered status must have an ID and version.");
        return Respond(await statuses.ReorderAsync(Actor, workspaceId, projectId, order, cancellationToken));
    }

    [HttpPut("default")]
    public async Task<IActionResult> SetDefault(Guid workspaceId, Guid projectId,
        ChangeStatusDefault request, CancellationToken cancellationToken) =>
        Respond(await statuses.SetDefaultAsync(Actor, workspaceId, projectId, request, cancellationToken));

    [HttpGet("{statusId:guid}/delete-impact")]
    public async Task<IActionResult> DeleteImpact(Guid workspaceId, Guid projectId, Guid statusId,
        CancellationToken cancellationToken) =>
        Respond(await statuses.DeleteImpactAsync(Actor, workspaceId, projectId, statusId, cancellationToken));

    [HttpDelete("{statusId:guid}")]
    public async Task<IActionResult> Delete(Guid workspaceId, Guid projectId, Guid statusId,
        DeleteProjectTaskStatus request, CancellationToken cancellationToken)
    {
        var result = await statuses.DeleteAsync(Actor, workspaceId, projectId, statusId, request, cancellationToken);
        return result.Status == WorkItemResultStatus.Success
            ? NoContent()
            : WorkItemControllerSupport.Failure(this, result);
    }

    private IActionResult Respond<T>(WorkItemResult<T> result) =>
        result.Status == WorkItemResultStatus.Success
            ? Ok(result.Value)
            : WorkItemControllerSupport.Failure(this, result);

    private IActionResult Invalid(string field, string message) =>
        WorkItemControllerSupport.Validation(this, new Dictionary<string, string[]> { [field] = [message] });

    public sealed record CreateStatusRequest(string? Name, string? Color, string? Category);
    public sealed record UpdateStatusRequest(string? Name, string? Color, long RowVersion);
}
