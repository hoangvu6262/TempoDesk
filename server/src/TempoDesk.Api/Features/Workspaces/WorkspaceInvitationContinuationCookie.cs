using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;

namespace TempoDesk.Api.Controllers;

internal sealed class WorkspaceInvitationContinuationCookie(IDataProtectionProvider dataProtection, TimeProvider clock)
{
    private const string Name = "tempodesk.pending_invitation";
    private readonly IDataProtector protector = dataProtection.CreateProtector("TempoDesk.WorkspaceInvitation.v1");

    public Continuation? Read(HttpRequest request)
    {
        if (!request.Cookies.TryGetValue(Name, out var protectedValue))
            return null;

        try
        {
            var pending = JsonSerializer.Deserialize<Continuation>(protector.Unprotect(protectedValue));
            return pending is not null && pending.ExpiresAt > clock.GetUtcNow() ? pending : null;
        }
        catch (Exception error) when (error is CryptographicException or FormatException or JsonException)
        {
            return null;
        }
    }

    public void Write(HttpContext context, string token, Guid contextId, DateTimeOffset inviteExpiresAt)
    {
        var limit = clock.GetUtcNow().AddHours(24);
        var expiresAt = inviteExpiresAt < limit ? inviteExpiresAt : limit;
        var value = protector.Protect(JsonSerializer.Serialize(new Continuation(token, contextId, expiresAt)));
        context.Response.Cookies.Append(Name, value, Options(context, expiresAt));
    }

    public static void Clear(HttpContext context) =>
        context.Response.Cookies.Delete(Name, Options(context));

    private static CookieOptions Options(HttpContext context, DateTimeOffset? expiresAt = null) => new()
    {
        HttpOnly = true,
        Secure = context.Request.IsHttps,
        SameSite = SameSiteMode.Lax,
        Path = "/api/workspace-invitations",
        Expires = expiresAt
    };

    internal sealed record Continuation(string Token, Guid ContextId, DateTimeOffset ExpiresAt);
}
