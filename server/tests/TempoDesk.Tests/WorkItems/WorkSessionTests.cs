using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using TempoDesk.Api.Controllers;
using TempoDesk.Application.WorkItems;
using TempoDesk.Infrastructure.Identity;
using TempoDesk.Infrastructure.WorkItems;
using TempoDesk.Infrastructure.Workspaces;
using TempoDesk.Tests.Database;

namespace TempoDesk.Tests.WorkItems;

[Collection(PostgreSqlTestGroup.Name)]
public sealed class WorkSessionTests(PostgreSqlFixture database) : IAsyncLifetime
{
    private static readonly DateTimeOffset Start = new(2026, 12, 8, 9, 0, 0, TimeSpan.Zero);
    private static readonly CancellationToken Ct = CancellationToken.None;

    public Task InitializeAsync() => database.ResetAsync();
    public Task DisposeAsync() => Task.CompletedTask;

    [Fact]
    public async Task CalendarReturnsOverlappingSessionsAndExcludesTouchingBoundaries()
    {
        await using var context = database.CreateContext();
        var (scenario, task) = await ArrangeAsync(context);
        var controller = Controller(context, scenario.MemberUserId);
        var draft = Draft(scenario);
        var first = await CreateAsync(controller, task, draft);
        var second = await CreateAsync(controller, task, draft with
        {
            PlannedStart = Start.AddMinutes(30).ToOffset(TimeSpan.FromHours(7)),
            PlannedEnd = Start.AddHours(2)
        });
        await CreateAsync(controller, task, draft with { PlannedStart = Start.AddHours(2), PlannedEnd = Start.AddHours(3) });
        await CreateAsync(controller, task, draft with { PlannedStart = Start.AddHours(-1), PlannedEnd = Start });

        var result = await Controller(context, scenario.ViewerUserId).List(task.WorkspaceId, task.ProjectId,
            Start, Start.AddHours(2), Ct);
        var sessions = Assert.IsAssignableFrom<IReadOnlyList<WorkSessionSummary>>(Assert.IsType<OkObjectResult>(result).Value);
        Assert.Equal(new[] { first.Id, second.Id }, sessions.Select(session => session.Id));
        Assert.Equal(TimeSpan.Zero, second.PlannedStart.Offset);
        Assert.Equal(Start.AddMinutes(30), second.PlannedStart);
    }

    [Fact]
    public async Task EditRequiresCurrentVersionAndPreservesTaskPlanningFields()
    {
        await using var context = database.CreateContext();
        var (scenario, task) = await ArrangeAsync(context);
        var controller = Controller(context, scenario.MemberUserId);
        var draft = Draft(scenario);
        var session = await CreateAsync(controller, task, draft);
        Assert.Equal("\"1\"", controller.Response.Headers.ETag.ToString());

        var missingVersion = await controller.Update(task.WorkspaceId, task.ProjectId, session.Id, draft, Ct);
        AssertValidation("ifMatch", missingVersion);

        controller.Request.Headers.IfMatch = "\"1\"";
        var revised = draft with { PlannedEnd = Start.AddHours(2) };
        var update = await controller.Update(task.WorkspaceId, task.ProjectId, session.Id, revised, Ct);
        Assert.Equal(2, Assert.IsType<WorkSessionSummary>(Assert.IsType<OkObjectResult>(update).Value).RowVersion);
        Assert.Equal("\"2\"", controller.Response.Headers.ETag.ToString());
        AssertStatus(409, await controller.Update(task.WorkspaceId, task.ProjectId, session.Id, draft, Ct));

        await using var fresh = database.CreateContext();
        var stored = await fresh.Tasks.FindAsync(task.Id);
        Assert.Equal(task.DueDate, stored!.DueDate);
        Assert.Equal(task.EstimatedMinutes, stored.EstimatedMinutes);
        Assert.Equal(task.RowVersion, stored.RowVersion);
    }

