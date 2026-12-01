# Invitation Account Onboarding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement and verify each task. Steps use checkbox syntax for tracking.

**Goal** — Let a recipient create an account from a workspace invitation and rejoin the same flow after email verification and sign-in.

**Architecture** — An invitation-scoped service reads the existing invitations and accounts. The API uses a protected continuation cookie, the existing registration service and authenticated membership acceptance. The browser keeps verification and sign-in on their current routes and resumes on a token-free invitation page.

**Tech Stack** — .NET 10, ASP.NET Core Data Protection, EF Core, PostgreSQL, React, React Router and Playwright.

## Global Constraints

- Follow the [approved design](../specs/2026-11-30-invitation-account-onboarding-design.md). Only the email in a valid pending team invitation can register through this flow.
- Keep normal registration, verification and sign-in compatible. Keep existing acceptance requests that supply a token in the body. Preserve explicit acceptance and the generic invalid-invite response.
- Add no schema changes or dependencies. Use the existing auth/provisioning services and rate limiter. Use isolated test data and the `tempodesk-e2e` Compose project.

---

## Task 1 — Invitation eligibility, account state and verified acceptance

**Files** — Create `server/src/TempoDesk.Application/Workspaces/IWorkspaceInvitationOnboarding.cs`, `server/src/TempoDesk.Infrastructure/Workspaces/WorkspaceInvitationOnboarding.cs`. Modify `server/src/TempoDesk.Infrastructure/Identity/IdentityConfiguration.cs`, `server/src/TempoDesk.Infrastructure/Workspaces/WorkspaceMembershipService.cs`, and `server/tests/TempoDesk.Tests/Workspaces/WorkspaceInvitationTests.cs`.

**Interface**

```csharp
public sealed record WorkspaceInvitationOnboardingContext(
    Guid ContextId, string WorkspaceName, string Email, string Step, DateTimeOffset ExpiresAt);

public interface IWorkspaceInvitationOnboarding
{
    Task<WorkspaceInvitationOnboardingContext?> FindAsync(
        string? token, Guid? actor, CancellationToken ct = default);
}
```

- [x] Add PostgreSQL tests with seeded invitations and account states. Assert anonymous recipients see `register`, `verify`, or `signIn`; an unrelated authenticated actor sees `switchAccount`; a matching verified actor sees `accept`. Assert null for malformed, unknown, expired, cancelled, accepted and non-team invitations. Add a regression in `WorkspaceInvitationTests` that attempts acceptance for a matching unverified recipient and confirms no membership and no accepted timestamp.

  ```csharp
  Assert.Equal("register", (await onboarding.FindAsync(token, null))!.Step);
  Assert.Equal("switchAccount", (await onboarding.FindAsync(token, strangerId))!.Step);
  Assert.Equal(WorkspaceMembershipResultStatus.InvalidInvitation,
      (await memberships.AcceptAsync(unverifiedInviteeId, token)).Status);
  ```

- [x] Run `dotnet test server/tests/TempoDesk.Tests/TempoDesk.Tests.csproj --filter 'FullyQualifiedName~WorkspaceInvitationTests'`. Expect missing onboarding types or a failing acceptance assertion.
- [x] Implement a scoped onboarding service. Hash the presented token with `WorkspaceInvitationToken.TryHash`, then project the invitation and workspace only when all eligibility predicates hold. Look up the invited account by normalized email and decide the step using account ID and confirmation state. No account lookup is performed if the token is invalid. Keep `ExpiresAt` internal to the API for cookie expiry.

  ```csharp
  var now = clock.GetUtcNow();
  var invite = await context.WorkspaceInvitations.AsNoTracking()
      .Where(item => item.TokenHash == hash && item.AcceptedAt == null &&
          item.CancelledAt == null && item.ExpiresAt > now &&
          item.Workspace.Type == WorkspaceTypeValues.Team)
      .Select(item => new { item.Email, item.NormalizedEmail, item.ExpiresAt,
          WorkspaceName = item.Workspace.Name })
      .SingleOrDefaultAsync(ct);
  ```

  Determine precedence as follows. If an actor is present and differs from the account ID, choose `switchAccount`. Else an absent account chooses `register`, an unconfirmed account chooses `verify`, a confirmed anonymous account chooses `signIn`, and a confirmed matching actor chooses `accept`. Treat `actor == null` as anonymous even when the account lookup is null. In `WorkspaceMembershipService.AcceptAsync`, also select `EmailConfirmed` and include it in the existing generic invalid-token rejection. Register the new service with scoped lifetime.
