using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TempoDesk.Application.WorkItems;

namespace TempoDesk.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/workspaces/{workspaceId:guid}/projects/{projectId:guid}")]
public sealed class WorkSessionsController(IWorkSessionService sessions) : ControllerBase
{
    [HttpGet("work-sessions")]
    public async Task<IActionResult> List(Guid workspaceId, Guid projectId,
        [FromQuery] DateTimeOffset? from, [FromQuery] DateTimeOffset? to, CancellationToken cancellationToken,
        [FromQuery] Guid[]? memberIds = null)
    {
        var result = await sessions.ListAsync(Actor, workspaceId, projectId, from, to, memberIds ?? [], cancellationToken);
        return result.Status == WorkItemResultStatus.Success ? Ok(result.Value) : WorkItemControllerSupport.Failure(this, result);
    }

    [HttpGet("work-sessions/unscheduled-task-ids")]
    public async Task<IActionResult> ListUnscheduledTaskIds(Guid workspaceId, Guid projectId,
        CancellationToken cancellationToken)
    {
        var result = await sessions.ListUnscheduledTaskIdsAsync(Actor, workspaceId, projectId, cancellationToken);
        return result.Status == WorkItemResultStatus.Success ? Ok(result.Value) : WorkItemControllerSupport.Failure(this, result);
    }

    [HttpPost("tasks/{taskId:guid}/work-sessions")]
    public async Task<IActionResult> Create(Guid workspaceId, Guid projectId, Guid taskId,
        WorkSessionDraft draft, CancellationToken cancellationToken) =>
        Respond(await sessions.CreateAsync(Actor, workspaceId, projectId, taskId, draft, cancellationToken),
            StatusCodes.Status201Created);

    [HttpPut("work-sessions/{sessionId:guid}")]
    public async Task<IActionResult> Update(Guid workspaceId, Guid projectId, Guid sessionId,
        WorkSessionDraft draft, CancellationToken cancellationToken) =>
        WorkItemControllerSupport.TryParseIfMatch(this, out var version)
            ? Respond(await sessions.UpdateAsync(Actor, workspaceId, projectId, sessionId, version, draft, cancellationToken),
                StatusCodes.Status200OK)
            : MissingVersion();

    [HttpPost("work-sessions/{sessionId:guid}/copy")]
    public async Task<IActionResult> Copy(Guid workspaceId, Guid projectId, Guid sessionId,
        WorkSessionDraft draft, CancellationToken cancellationToken) =>
        WorkItemControllerSupport.TryParseIfMatch(this, out var version)
            ? Respond(await sessions.CopyAsync(Actor, workspaceId, projectId, sessionId, version, draft, cancellationToken),
                StatusCodes.Status201Created)
            : MissingVersion();

    [HttpDelete("work-sessions/{sessionId:guid}")]
    public async Task<IActionResult> Delete(Guid workspaceId, Guid projectId, Guid sessionId,
        CancellationToken cancellationToken)
    {
        if (!WorkItemControllerSupport.TryParseIfMatch(this, out var version)) return MissingVersion();
        var result = await sessions.DeleteAsync(Actor, workspaceId, projectId, sessionId, version, cancellationToken);
        return result.Status == WorkItemResultStatus.Success ? NoContent() : WorkItemControllerSupport.Failure(this, result);
    }

    private IActionResult MissingVersion() => WorkItemControllerSupport.Validation(this, new Dictionary<string, string[]>
    {
        ["ifMatch"] = ["If-Match must contain one quoted positive row version."]
    });

    private Guid Actor => WorkItemControllerSupport.UserId(this);

    private IActionResult Respond(WorkItemResult<WorkSessionSummary> result, int statusCode)
    {
        if (result.Status != WorkItemResultStatus.Success)
            return WorkItemControllerSupport.Failure(this, result);
        Response.Headers.ETag = $"\"{result.Value!.RowVersion}\"";
        return statusCode == StatusCodes.Status200OK ? Ok(result.Value) : StatusCode(statusCode, result.Value);
    }
}
