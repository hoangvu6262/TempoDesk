using Microsoft.EntityFrameworkCore;
using TempoDesk.Application.Workspaces;
using TempoDesk.Infrastructure.Identity;
using TempoDesk.Infrastructure.Workspaces.Persistence;

namespace TempoDesk.Infrastructure.Workspaces;

internal sealed class WorkspaceInvitationOnboarding(
    TempoDeskIdentityDbContext context, TimeProvider clock) : IWorkspaceInvitationOnboarding
{
    public async Task<WorkspaceInvitationOnboardingContext?> FindAsync(
        string? token, Guid? actor, CancellationToken ct = default)
    {
        if (!WorkspaceInvitationToken.TryHash(token, out var hash))
            return null;

        var now = clock.GetUtcNow();
        var invite = await context.WorkspaceInvitations.AsNoTracking()
            .Where(item => item.TokenHash == hash && item.AcceptedAt == null &&
                item.CancelledAt == null && item.ExpiresAt > now &&
                item.Workspace.Type == WorkspaceTypeValues.Team)
            .Select(item => new { item.Id, item.Email, item.NormalizedEmail, item.ExpiresAt,
                WorkspaceName = item.Workspace.Name })
            .SingleOrDefaultAsync(ct);
        if (invite is null)
            return null;

        var account = await context.Users.AsNoTracking()
            .Where(user => user.NormalizedEmail == invite.NormalizedEmail)
            .Select(user => new { user.Id, user.EmailConfirmed })
            .SingleOrDefaultAsync(ct);
        var step = (actor, account) switch
        {
            (Guid actorId, _) when actorId != account?.Id => "switchAccount",
            (_, null) => "register",
            (_, { EmailConfirmed: false }) => "verify",
            (null, _) => "signIn",
            _ => "accept"
        };
        return new(invite.Id, invite.WorkspaceName, invite.Email, step, invite.ExpiresAt);
    }
}
