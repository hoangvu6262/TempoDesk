using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using TempoDesk.Api.Controllers;
using TempoDesk.Application.Workspaces;
using TempoDesk.Infrastructure.Configuration;
using TempoDesk.Infrastructure.Identity;
using TempoDesk.Infrastructure.Workspaces;
using TempoDesk.Infrastructure.Workspaces.Persistence;
using TempoDesk.Tests.Database;
using TempoDesk.Tests.WorkItems;

namespace TempoDesk.Tests.Workspaces;

public sealed class WorkspaceInvitationOnboardingApiTests
{
    [Fact]
    public async Task ProtectedContextBindsRegistrationAndSurvivesAccountSwitch()
    {
        await using var database = new PostgreSqlFixture();
        await database.InitializeAsync();
        var clock = new MutableClock(DateTimeOffset.UtcNow);
        var scenario = await WorkItemScenario.CreateAsync(database, clock.Now);
        var workspace = scenario.TeamWorkspaceId;
        var token = WorkspaceInvitationToken.Create();
        Assert.True(WorkspaceInvitationToken.TryHash(token, out var hash));
        const string invited = "onboarding@example.com";
        const string injected = "injected@example.com";
        const string password = "TestPassword-942!";
        await using var db = database.CreateContext();
        db.WorkspaceInvitations.Add(new WorkspaceInvitation
        {
            Id = Guid.NewGuid(), WorkspaceId = workspace, InvitedByUserId = scenario.OwnerUserId,
            Email = invited, NormalizedEmail = invited.ToUpperInvariant(), TokenHash = hash,
            Role = WorkspaceRoles.Member, CreatedAt = clock.Now, ExpiresAt = clock.Now.AddDays(7)
        });
        await db.SaveChangesAsync();

        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseUrls("http://127.0.0.1:0");
        builder.Services.AddSingleton<TimeProvider>(clock);
        builder.Services.AddSingleton(Options.Create(database.RuntimeOptions));
        builder.Services.AddSingleton(Options.Create(new SecurityOptions
        {
            Register = new() { PermitLimit = 1, WindowSeconds = 900 },
            InvitationLookup = new() { PermitLimit = 8, WindowSeconds = 60 }
        }));
        builder.Services.AddTempoDeskIdentity();
        builder.Services.AddControllers().AddApplicationPart(typeof(WorkspaceInvitationOnboardingController).Assembly);
        await using var app = builder.Build();
        app.UseAuthentication();
        app.Use(async (context, next) =>
        {
            if (Guid.TryParse(context.Request.Headers["X-Test-Actor"], out var actor))
                context.User = new ClaimsPrincipal(new ClaimsIdentity(
                    [new Claim(ClaimTypes.NameIdentifier, actor.ToString())], "test"));
            await next(context);
        });
        app.UseAuthorization();
        app.MapControllers();
        await app.StartAsync();
        using var client = new HttpClient(new HttpClientHandler { UseCookies = false })
            { BaseAddress = new Uri(app.Urls.Single()) };
        const string api = "/api/workspace-invitations";
        using var invalid = await client.PostAsJsonAsync($"{api}/onboarding", new { token = "invalid" });
        Assert.Equal(HttpStatusCode.NotFound, invalid.StatusCode);
        using var started = await client.PostAsJsonAsync($"{api}/onboarding", new { token });
        Assert.Equal(HttpStatusCode.OK, started.StatusCode);
        Assert.True(started.Headers.CacheControl!.NoStore);
        var setCookie = Assert.Single(started.Headers.GetValues("Set-Cookie"));
        Assert.Contains("httponly", setCookie, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("samesite=lax", setCookie, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("path=/api/workspace-invitations", setCookie, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(token, setCookie, StringComparison.Ordinal);
        var body = await started.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        var contextId = body.GetProperty("contextId").GetGuid();
        var cookie = setCookie.Split(';')[0];
        using var tampered = await SendAsync(HttpMethod.Get, "/onboarding", cookie + "abc");
        Assert.Equal(HttpStatusCode.NotFound, tampered.StatusCode);
        using var invalidRegistration = await SendAsync(HttpMethod.Post, "/onboarding/register", cookie + "abc",
            new { password });
        Assert.Equal(HttpStatusCode.NotFound, invalidRegistration.StatusCode);
        var now = clock.Now;
        clock.Now = now.AddHours(25);
        using var expired = await SendAsync(HttpMethod.Get, "/onboarding", cookie);
        Assert.Equal(HttpStatusCode.NotFound, expired.StatusCode);
        clock.Now = now;

        using var mismatch = await SendAsync(HttpMethod.Get, "/onboarding", cookie, actor: scenario.OwnerUserId);
        Assert.Contains("switchAccount", await mismatch.Content.ReadAsStringAsync());
        using var staleRegistration = await SendAsync(HttpMethod.Post, "/onboarding/register", cookie,
            new { password, contextId = Guid.NewGuid() });
        Assert.Equal(HttpStatusCode.Conflict, staleRegistration.StatusCode);
        Assert.False(await db.Users.AnyAsync(user => user.Email == invited));
        using var registered = await SendAsync(HttpMethod.Post, "/onboarding/register", cookie,
            new { password, contextId, email = injected });
        Assert.Equal(HttpStatusCode.Accepted, registered.StatusCode);
        var recipient = await db.Users.SingleAsync(user => user.Email == invited);
        Assert.False(recipient.EmailConfirmed);
        Assert.False(await db.Users.AnyAsync(user => user.Email == injected));
        Assert.False(await db.WorkspaceMembers.AnyAsync(item => item.UserId == recipient.Id && item.WorkspaceId == workspace));
        using var limited = await client.PostAsJsonAsync("/api/auth/register", new { email = injected, password });
        Assert.Equal(HttpStatusCode.TooManyRequests, limited.StatusCode);
        using var unverified = await SendAsync(HttpMethod.Post, "/accept", cookie, new { contextId }, recipient.Id);
        Assert.Equal(HttpStatusCode.BadRequest, unverified.StatusCode);
        recipient.EmailConfirmed = true;
        await db.SaveChangesAsync();
        using var staleAccept = await SendAsync(HttpMethod.Post, "/accept", cookie,
            new { contextId = Guid.NewGuid() }, recipient.Id);
        Assert.Equal(HttpStatusCode.Conflict, staleAccept.StatusCode);
        Assert.False(await db.WorkspaceMembers.AnyAsync(item => item.UserId == recipient.Id && item.WorkspaceId == workspace));
        using var accepted = await SendAsync(HttpMethod.Post, "/accept", cookie, new { contextId }, recipient.Id);
        Assert.Equal(HttpStatusCode.OK, accepted.StatusCode);
        Assert.Contains("expires=", Assert.Single(accepted.Headers.GetValues("Set-Cookie")), StringComparison.OrdinalIgnoreCase);
        using var replay = await SendAsync(HttpMethod.Post, "/accept", cookie, new { contextId }, recipient.Id);
        Assert.Equal(HttpStatusCode.BadRequest, replay.StatusCode);
        Assert.Equal(1, await db.WorkspaceMembers.CountAsync(item => item.UserId == recipient.Id && item.WorkspaceId == workspace));
        using var used = await client.PostAsJsonAsync($"{api}/onboarding", new { token });
        Assert.Equal(HttpStatusCode.NotFound, used.StatusCode);
        for (var index = 0; index < 4; index++)
        {
            using var lookup = await client.PostAsJsonAsync($"{api}/onboarding", new { token = "invalid" });
            Assert.Equal(HttpStatusCode.NotFound, lookup.StatusCode);
        }
        using var lookupLimited = await client.PostAsJsonAsync($"{api}/onboarding", new { token });
        Assert.Equal(HttpStatusCode.TooManyRequests, lookupLimited.StatusCode);

        async Task<HttpResponseMessage> SendAsync(HttpMethod method, string path, string pending, object? body = null, Guid? actor = null)
        {
            using var request = new HttpRequestMessage(method, api + path);
            request.Headers.Add("Cookie", pending);
            if (actor is not null)
                request.Headers.Add("X-Test-Actor", actor.Value.ToString());
            if (body is not null)
                request.Content = JsonContent.Create(body);
            return await client.SendAsync(request);
        }
    }

    private sealed class MutableClock(DateTimeOffset now) : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = now;
        public override DateTimeOffset GetUtcNow() => Now;
    }
}
