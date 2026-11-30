using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc;
using TempoDesk.Application.Workspaces;

namespace TempoDesk.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/workspace-invitations")]
public sealed class WorkspaceInvitationAcceptanceController(
    IWorkspaceMembershipService memberships,
    IWorkspaceInvitationOnboarding onboarding,
    IDataProtectionProvider dataProtection,
    TimeProvider clock) : ControllerBase
{
    private readonly WorkspaceInvitationContinuationCookie cookie = new(dataProtection, clock);

    [HttpPost("accept")]
    public async Task<IActionResult> Accept(
        AcceptWorkspaceInvitationRequestDto request,
        CancellationToken cancellationToken)
    {
        var continuation = cookie.Read(Request);
        if (request.Token is null && continuation is not null && request.ContextId != continuation.ContextId)
            return Conflict();

        var continuedToken = continuation?.Token;
        var token = request.Token ?? continuedToken;
        var result = await memberships.AcceptAsync(UserId(), token, cancellationToken);
        if (continuedToken is not null && token == continuedToken &&
            (result.Status == WorkspaceMembershipResultStatus.Success ||
                (result.Status == WorkspaceMembershipResultStatus.InvalidInvitation &&
                 await onboarding.FindAsync(continuedToken, null, cancellationToken) is null)))
        {
            WorkspaceInvitationContinuationCookie.Clear(HttpContext);
        }
        return result.Status == WorkspaceMembershipResultStatus.Success
            ? Ok(ToDto(result.Member!))
            : Failure(result);
    }

    private IActionResult Failure(WorkspaceMembershipResult result)
    {
        switch (result.Status)
        {
            case WorkspaceMembershipResultStatus.InvalidInvitation:
                ModelState.AddModelError(
                    "token",
                    "The invitation is invalid or no longer active.");
                return ValidationProblem(ModelState);
            case WorkspaceMembershipResultStatus.InvalidRequest:
                ModelState.AddModelError(
                    result.ValidationField!, result.ValidationError!);
                return ValidationProblem(ModelState);
            case WorkspaceMembershipResultStatus.NotFound:
                return NotFound();
            case WorkspaceMembershipResultStatus.Forbidden:
                return StatusCode(StatusCodes.Status403Forbidden);
            case WorkspaceMembershipResultStatus.Conflict:
                return Problem(
                    statusCode: StatusCodes.Status409Conflict,
                    title: "Conflict",
                    detail: "The membership operation conflicts with " +
                        "the current workspace state.");
            default:
                throw new InvalidOperationException(
                    $"Unsupported membership result: {result.Status}");
        }
    }

    private Guid UserId() => Guid.Parse(
        User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    private static WorkspaceMemberResponseDto ToDto(
        WorkspaceMemberSummary member) => new(
            member.Id,
            member.Email,
            member.Role,
            member.JoinedAt);
}
