namespace TempoDesk.Application.Authentication;

public enum AuthenticationRateLimitPolicy
{
    Register,
    Login,
    ForgotPassword,
    Refresh,
    InvitationLookup
}
