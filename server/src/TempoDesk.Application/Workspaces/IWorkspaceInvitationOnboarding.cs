namespace TempoDesk.Application.Workspaces;

public sealed record WorkspaceInvitationOnboardingContext(
    Guid ContextId, string WorkspaceName, string Email, string Step, DateTimeOffset ExpiresAt);

public interface IWorkspaceInvitationOnboarding
{
    Task<WorkspaceInvitationOnboardingContext?> FindAsync(
        string? token, Guid? actor, CancellationToken ct = default);
}