- [x] Rerun the focused backend tests. Expect all passing. Commit the service, acceptance validation and tests together.

## Task 2 — Browser continuation and invitation registration API

**Files** — Create `server/src/TempoDesk.Api/Features/Workspaces/WorkspaceInvitationOnboardingController.cs`, `server/src/TempoDesk.Api/Features/Workspaces/WorkspaceInvitationContinuationCookie.cs`, and `server/tests/TempoDesk.Tests/Workspaces/WorkspaceInvitationOnboardingApiTests.cs`. Modify `server/src/TempoDesk.Api/Features/Workspaces/WorkspaceInvitationAcceptanceController.cs`, `server/src/TempoDesk.Api/Features/Workspaces/WorkspaceMembershipRequestDtos.cs`, `server/src/TempoDesk.Application/Authentication/RateLimit/AuthenticationRateLimitPolicy.cs`, `server/src/TempoDesk.Infrastructure/Identity/RateLimit/AuthenticationRateLimiter.cs`, and `server/src/TempoDesk.Infrastructure/Configuration/FoundationOptions.cs`.

**Interface** — `POST /api/workspace-invitations/onboarding` with `{ token }` and `GET /api/workspace-invitations/onboarding` return `{ contextId, workspaceName, email, step }` or generic 404. `POST /api/workspace-invitations/onboarding/register` accepts `{ password, contextId }` and returns the existing registration acknowledgement, field errors, or generic 404 for unavailable context. `POST /api/workspace-invitations/accept` with `{ contextId }` uses the continuation. An explicit body token takes precedence and preserves the old contract. Cookie-based mutations reject a mismatched context ID with 409.

- [x] Add API tests with real test-host Data Protection and controlled time. Assert an explicit valid start returns an HttpOnly cookie scoped to `/api/workspace-invitations`; HTTPS adds Secure and SameSite Lax is set. Resume valid cookies, reject tampering and expired cookies, deny registration for unavailable invites, and verify a JSON email field cannot replace the invite email. After verified acceptance, assert the cookie is removed and no membership is duplicated. Test that the registration request shares the ordinary registration rate limit and anonymous lookups have their own IP quota.

  ```csharp
  Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
  Assert.False(await context.Users.AnyAsync(user => user.Email == injectedEmail));
  Assert.True(await context.Users.AnyAsync(user => user.Email == invite.Email));
  Assert.False(await context.WorkspaceMembers.AnyAsync(member =>
      member.WorkspaceId == workspace && member.User.Email == invite.Email));
  ```

- [x] Run `dotnet test server/tests/TempoDesk.Tests/TempoDesk.Tests.csproj --filter FullyQualifiedName~WorkspaceInvitationOnboardingApiTests`. Expect the onboarding routes or cookie helper to be absent.
- [x] Implement the cookie using the existing injected `IDataProtectionProvider`, a distinct versioned purpose, and `TimeProvider`. Protect a serialized envelope with the invitation token, the context ID and absolute UTC expiry. On read, reject missing, malformed, tampered or expired envelopes. Use an expiry of `min(invitation.ExpiresAt, now.AddHours(24))`. Set matching options on append and deletion.

  ```csharp
  new CookieOptions
  {
      HttpOnly = true, Secure = request.IsHttps, SameSite = SameSiteMode.Lax,
      Path = "/api/workspace-invitations", Expires = expiresAt
  };
  ```

- [x] Add the anonymous controller actions. On start, rate limit before token lookup and replace the cookie only after validation. On resume, return 404 directly without a cookie, rate limit an actual lookup, recheck eligibility and clear inactive context. Send `Cache-Control: no-store` for context responses including errors, and project only the four public fields. Add `InvitationLookup` to the existing limiter with an independent 30-per-60-second IP window and reuse the existing 429 response and audit path.
- [x] For registration, use the existing `Register` IP policy, recheck cookie/invite, and call `registration.RegisterAsync(onboarding.Email, request.Password, ct)`. Apply the ordinary registration password DTO constraints and identity error mapping. Never bind an email from this request. Return the existing neutral 202 message, including for a concurrent account creation. For acceptance, use the authenticated actor and prefer the explicit body token. Clear only the continuation that was accepted, or clear an unavailable continuation after revalidation; retain active context on an account mismatch so the user can switch accounts.
- [x] Rerun the focused filter, then `dotnet test server/tests/TempoDesk.Tests/TempoDesk.Tests.csproj --filter 'FullyQualifiedName~WorkspaceInvitation|FullyQualifiedName~Registration|FullyQualifiedName~RateLimit'`. Expect all to pass. Inspect HTTP responses and test output for absence of the raw token. Commit API changes and tests.

