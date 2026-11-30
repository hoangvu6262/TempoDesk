using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using TempoDesk.Api.Controllers;
using TempoDesk.Application.WorkItems;
using TempoDesk.Infrastructure.Identity;
using TempoDesk.Infrastructure.WorkItems;
using TempoDesk.Infrastructure.Workspaces;
using TempoDesk.Tests.Database;

namespace TempoDesk.Tests.WorkItems;

public sealed class ProjectTemplateApiTests
{
    [Fact]
    public async Task CatalogUsesAuthenticatedActorAndMapsManagementResults()
    {
        await using var database = new PostgreSqlFixture();
        await database.InitializeAsync();
        var scenario = await WorkItemScenario.CreateAsync(database, DateTimeOffset.UtcNow);
        await using var context = database.CreateContext();
        var auth = new WorkspaceAuthorizationService(context);
        var owner = scenario.OwnerUserId;
        var workspace = scenario.TeamWorkspaceId;
        var project = (await new ProjectService(context, auth, TimeProvider.System)
            .CreateAsync(owner, workspace, "Project", null)).Value!;
        var controller = Authenticate(new ProjectTemplatesController(
            new ProjectTemplateReader(context, auth), new ProjectTemplateWriter(context, auth, TimeProvider.System)), owner);
        var ct = CancellationToken.None;
        var route = typeof(ProjectTemplatesController);
        Assert.NotNull(Attribute.GetCustomAttribute(route, typeof(AuthorizeAttribute)));
        Assert.Equal("api/workspaces/{workspaceId:guid}/project-templates",
            ((RouteAttribute)Attribute.GetCustomAttribute(route, typeof(RouteAttribute))!).Template);

        var created = Assert.IsType<CreatedAtActionResult>(
            await controller.Save(workspace, new(project.Id, "Snapshot", "Clear me"), ct));
        var preview = Assert.IsType<ProjectTemplatePreview>(created.Value);
        Assert.Equal(owner, preview.Summary.CreatedByUserId);
        Assert.Equal(preview.Summary.Id, created.RouteValues!["templateId"]);
        Assert.Equal(nameof(ProjectTemplatesController.Read), created.ActionName);
        Assert.IsType<OkObjectResult>(await controller.List(workspace, ct));
        Assert.IsType<OkObjectResult>(await controller.Read(workspace, preview.Summary.Id, ct));

        var request = JsonSerializer.Deserialize<UpdateProjectTemplateRequestDto>(
            """{"rowVersion":1,"description":null}""", JsonSerializerOptions.Web)!;
        var result = Assert.IsType<OkObjectResult>(await controller.Update(workspace, preview.Summary.Id, request, ct));
        var updated = Assert.IsType<ProjectTemplateSummary>(result.Value);
        Assert.Equal("Snapshot", updated.Name);
        Assert.Null(updated.Description);
        Assert.Equal(2, updated.RowVersion);
        Assert.Equal(409, Assert.IsType<ObjectResult>(await controller.Delete(workspace, updated.Id, new(1), ct)).StatusCode);
        Assert.IsType<NoContentResult>(await controller.Delete(workspace, updated.Id, new(2), ct));
        Assert.IsType<NotFoundResult>(await controller.Read(workspace, updated.Id, ct));
        var invalid = Assert.IsAssignableFrom<ObjectResult>(await controller.Update(workspace, updated.Id, new(1), ct));
        var problem = Assert.IsType<ValidationProblemDetails>(invalid.Value);
        Assert.Contains("metadata", problem.Errors.Keys);

        Authenticate(controller, scenario.ViewerUserId);
        Assert.IsType<OkObjectResult>(await controller.List(workspace, ct));
        Assert.Equal(403, Assert.IsType<StatusCodeResult>(
            await controller.Save(workspace, new(project.Id, "Denied", null), ct)).StatusCode);
    }

