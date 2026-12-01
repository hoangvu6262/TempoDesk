using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc;
using TempoDesk.Application.Authentication;
using TempoDesk.Application.Workspaces;

namespace TempoDesk.Api.Controllers;

[ApiController]
[AllowAnonymous]
[Route("api/workspace-invitations/onboarding")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class WorkspaceInvitationOnboardingController(
    IWorkspaceInvitationOnboarding onboarding,
    IAccountRegistrationService registration,
    IAuthenticationRateLimiter limiter,
    IAuthenticationAuditService audit,
    IDataProtectionProvider dataProtection,
    TimeProvider clock) : ControllerBase
{
    private readonly WorkspaceInvitationContinuationCookie cookie = new(dataProtection, clock);

    [HttpPost]
    public async Task<IActionResult> Start(StartWorkspaceInvitationOnboardingRequestDto request, CancellationToken ct)
    {
        if (await LimitAsync(AuthenticationRateLimitPolicy.InvitationLookup, ct) is { } limited)
            return limited;

        var pending = await onboarding.FindAsync(request.Token, Actor(), ct);
        if (pending is null)
            return NotFound();

        cookie.Write(HttpContext, request.Token!, pending.ContextId, pending.ExpiresAt);
        return ContextResponse(pending);
    }

    [HttpGet]
    public async Task<IActionResult> Resume(CancellationToken ct)
    {
        var continuation = cookie.Read(Request);
        if (continuation is null)
            return NotFound();
        if (await LimitAsync(AuthenticationRateLimitPolicy.InvitationLookup, ct) is { } limited)
            return limited;

        var pending = await onboarding.FindAsync(continuation.Token, Actor(), ct);
        if (pending is null)
        {
            WorkspaceInvitationContinuationCookie.Clear(HttpContext);
            return NotFound();
        }
        return ContextResponse(pending);
    }

    [HttpPost("register")]
    public async Task<IActionResult> Register(RegisterFromWorkspaceInvitationRequestDto request, CancellationToken ct)
    {
        var continuation = cookie.Read(Request);
        if (continuation is null)
            return NotFound();
        if (request.ContextId != continuation.ContextId)
            return Conflict();
        if (await LimitAsync(AuthenticationRateLimitPolicy.Register, ct) is { } limited)
            return limited;

        var pending = await onboarding.FindAsync(continuation.Token, Actor(), ct);
        if (pending is null)
        {
            WorkspaceInvitationContinuationCookie.Clear(HttpContext);
            return NotFound();
        }
        if (pending.Step == "switchAccount")
            return StatusCode(StatusCodes.Status403Forbidden);

        var result = await registration.RegisterAsync(pending.Email, request.Password, ct);
        if (!result.Succeeded)
        {
            foreach (var (field, errors) in result.Errors)
            {
                foreach (var error in errors)
                    ModelState.AddModelError(field, error);
            }
            return ValidationProblem(ModelState);
        }
        return Accepted(new { message = "If the address can be verified, an email will be sent." });
    }

    private OkObjectResult ContextResponse(WorkspaceInvitationOnboardingContext pending) =>
        Ok(new { pending.ContextId, pending.WorkspaceName, pending.Email, pending.Step });

    private Task<IActionResult?> LimitAsync(AuthenticationRateLimitPolicy policy, CancellationToken ct) =>
        this.EnforceRateLimitAsync(limiter, audit, policy, null, ct);

    private Guid? Actor() =>
        User.Identity?.IsAuthenticated == true &&
        Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;
}
