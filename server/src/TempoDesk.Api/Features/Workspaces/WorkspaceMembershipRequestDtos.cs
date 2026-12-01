using System.ComponentModel.DataAnnotations;

namespace TempoDesk.Api.Controllers;

public sealed record InviteWorkspaceMemberRequestDto(
    string? Email,
    string? Role);

public sealed record AcceptWorkspaceInvitationRequestDto(string? Token, Guid? ContextId = null);

public sealed record StartWorkspaceInvitationOnboardingRequestDto(string? Token);

public sealed record RegisterFromWorkspaceInvitationRequestDto(
    [Required, MinLength(12), MaxLength(1024)] string Password, Guid ContextId);

public sealed record ChangeWorkspaceMemberRoleRequestDto(string? Role);

public sealed record TransferWorkspaceOwnershipRequestDto(Guid MemberId);
