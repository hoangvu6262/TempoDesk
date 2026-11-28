using System.Globalization;

namespace TempoDesk.Api.Controllers;

public sealed record AccessTokenResponseDto(
    string AccessToken,
    string TokenType,
    int ExpiresIn,
    string? AccountInitial = null)
{
    internal static AccessTokenResponseDto FromToken(
        string accessToken, int expiresIn, string? email) =>
        new(
            accessToken,
            "Bearer",
            expiresIn,
            string.IsNullOrWhiteSpace(email)
                ? null
                : StringInfo.GetNextTextElement(email.Trim()).ToUpperInvariant());
}