    [Fact]
    public async Task HttpRoutesBindPatchDeleteAndReplayAndGenerateFollowableLocations()
    {
        await using var database = new PostgreSqlFixture();
        await database.InitializeAsync();
        var scenario = await WorkItemScenario.CreateAsync(database, DateTimeOffset.UtcNow);
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseUrls("http://127.0.0.1:0");
        builder.Services.AddSingleton(Options.Create(database.RuntimeOptions));
        builder.Services.AddTempoDeskIdentity();
        builder.Services.AddControllers().AddApplicationPart(typeof(ProjectTemplatesController).Assembly);
        await using var app = builder.Build();
        app.UseAuthentication();
        app.Use(async (context, next) =>
        {
            if (Guid.TryParse(context.Request.Headers["X-Test-Actor"], out var actor))
                context.User = Principal(actor);
            await next(context);
        });
        app.UseAuthorization();
        app.MapControllers();
        await app.StartAsync();
        using var client = new HttpClient { BaseAddress = new Uri(app.Urls.Single()) };
        var path = $"/api/workspaces/{scenario.TeamWorkspaceId}";
        using var unauthorized = await client.GetAsync($"{path}/project-templates");
        Assert.Equal(HttpStatusCode.Unauthorized, unauthorized.StatusCode);
        client.DefaultRequestHeaders.Add("X-Test-Actor", scenario.OwnerUserId.ToString());

        var request = new CreateProjectFromTemplateRequestDto(
            Guid.Parse("46a00000-0000-4000-8000-000000000001"), Guid.NewGuid(), "HTTP clone");
        using var created = await client.PostAsJsonAsync($"{path}/projects/from-template", request);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var project = (await created.Content.ReadFromJsonAsync<ProjectResponseDto>())!;
        Assert.False(project.BacklogSprintEnabled);
        using var followed = await client.GetAsync(created.Headers.Location);
        Assert.Equal(HttpStatusCode.OK, followed.StatusCode);
        using var replay = await client.PostAsJsonAsync($"{path}/projects/from-template", request);
        Assert.Equal(HttpStatusCode.Created, replay.StatusCode);
        Assert.Equal(created.Headers.Location, replay.Headers.Location);
        Assert.Equal(project, await replay.Content.ReadFromJsonAsync<ProjectResponseDto>());

        using var saved = await client.PostAsJsonAsync($"{path}/project-templates/from-project",
            new SaveProjectTemplateRequestDto(project.Id, "Snapshot", "Clear this"));
        Assert.Equal(HttpStatusCode.Created, saved.StatusCode);
        var templateLocation = saved.Headers.Location!;
        using var preview = await client.GetAsync(templateLocation);
        Assert.Equal(HttpStatusCode.OK, preview.StatusCode);
        using var emptyPatch = await client.PatchAsJsonAsync(templateLocation, new { rowVersion = 1 });
        Assert.Equal(HttpStatusCode.BadRequest, emptyPatch.StatusCode);
        using var patched = await client.PatchAsJsonAsync(templateLocation, new { rowVersion = 1, description = (string?)null });
        Assert.Equal(HttpStatusCode.OK, patched.StatusCode);
        var metadata = (await patched.Content.ReadFromJsonAsync<ProjectTemplateSummary>())!;
        Assert.Equal("Snapshot", metadata.Name);
        Assert.Null(metadata.Description);
        Assert.Equal(2, metadata.RowVersion);
        using var delete = new HttpRequestMessage(HttpMethod.Delete, templateLocation)
        {
            Content = JsonContent.Create(new DeleteProjectTemplateRequestDto(metadata.RowVersion))
        };
        using var deleted = await client.SendAsync(delete);
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        using var missing = await client.GetAsync(templateLocation);
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
    }

    [Fact]
    public async Task CreateFromTemplateReturnsProjectLocationAndReplaysResult()
    {
        await using var database = new PostgreSqlFixture();
        await database.InitializeAsync();
        var scenario = await WorkItemScenario.CreateAsync(database, DateTimeOffset.UtcNow);
        await using var context = database.CreateContext();
        var auth = new WorkspaceAuthorizationService(context);
        var controller = Authenticate(new ProjectTemplateProjectsController(new ProjectTemplateCloner(
            context, auth, new ProjectTemplateReader(context, auth), TimeProvider.System)), scenario.OwnerUserId);
        var workspace = scenario.TeamWorkspaceId;
        var ct = CancellationToken.None;
        var route = typeof(ProjectTemplateProjectsController);
        Assert.NotNull(Attribute.GetCustomAttribute(route, typeof(AuthorizeAttribute)));
        Assert.Equal("api/workspaces/{workspaceId:guid}/projects/from-template",
            ((RouteAttribute)Attribute.GetCustomAttribute(route, typeof(RouteAttribute))!).Template);
        var request = new CreateProjectFromTemplateRequestDto(
            Guid.Parse("46a00000-0000-4000-8000-000000000002"), Guid.NewGuid(), "Sprint clone");
        var invalid = Assert.IsAssignableFrom<ObjectResult>(
            await controller.Create(workspace, request with { RequestId = Guid.Empty }, ct));
        Assert.Contains("requestId", Assert.IsType<ValidationProblemDetails>(invalid.Value).Errors.Keys);

        var created = Assert.IsType<CreatedAtActionResult>(await controller.Create(workspace, request, ct));
        var project = Assert.IsType<ProjectResponseDto>(created.Value);
        Assert.True(project.BacklogSprintEnabled);
        Assert.Equal("Projects", created.ControllerName);
        Assert.Equal(nameof(ProjectsController.Read), created.ActionName);
        Assert.Equal(project.Id, created.RouteValues!["projectId"]);
        var replay = Assert.IsType<CreatedAtActionResult>(await controller.Create(workspace, request, ct));
        Assert.Equal(project, replay.Value);
        Assert.Equal(409, Assert.IsType<ObjectResult>(
            await controller.Create(workspace, request with { Name = "Changed" }, ct)).StatusCode);
    }

    private static T Authenticate<T>(T controller, Guid actor) where T : ControllerBase
    {
        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext
            {
                User = Principal(actor)
            }
        };
        return controller;
    }

    private static ClaimsPrincipal Principal(Guid actor) => new(new ClaimsIdentity(
        [new Claim(ClaimTypes.NameIdentifier, actor.ToString())], "test"));
}
