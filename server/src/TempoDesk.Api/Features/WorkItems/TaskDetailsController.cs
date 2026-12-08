using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TempoDesk.Application.WorkItems;

namespace TempoDesk.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/workspaces/{workspaceId:guid}/tasks/{taskId:guid}")]
public sealed class TaskDetailsController(
    ITaskService tasks) : ControllerBase
{
    [HttpPut("assignees")]
    public async Task<IActionResult> ReplaceAssignees(
        Guid workspaceId,
        Guid taskId,
        ReplaceTaskAssigneesRequestDto request,
        CancellationToken cancellationToken)
    {
        var result = await tasks.ReplaceAssigneesAsync(
            WorkItemControllerSupport.UserId(this),
            workspaceId,
            taskId,
            request.UserIds ?? [],
            cancellationToken);
        return result.Status == WorkItemResultStatus.Success
            ? WorkItemControllerSupport.TaskSuccess(this, result.Value!)
            : WorkItemControllerSupport.Failure(this, result);
    }

    [HttpPut("labels")]
    public async Task<IActionResult> ReplaceLabels(
        Guid workspaceId,
        Guid taskId,
        ReplaceTaskLabelsRequestDto request,
        CancellationToken cancellationToken)
    {
        var result = await tasks.ReplaceLabelsAsync(
            WorkItemControllerSupport.UserId(this),
            workspaceId,
            taskId,
            request.Names ?? [],
            cancellationToken);
        return result.Status == WorkItemResultStatus.Success
            ? WorkItemControllerSupport.TaskSuccess(this, result.Value!)
            : WorkItemControllerSupport.Failure(this, result);
    }

    [HttpGet("comments")]
    public async Task<IActionResult> ListComments(
        Guid workspaceId,
        Guid taskId,
        CancellationToken cancellationToken)
    {
        var actorUserId = WorkItemControllerSupport.UserId(this);
        var result = await tasks.ListCommentsAsync(
            actorUserId,
            workspaceId,
            taskId,
            cancellationToken);
        return result.Status == WorkItemResultStatus.Success
            ? Ok(result.Value!.Select(comment =>
                WorkItemControllerSupport.ToDto(comment, actorUserId)))
            : WorkItemControllerSupport.Failure(this, result);
    }

    [HttpPost("comments")]
    public async Task<IActionResult> AddComment(
        Guid workspaceId,
        Guid taskId,
        AddTaskCommentRequestDto request,
        CancellationToken cancellationToken)
    {
        var actorUserId = WorkItemControllerSupport.UserId(this);
        var result = await tasks.AddCommentAsync(
            actorUserId,
            workspaceId,
            taskId,
            request.Body,
            request.ParentCommentId,
            cancellationToken);
        if (result.Status != WorkItemResultStatus.Success)
            return WorkItemControllerSupport.Failure(this, result);

        var response = WorkItemControllerSupport.ToDto(result.Value!, actorUserId);
        return CreatedAtAction(
            nameof(ListComments),
            new { workspaceId, taskId },
            response);
    }

    [HttpPut("comments/{commentId:guid}")]
    public async Task<IActionResult> EditComment(
        Guid workspaceId,
        Guid taskId,
        Guid commentId,
        EditTaskCommentRequestDto request,
        CancellationToken cancellationToken)
    {
        var actorUserId = WorkItemControllerSupport.UserId(this);
        var result = await tasks.EditCommentAsync(
            actorUserId, workspaceId, taskId, commentId,
            request.Body, request.PreviousBody, cancellationToken);
        return result.Status == WorkItemResultStatus.Success
            ? Ok(WorkItemControllerSupport.ToDto(result.Value!, actorUserId))
            : WorkItemControllerSupport.Failure(this, result);
    }

    [HttpPut("comments/{commentId:guid}/reactions/{emoji}")]
    public async Task<IActionResult> SetCommentReaction(
        Guid workspaceId,
        Guid taskId,
        Guid commentId,
        string emoji,
        SetTaskCommentReactionRequestDto request,
        CancellationToken cancellationToken)
    {
        var result = await tasks.SetCommentReactionAsync(
            WorkItemControllerSupport.UserId(this), workspaceId, taskId,
            commentId, emoji, request.Reacted, cancellationToken);
        return result.Status == WorkItemResultStatus.Success
            ? Ok(result.Value)
            : WorkItemControllerSupport.Failure(this, result);
    }

    [HttpGet("activity")]
    public async Task<IActionResult> ListActivity(
        Guid workspaceId,
        Guid taskId,
        CancellationToken cancellationToken)
    {
        var result = await tasks.ListActivityAsync(
            WorkItemControllerSupport.UserId(this),
            workspaceId,
            taskId,
            cancellationToken);
        return result.Status == WorkItemResultStatus.Success
            ? Ok(result.Value!.Select(WorkItemControllerSupport.ToDto))
            : WorkItemControllerSupport.Failure(this, result);
    }
}