## Task 3 — Invitation page, verification handoff and browser coverage

**Files** — Modify `client/web/src/api/workspace-api.ts`, `client/web/src/features/workspaces/pages/AcceptInvitationPage.tsx`, `client/web/src/features/auth/pages/VerifyEmailPage.tsx`, `client/web/src/routes/AppRoutes.tsx` and `client/web/e2e/work-item-flow.spec.ts`. Reuse the form helpers in `client/web/src/features/auth/forms/form-errors.ts` and fixed internal return-path validation in `client/web/src/routes/auth-return-path.ts`.

**Interface**

```ts
type InvitationOnboarding = {
  contextId: string
  workspaceName: string
  email: string
  step: 'register' | 'verify' | 'signIn' | 'switchAccount' | 'accept'
}
// Add to WorkspaceApi:
startInvitation(token: string): Promise<InvitationOnboarding>
resumeInvitation(): Promise<InvitationOnboarding>
registerFromInvitation(password: string, contextId: string): Promise<{ message: string }>
acceptInvitation(token?: string, contextId?: string): Promise<WorkspaceMember>
```

- [x] Add a Playwright scenario using the existing invitation and Mailpit test helpers. Invite an unregistered address; open the link in a fresh recipient browser context and register with a password confirmation. Verify the email in a second tab in the same browser context, click Sign in and assert the token-free invitation page and explicit accept button. Confirm membership is absent before clicking Accept and visible afterward. Exercise an existing verified account, a wrong signed-in account that successfully switches, and an existing unverified recipient with the resend action. Capture the clean URL after onboarding and assert password confirmation prevents an invalid submission.

  ```ts
  const verifyTab = await recipientContext.newPage()
  await verifyTab.goto(verificationUrl)
  await verifyTab.getByRole('link', { name: 'Sign in' }).click()
  await expect(verifyTab).toHaveURL(/\/login\?returnTo=%2Faccept-invitation$/)
  // Sign in with the invited credentials through the existing form.
  await expect(verifyTab).toHaveURL(/\/accept-invitation$/)
  await verifyTab.getByRole('button', { name: 'Accept invitation' }).click()
  ```

- [x] Run the focused Playwright scenario against the isolated stack. Expect the protected invitation page to redirect to login before showing onboarding.
- [x] Make the invitation page route public. Wait for auth initialization and start from the URL token or resume from the cookie. Only after a successful start, replace the URL with the fixed invite path. Cancel or ignore obsolete requests when the route or auth state changes. Render explicit loading, unavailable, retry and step states. Implement the signup form using `PasswordInput`, `validatePassword`, and `validateConfirmation`, with the invite email read-only. Use `useAuth().api.resendVerification(email)` for the resend option. For account switch, use the existing server logout and local auth clearing, then reload the invitation step so a new user can register or an existing user can sign in. Accept through the cookie and navigate to `/app` only after success.
- [x] After successful email verification, probe for active continuation through `resumeInvitation`. Render the sign-in link once that probe resolves. An unavailable continuation or a failed probe falls back to the ordinary login route. Keep the existing success and error states for normal verification.

  ```ts
  const signInPath = invitationActive
    ? '/login?returnTo=%2Faccept-invitation'
    : '/login'
  ```

- [x] Rebuild the isolated stack, run the focused case then all Playwright tests, and run backend regression, frontend lint, build and formatting. If repeated browser runs exhaust the in-memory test quota, restart only the isolated test API before a fresh run. Commit the frontend and browser tests after verification.

  ```sh
  docker compose --env-file client/web/e2e/compose.env -p tempodesk-e2e up --build -d --wait web
  npm --prefix client/web run test:e2e
  dotnet test server/tests/TempoDesk.Tests/TempoDesk.Tests.csproj
  npm --prefix client/web run lint
  npm --prefix client/web run build
  npm --prefix client/web run format:check -- --end-of-line auto
  git diff --check
  ```