    [Fact]
    public async Task PermissionsAndValidationAreScopedToProjectAndWorkspace()
    {
        await using var context = database.CreateContext();
        var (scenario, task) = await ArrangeAsync(context);
        var draft = Draft(scenario);
        var member = Controller(context, scenario.MemberUserId);
        AssertStatus(403, await Controller(context, scenario.ViewerUserId).Create(task.WorkspaceId, task.ProjectId, task.Id, draft, Ct));
        Assert.IsType<NotFoundResult>(await Controller(context, scenario.UnrelatedUserId)
            .List(task.WorkspaceId, task.ProjectId, Start, Start.AddDays(1), Ct));
        var otherProject = (await new ProjectService(context, new WorkspaceAuthorizationService(context), TimeProvider.System)
            .CreateAsync(scenario.OwnerUserId, task.WorkspaceId, "Other project", null)).Value!;
        Assert.IsType<NotFoundResult>(await member.Create(task.WorkspaceId, otherProject.Id, task.Id, draft, Ct));
        AssertValidation("assignedUserId", await member.Create(task.WorkspaceId, task.ProjectId, task.Id,
            draft with { AssignedUserId = scenario.UnrelatedUserId }, Ct));
        AssertValidation("plannedEnd", await member.Create(task.WorkspaceId, task.ProjectId, task.Id, draft with { PlannedEnd = Start }, Ct));
        AssertValidation("range", await member.List(task.WorkspaceId, task.ProjectId, Start, Start.AddDays(90).AddMinutes(1), Ct));
    }

    [Fact]
    public async Task ConcurrentEditsWithTheSameVersionHaveOneWinner()
    {
        await using var context = database.CreateContext();
        var (scenario, task) = await ArrangeAsync(context);
        var draft = Draft(scenario);
        var session = await CreateAsync(Controller(context, scenario.MemberUserId), task, draft);
        await using var left = database.CreateContext();
        await using var right = database.CreateContext();
        var first = Controller(left, scenario.MemberUserId);
        var second = Controller(right, scenario.MemberUserId);
        first.Request.Headers.IfMatch = second.Request.Headers.IfMatch = "\"1\"";

        var results = await Task.WhenAll(
            first.Update(task.WorkspaceId, task.ProjectId, session.Id, draft with { PlannedEnd = Start.AddHours(2) }, Ct),
            second.Update(task.WorkspaceId, task.ProjectId, session.Id, draft with { PlannedEnd = Start.AddHours(3) }, Ct));
        Assert.Single(results.OfType<OkObjectResult>());
        Assert.Single(results.OfType<ObjectResult>(), item => item.StatusCode == 409);
    }

    private async Task<(WorkItemScenario Scenario, TaskSummary Task)> ArrangeAsync(TempoDeskIdentityDbContext context)
    {
        var scenario = await WorkItemScenario.CreateAsync(database, Start);
        var authorization = new WorkspaceAuthorizationService(context);
        var project = (await new ProjectService(context, authorization, TimeProvider.System)
            .CreateAsync(scenario.OwnerUserId, scenario.TeamWorkspaceId, "Calendar", null)).Value!;
        var task = (await new TaskService(context, authorization, TimeProvider.System)
            .CreateAsync(scenario.OwnerUserId, scenario.TeamWorkspaceId, project.Id,
                new("Scheduled work", null, "none", null, null, new DateOnly(2026, 12, 10), 45, null))).Value!;
        return (scenario, task);
    }

    private static WorkSessionDraft Draft(WorkItemScenario scenario) => new(scenario.MemberUserId, Start, Start.AddHours(1));

    private static async Task<WorkSessionSummary> CreateAsync(WorkSessionsController controller, TaskSummary task, WorkSessionDraft draft)
    {
        var result = Assert.IsType<ObjectResult>(await controller.Create(task.WorkspaceId, task.ProjectId, task.Id, draft, Ct));
        Assert.Equal(201, result.StatusCode);
        return Assert.IsType<WorkSessionSummary>(result.Value);
    }

    private static void AssertStatus(int expected, IActionResult result) =>
        Assert.Equal(expected, Assert.IsAssignableFrom<Microsoft.AspNetCore.Mvc.Infrastructure.IStatusCodeActionResult>(result).StatusCode);

    private static void AssertValidation(string field, IActionResult result) =>
        Assert.Contains(field, Assert.IsType<ValidationProblemDetails>(Assert.IsType<ObjectResult>(result).Value).Errors.Keys);

    private static WorkSessionsController Controller(TempoDeskIdentityDbContext context, Guid actor) =>
        new(new WorkSessionService(context, new WorkspaceAuthorizationService(context), TimeProvider.System))
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, actor.ToString())], "test"))
                }
            }
        };
}
