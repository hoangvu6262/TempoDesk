using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TempoDesk.Application.WorkItems;

namespace TempoDesk.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/workspaces/{workspaceId:guid}/projects/{projectId:guid}")]
public sealed class ProjectSprintsController(IProjectSprintService sprints) : ControllerBase
{
    [HttpGet("sprints")]
    public async Task<IActionResult> List(Guid workspaceId, Guid projectId, CancellationToken cancellationToken) =>
        Respond(await sprints.ListAsync(Actor, workspaceId, projectId, cancellationToken));

    [HttpPost("sprints")]
    public async Task<IActionResult> Create(Guid workspaceId, Guid projectId, SprintDraft draft,
        CancellationToken cancellationToken)
    {
        var result = await sprints.CreateAsync(Actor, workspaceId, projectId, draft, cancellationToken);
        if (result.Status != WorkItemResultStatus.Success) return WorkItemControllerSupport.Failure(this, result);
        Response.Headers.ETag = $"\"{result.Value!.RowVersion}\"";
        return StatusCode(StatusCodes.Status201Created, result.Value);
    }

    [HttpPut("sprints/{sprintId:guid}")]
    public async Task<IActionResult> Update(Guid workspaceId, Guid projectId, Guid sprintId,
        SprintDraft draft, CancellationToken cancellationToken) =>
        WorkItemControllerSupport.TryParseIfMatch(this, out var version)
            ? Respond(await sprints.UpdateAsync(Actor, workspaceId, projectId, sprintId, version, draft, cancellationToken))
            : MissingVersion();

    [HttpPost("sprints/{sprintId:guid}/start")]
    public async Task<IActionResult> Start(Guid workspaceId, Guid projectId, Guid sprintId,
        CancellationToken cancellationToken) =>
        WorkItemControllerSupport.TryParseIfMatch(this, out var version)
            ? Respond(await sprints.StartAsync(Actor, workspaceId, projectId, sprintId, version, cancellationToken))
            : MissingVersion();

    [HttpDelete("sprints/{sprintId:guid}")]
    public async Task<IActionResult> Delete(Guid workspaceId, Guid projectId, Guid sprintId,
        CancellationToken cancellationToken)
    {
        if (!WorkItemControllerSupport.TryParseIfMatch(this, out var version)) return MissingVersion();
        var result = await sprints.DeleteAsync(Actor, workspaceId, projectId, sprintId, version, cancellationToken);
        return result.Status == WorkItemResultStatus.Success ? NoContent() : WorkItemControllerSupport.Failure(this, result);
    }

    [HttpGet("sprints/{sprintId:guid}/completion-preview")]
    public async Task<IActionResult> Preview(Guid workspaceId, Guid projectId, Guid sprintId,
        CancellationToken cancellationToken) =>
        Respond(await sprints.PreviewAsync(Actor, workspaceId, projectId, sprintId, cancellationToken));

    [HttpPost("sprints/{sprintId:guid}/complete")]
    public async Task<IActionResult> Complete(Guid workspaceId, Guid projectId, Guid sprintId,
        CompleteSprintRequest request, CancellationToken cancellationToken)
    {
        if (!WorkItemControllerSupport.TryParseIfMatch(this, out var version)) return MissingVersion();
        if (string.IsNullOrWhiteSpace(request.CompletionToken))
            return WorkItemControllerSupport.Validation(this, new Dictionary<string, string[]>
            {
                ["completionToken"] = ["Load the completion preview before closing the sprint."]
            });
        return Respond(await sprints.CompleteAsync(Actor, workspaceId, projectId, sprintId, version,
            request.CompletionToken, request.DestinationSprintId, cancellationToken));
    }

    [HttpGet("sprints/{sprintId:guid}/snapshot")]
    public async Task<IActionResult> Snapshot(Guid workspaceId, Guid projectId, Guid sprintId,
        CancellationToken cancellationToken) =>
        Respond(await sprints.SnapshotAsync(Actor, workspaceId, projectId, sprintId, cancellationToken));

    [HttpPut("tasks/{taskId:guid}/sprint")]
    public async Task<IActionResult> MoveTask(Guid workspaceId, Guid projectId, Guid taskId,
        MoveSprintTaskRequest request, CancellationToken cancellationToken)
    {
        if (!WorkItemControllerSupport.TryParseIfMatch(this, out var version)) return MissingVersion();
        var result = await sprints.MoveTaskAsync(Actor, workspaceId, projectId, taskId, version,
            request.DestinationSprintId, cancellationToken);
        return result.Status == WorkItemResultStatus.Success
            ? WorkItemControllerSupport.TaskSuccess(this, result.Value!)
            : WorkItemControllerSupport.Failure(this, result);
    }

    private Guid Actor => WorkItemControllerSupport.UserId(this);

    private IActionResult Respond<T>(WorkItemResult<T> result)
    {
        if (result.Status != WorkItemResultStatus.Success)
            return WorkItemControllerSupport.Failure(this, result);
        if (result.Value is SprintSummary sprint)
            Response.Headers.ETag = $"\"{sprint.RowVersion}\"";
        return Ok(result.Value);
    }

    private IActionResult MissingVersion() => WorkItemControllerSupport.Validation(this,
        new Dictionary<string, string[]> { ["ifMatch"] = ["If-Match must contain one quoted positive row version."] });

    public sealed record CompleteSprintRequest(
        string? CompletionToken, [property: JsonRequired] Guid? DestinationSprintId);

    public sealed record MoveSprintTaskRequest([property: JsonRequired] Guid? DestinationSprintId);
}
