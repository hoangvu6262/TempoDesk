# Account onboarding from a workspace invitation

People can open a workspace invitation, create their TempoDesk account when needed, verify their email, sign in, and accept the invitation in one guided flow. The existing registration, email verification, login, and workspace membership rules apply throughout.

## Recipient flow

- Opening a valid invitation link shows the workspace and the invited email. When the invited email has no account, show a form to set and confirm a password on the invitation page. The invited email is read-only. When an account already exists, show **Sign in**. For an existing unverified account, direct the recipient to email verification and offer the existing resend flow.
- After successful registration, show the email verification step and a sign-in action. The regular verification email still goes to the invited address. After verification in the same browser, including a new tab, its sign-in action resumes the pending invitation. After login, show **Accept invitation** again so the recipient explicitly chooses to join. On success, clear the pending invitation and enter the app.
- When another account is signed in, explain that the invitation belongs to a different email and offer to switch accounts. Preserve the invitation through sign-out and sign-in. The signed-in account must match the invite and have a verified email to accept.
- When the link is invalid, expired, cancelled, or used, show an unavailable state. Show a retry for transient errors. If the browser lacks pending context after verification, reopening the original invitation link restores the flow while the invitation remains active.

## API and validation

Add anonymous onboarding operations under the existing `/api/workspace-invitations` route. The first operation takes the invitation token in a POST body and establishes browser continuation only for a valid pending team invitation. A read operation returns the current pending context. Both return the workspace name, invited email, account step, and an opaque context ID. Return a generic unavailable result for invalid tokens and use `Cache-Control: no-store` on invitation context responses. Looking up an arbitrary email is outside this contract.

The invitation registration operation takes a password and derives the email from the active invitation on the server. Validate the invitation again when submitting. Invoke the existing account registration service and share the existing registration rate limit, password validation and neutral registration response. Concurrent registration or an account created since the page loaded follows the existing duplicate-account behavior and preserves the recipient's ability to sign in. A valid invitation alone does not verify an email or create a membership. Rate limit the anonymous invitation lookup by client IP.

The authenticated acceptance operation stays authoritative. Recheck that the invitation is active, the account email matches the invite, and the account is verified inside the existing acceptance flow. Accept atomically using the current workspace membership behavior. Continue supporting callers that send the token in their request body. The browser flow can instead accept via its continuation cookie. Expose an account-mismatch state only in the onboarding UI for valid invites. Preserve the current generic invalid-token behavior on the acceptance API.

## Browser continuation

Keep the pending invite in a short-lived, purpose-protected HttpOnly cookie scoped to the invitation API. Cap its lifetime at 24 hours or the invite expiry, whichever comes first. Use SameSite Lax and the app's existing convention for Secure cookies on HTTPS. Revalidate the invite on each use of the continuation. Keep the cookie during an account switch, and clear it when accepted or when its invite is no longer active. Opening a different valid invite replaces the pending one for that browser.

Browser registration and acceptance submit the context ID they are showing. Reject a stale ID with `409` so a tab cannot submit consent for a different invitation opened in another tab. The ID alone grants no access.

After the browser establishes continuation, replace the invitation URL with `/accept-invitation` to keep subsequent navigation free of the raw token. Link from the verification success page to the existing login route with the fixed internal return path `/accept-invitation` when active invitation context is present. A regular verification or login without an active continuation follows its current flow. Account changes or sign-in from another tab cannot grant workspace access without the acceptance checks.

## Verification

- Browser test from a valid invitation for a new address through account creation, verification in a second tab, sign-in, explicit acceptance, and workspace visibility. Confirm the invite did not grant membership before acceptance.
- Exercise an existing verified account, an existing unverified account, and a signed-in wrong account that switches to the invited one. Confirm existing ordinary registration and login still work.
- Verify invalid, expired, cancelled and used invitations cannot create accounts through this flow, altered email input cannot change the account target, and replay cannot create a second membership. Check verification enforcement, continuation expiry, and absence of raw invitation tokens from follow-up URLs.
