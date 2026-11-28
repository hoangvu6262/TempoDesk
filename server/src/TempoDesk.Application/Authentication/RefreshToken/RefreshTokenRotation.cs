namespace TempoDesk.Application.Authentication;

public sealed record RefreshTokenRotation(
    RefreshTokenRotation.Status Outcome,
    Guid? UserId,
    string? Email = null)
{
    public enum Status
    {
        Succeeded,
        Missing,
        Invalid,
        Reused
    }
}
