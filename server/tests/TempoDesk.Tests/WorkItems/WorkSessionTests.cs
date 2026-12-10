using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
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
    public async Task UnscheduledTasksExcludeAnyScheduledTaskAndReturnItAfterItsLastSessionIsRemoved()
    {
        await using var context = database.CreateContext();
        var (scenario, task) = await ArrangeAsync(context);
        var member = Controller(context, scenario.MemberUserId);
        var viewer = Controller(context, scenario.ViewerUserId);
        var other = (await new TaskService(context, new WorkspaceAuthorizationService(context), TimeProvider.System)
            .CreateAsync(scenario.OwnerUserId, task.WorkspaceId, task.ProjectId,
                new("Unscheduled work", null, "none", null, null, null, null, null))).Value!;

        async Task<IReadOnlyList<Guid>> Unscheduled() =>
            Assert.IsAssignableFrom<IReadOnlyList<Guid>>(Assert.IsType<OkObjectResult>(
                await viewer.ListUnscheduledTaskIds(task.WorkspaceId, task.ProjectId, Ct)).Value);

        var session = await CreateAsync(member, task, Draft(scenario) with
        {
            PlannedStart = Start.AddDays(30),
            PlannedEnd = Start.AddDays(30).AddHours(1)
        });
        Assert.Equal(other.Id, Assert.Single(await Unscheduled()));
        Assert.IsType<NotFoundResult>(await viewer.ListUnscheduledTaskIds(task.WorkspaceId, Guid.NewGuid(), Ct));
        Assert.IsType<NotFoundResult>(await Controller(context, scenario.UnrelatedUserId)
            .ListUnscheduledTaskIds(task.WorkspaceId, task.ProjectId, Ct));

        member.Request.Headers.IfMatch = "\"1\"";
        Assert.IsType<NoContentResult>(await member.Delete(task.WorkspaceId, task.ProjectId, session.Id, Ct));
        Assert.Contains(task.Id, await Unscheduled());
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
        AssertValidation("assignedUserIds", await member.Create(task.WorkspaceId, task.ProjectId, task.Id,
            draft with { AssignedUserIds = [scenario.UnrelatedUserId] }, Ct));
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

    private async Task<(WorkItemScenario Scenario, TaskSummary Task)> ArrangeAsync(TempoDeskIdentityDbContext context,
        PostgreSqlFixture? fixture = null)
    {
        var scenario = await WorkItemScenario.CreateAsync(fixture ?? database, Start);
        var authorization = new WorkspaceAuthorizationService(context);
        var project = (await new ProjectService(context, authorization, TimeProvider.System)
            .CreateAsync(scenario.OwnerUserId, scenario.TeamWorkspaceId, "Calendar", null)).Value!;
        var task = (await new TaskService(context, authorization, TimeProvider.System)
            .CreateAsync(scenario.OwnerUserId, scenario.TeamWorkspaceId, project.Id,
                new("Scheduled work", null, "none", null, null, new DateOnly(2026, 12, 10), 45, null))).Value!;
        return (scenario, task);
    }

    [Fact]
    public async Task UpgradePreservesTheLegacyAssigneeAndVersion()
    {
        const string baseline = "202612081300_create_work_sessions.sql";
        await using var legacy = new PostgreSqlFixture();
        await legacy.InitializeAsync(baseline);
        var id = Guid.NewGuid();
        await using var context = legacy.CreateContext();
        var (scenario, task) = await ArrangeAsync(context, legacy);
        await context.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO public.work_sessions (id, workspace_id, project_id, task_id, assigned_user_id,
                created_by_user_id, planned_start, planned_end, created_at, updated_at, row_version)
            VALUES ({id}, {task.WorkspaceId}, {task.ProjectId}, {task.Id}, {scenario.MemberUserId},
                {scenario.OwnerUserId}, {Start}, {Start.AddHours(1)}, {Start}, {Start}, 4)
            """);
        await legacy.ApplyMigrationsAsync(afterMigration: baseline);
        var saved = await context.WorkSessions.Include(item => item.Assignees).SingleAsync(item => item.Id == id);
        Assert.Equal(scenario.MemberUserId, Assert.Single(saved.Assignees).UserId);
        Assert.Equal(4, saved.RowVersion);
        Assert.Equal("planned", saved.Status);
        Assert.Null(saved.EstimatedMinutes);
    }

    [Fact]
    public async Task CalendarMatchesAnyAssigneeAndReturnsEachSessionOnce()
    {
        await using var context = database.CreateContext();
        var (scenario, task) = await ArrangeAsync(context);
        var controller = Controller(context, scenario.MemberUserId);
        var draft = Draft(scenario) with { AssignedUserIds = [scenario.MemberUserId, scenario.OwnerUserId, scenario.OwnerUserId] };
        var session = await CreateAsync(controller, task, draft);
        Assert.Equal(2, session.AssignedUserIds.Count);
        var result = await controller.List(task.WorkspaceId, task.ProjectId, Start, Start.AddDays(1), Ct,
            [scenario.MemberUserId, scenario.OwnerUserId]);
        var items = Assert.IsAssignableFrom<IReadOnlyList<WorkSessionSummary>>(Assert.IsType<OkObjectResult>(result).Value);
        Assert.Equal(session.Id, Assert.Single(items).Id);
        Assert.Contains(scenario.OwnerUserId, items[0].AssignedUserIds);
        controller.Request.Headers.IfMatch = "\"1\"";
        var changed = await controller.Update(task.WorkspaceId, task.ProjectId, session.Id,
            draft with { AssignedUserIds = [scenario.AdminUserId] }, Ct);
        Assert.Equal(scenario.AdminUserId, Assert.Single(Assert.IsType<WorkSessionSummary>(
            Assert.IsType<OkObjectResult>(changed).Value).AssignedUserIds));
        var previousMembers = await controller.List(task.WorkspaceId, task.ProjectId, Start, Start.AddDays(1), Ct,
            [scenario.MemberUserId, scenario.OwnerUserId]);
        Assert.Empty(Assert.IsAssignableFrom<IReadOnlyList<WorkSessionSummary>>(Assert.IsType<OkObjectResult>(previousMembers).Value));
    }

    [Fact]
    public async Task VersionedCopyAndRemovalLeaveTaskAndOtherSessionsIntact()
    {
        await using var context = database.CreateContext();
        var (scenario, task) = await ArrangeAsync(context);
        var controller = Controller(context, scenario.MemberUserId);
        var draft = Draft(scenario) with { EstimatedMinutes = 40, Status = "completed" };
        var source = await CreateAsync(controller, task, draft);
        var viewer = Controller(context, scenario.ViewerUserId);
        viewer.Request.Headers.IfMatch = "\"1\"";
        AssertStatus(403, await viewer.Delete(task.WorkspaceId, task.ProjectId, source.Id, Ct));
        controller.Request.Headers.IfMatch = "\"2\"";
        AssertStatus(409, await controller.Copy(task.WorkspaceId, task.ProjectId, source.Id, draft, Ct));
        AssertStatus(409, await controller.Delete(task.WorkspaceId, task.ProjectId, source.Id, Ct));
        controller.Request.Headers.IfMatch = "\"1\"";
        var action = await controller.Copy(task.WorkspaceId, task.ProjectId, source.Id, draft with { Status = "planned" }, Ct);
        var copied = Assert.IsType<WorkSessionSummary>(Assert.IsType<ObjectResult>(action).Value);
        Assert.NotEqual(source.Id, copied.Id);
        Assert.Equal(1, copied.RowVersion);
        Assert.Equal(40, copied.EstimatedMinutes);
        Assert.Equal("planned", copied.Status);
        Assert.True(await context.TaskActivityLogs.AnyAsync(log => log.TaskId == task.Id && log.EventType == "work_session_copied"));
        Assert.IsType<NoContentResult>(await controller.Delete(task.WorkspaceId, task.ProjectId, source.Id, Ct));
        Assert.Equal(copied.Id, (await context.WorkSessions.SingleAsync()).Id);
        Assert.Equal(task.DueDate, (await context.Tasks.SingleAsync(item => item.Id == task.Id)).DueDate);
    }

    private static WorkSessionDraft Draft(WorkItemScenario scenario) => new([scenario.MemberUserId], Start, Start.AddHours(1));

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
