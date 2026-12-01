using Microsoft.EntityFrameworkCore;
using TempoDesk.Application.WorkItems;
using TempoDesk.Infrastructure.Identity;
using TempoDesk.Infrastructure.WorkItems;
using TempoDesk.Infrastructure.Workspaces;
using TempoDesk.Tests.Database;

namespace TempoDesk.Tests.WorkItems;

public sealed class ProjectTemplateCloneTests
{
    private static Guid Seed(int number) => Guid.Parse($"46a00000-0000-4000-8000-{number:D12}");

    [Fact]
    public async Task ClonesAllSystemTemplatesWithFreshLayoutAndSprintSetting()
    {
        await using var database = new PostgreSqlFixture();
        await database.InitializeAsync();
        var scenario = await WorkItemScenario.CreateAsync(database, DateTimeOffset.UtcNow);
        await using var context = database.CreateContext();
        var cloner = Cloner(context);
        for (var index = 1; index <= 3; index++)
        {
            var created = Assert.IsType<ProjectSummary>((await cloner.CreateAsync(scenario.AdminUserId,
                scenario.TeamWorkspaceId, new(Seed(index), Guid.NewGuid(), $"Clone {index}", null, null))).Value);
            Assert.Equal(index == 2, created.BacklogSprintEnabled);
            Assert.Equal(index == 2, await context.Projects.Where(p => p.Id == created.Id)
                .Select(p => p.BacklogSprintEnabled).SingleAsync());
            var statuses = await context.ProjectTaskStatuses.Where(status => status.ProjectId == created.Id)
                .OrderBy(status => status.SortKey).ToListAsync();
            Assert.Equal(["To do", "In progress", "Done"], statuses.Select(status => status.Name));
            Assert.False(await context.ProjectSprints.AnyAsync(sprint => sprint.ProjectId == created.Id));
            var tasks = await context.Tasks.Where(task => task.ProjectId == created.Id).OrderBy(task => task.Number).ToListAsync();
            Assert.Equal(index == 3 ? 3 : 0, tasks.Count);
            foreach (var task in tasks.Skip(1))
                Assert.Equal(tasks[0].Id, task.ParentTaskId);
            Assert.All(tasks, task =>
            {
                Assert.Null(task.SprintId);
                Assert.Equal(statuses[0].Id, task.StatusId);
            });
        }
    }

    [Fact]
    public async Task ClonesPortableStructureAndReusesLabelWithoutLinkingToSource()
    {
        await using var database = new PostgreSqlFixture();
        await database.InitializeAsync();
        var scenario = await WorkItemScenario.CreateAsync(database, DateTimeOffset.UtcNow);
        await using var context = database.CreateContext();
        var workspace = scenario.TeamWorkspaceId;
        var actor = scenario.OwnerUserId;
        var auth = new WorkspaceAuthorizationService(context);
        var projects = new ProjectService(context, auth, TimeProvider.System);
        var tasks = new TaskService(context, auth, TimeProvider.System);
        var statuses = new ProjectTaskStatusService(context, auth, TimeProvider.System);
        var sprints = new ProjectSprintService(context, auth, TimeProvider.System);
        var writer = new ProjectTemplateWriter(context, auth, TimeProvider.System);
        var source = (await projects.CreateAsync(actor, workspace, "Source", null)).Value!;
        var review = (await statuses.CreateAsync(actor, workspace, source.Id, "Review", "purple", "in_progress")).Value!;
        var root = (await tasks.CreateAsync(actor, workspace, source.Id,
            new("Root", "Portable", "high", review.Id, new(2026, 11, 1), new(2026, 11, 2), 30, null, "story"))).Value!;
        var first = (await tasks.CreateAsync(actor, workspace, source.Id,
            new("First", null, "low", review.Id, null, null, 10, root.Id))).Value!;
        var second = (await tasks.CreateAsync(actor, workspace, source.Id,
            new("Second", null, "medium", review.Id, null, null, null, root.Id))).Value!;
        var draft = (await sprints.CreateAsync(actor, workspace, source.Id, new("Old sprint", null, null, null))).Value!;
        await sprints.MoveTaskAsync(actor, workspace, source.Id, root.Id, root.RowVersion, draft.Id);
        await tasks.ReplaceLabelsAsync(actor, workspace, root.Id, ["Shared"]);
        await tasks.ReplaceLabelsAsync(actor, workspace, first.Id, [" shared "]);
        await tasks.ReplaceAssigneesAsync(actor, workspace, root.Id, [scenario.MemberUserId]);
        await tasks.AddCommentAsync(actor, workspace, root.Id, "Source history");
        await context.Database.ExecuteSqlInterpolatedAsync($"""
            UPDATE public.tasks SET sort_key = 5000 WHERE id = {root.Id}
            """);
        var template = (await writer.SaveAsync(actor, workspace, source.Id, "Snapshot", null)).Value!;
        Assert.NotNull(template.Payload.Tasks[0].ParentKey);
        var clone = (await Cloner(context).CreateAsync(actor, workspace,
            new(template.Summary.Id, Guid.NewGuid(), "Copy", "New description", null))).Value!;
        await using var labelCheck = database.CreateContext();
        var cloned = await labelCheck.Tasks.AsNoTracking()
            .Where(task => task.ProjectId == clone.Id).OrderBy(task => task.SortKey)
            .Include(task => task.TaskLabels).ToListAsync();
        Assert.Equal(template.Payload.Tasks.Select(task => task.Title), cloned.Select(task => task.Title));
        Assert.Equal(template.Payload.Tasks.Select(task => task.Type), cloned.Select(task => task.Type));
        Assert.Equal(template.Payload.Tasks.Select(task => task.Priority), cloned.Select(task => task.Priority));
        Assert.Equal(template.Payload.Tasks.Select(task => task.EstimatedMinutes), cloned.Select(task => task.EstimatedMinutes));
        var clonedRoot = Assert.Single(cloned, task => task.ParentTaskId is null);
        Assert.Equal("Portable", clonedRoot.Description);
        var children = cloned.Where(task => task.ParentTaskId is not null).ToArray();
        Assert.Equal(["First", "Second"], children.Select(task => task.Title));
        Assert.All(children, task => Assert.Equal(clonedRoot.Id, task.ParentTaskId));
        var board = await labelCheck.ProjectTaskStatuses.Where(status => status.ProjectId == clone.Id)
            .OrderBy(status => status.SortKey).ToListAsync();
        Assert.Equal(["To do", "In progress", "Done", "Review"], board.Select(status => status.Name));
        Assert.DoesNotContain(board, status => status.Id == review.Id);
        Assert.All(cloned, task =>
        {
            Assert.DoesNotContain(task.Id, new[] { root.Id, first.Id, second.Id });
            Assert.Equal(board[0].Id, task.StatusId);
            Assert.Null(task.StartDate);
            Assert.Null(task.DueDate);
            Assert.Null(task.SprintId);
        });
        var ids = cloned.Select(task => task.Id).ToArray();
        Assert.False(await labelCheck.ProjectSprints.AnyAsync(sprint => sprint.ProjectId == clone.Id));
        Assert.False(await labelCheck.TaskAssignees.AnyAsync(item => ids.Contains(item.TaskId)));
        Assert.False(await labelCheck.TaskComments.AnyAsync(item => ids.Contains(item.TaskId)));
        Assert.False(await labelCheck.TaskActivityLogs.AnyAsync(item => ids.Contains(item.TaskId)));
        var label = await labelCheck.Labels.SingleAsync();
        Assert.Equal(label.Id, Assert.Single(clonedRoot.TaskLabels).LabelId);
        Assert.Equal(label.Id, Assert.Single(children[0].TaskLabels).LabelId);
        Assert.True(await labelCheck.TaskComments.AnyAsync(item => item.TaskId == root.Id));
        Assert.True(await labelCheck.TaskAssignees.AnyAsync(item => item.TaskId == root.Id));
        Assert.Equal(draft.Id, await labelCheck.Tasks.Where(item => item.Id == root.Id).Select(item => item.SprintId).SingleAsync());

        var edited = (await writer.UpdateAsync(actor, workspace, template.Summary.Id, 1, new(true, "Renamed"), default)).Value!;
        Assert.Equal(WorkItemResultStatus.Success, (await writer.DeleteAsync(actor, workspace, edited.Id, edited.RowVersion)).Status);
        Assert.Equal(3, await context.Tasks.CountAsync(item => item.ProjectId == clone.Id));
        var next = (await tasks.CreateAsync(actor, workspace, clone.Id,
            new("Next", null, "none", null, null, null, null, null))).Value!;
        Assert.Equal($"{clone.Key}-4", next.Key);
    }

    [Fact]
    public async Task ConcurrentReplayIsDurableScopedAndIndependentOfTheTemplate()
    {
        await using var database = new PostgreSqlFixture();
        await database.InitializeAsync();
        var scenario = await WorkItemScenario.CreateAsync(database, DateTimeOffset.UtcNow);
        var actor = scenario.OwnerUserId;
        var workspace = scenario.TeamWorkspaceId;
        var personal = scenario.PersonalWorkspaceId;
        await using var setup = database.CreateContext();
        var auth = new WorkspaceAuthorizationService(setup);
        var projects = new ProjectService(setup, auth, TimeProvider.System);
        var writer = new ProjectTemplateWriter(setup, auth, TimeProvider.System);
        var source = (await projects.CreateAsync(actor, workspace, "Source", null)).Value!;
        var template = (await writer.SaveAsync(actor, workspace, source.Id, "Snapshot", null)).Value!;
        var request = new CreateProjectFromTemplate(template.Summary.Id, Guid.NewGuid(), "Concurrent", "Details", "COPY");

        await using var left = database.CreateContext();
        await using var right = database.CreateContext();
        var results = await Task.WhenAll(Cloner(left).CreateAsync(actor, workspace, request),
            Cloner(right).CreateAsync(actor, workspace, request));
        Assert.All(results, result => Assert.Equal(WorkItemResultStatus.Success, result.Status));
        var created = results[0].Value!;
        Assert.Equal(created, results[1].Value);
        Assert.Equal(1, await setup.Projects.CountAsync(item => item.Key == "COPY"));
        Assert.Equal(1, await setup.ProjectTemplateRequests.CountAsync());
        Assert.Equal(WorkItemResultStatus.Conflict,
            (await Cloner(setup).CreateAsync(actor, workspace, request with { Description = "Different" })).Status);
        Assert.Equal(WorkItemResultStatus.NotFound, (await Cloner(setup).CreateAsync(actor, personal, request)).Status);
        Assert.Equal(WorkItemResultStatus.NotFound,
            (await Cloner(setup).CreateAsync(scenario.UnrelatedUserId, workspace, request)).Status);
        foreach (var denied in new[] { scenario.MemberUserId, scenario.ViewerUserId })
            Assert.Equal(WorkItemResultStatus.Forbidden, (await Cloner(setup).CreateAsync(denied, workspace, request)).Status);
        Assert.Equal(WorkItemResultStatus.Success, (await Cloner(setup).CreateAsync(scenario.AdminUserId, workspace,
            request with { Key = "ADMIN" })).Status);
        Assert.Equal(WorkItemResultStatus.Success, (await Cloner(setup).CreateAsync(actor, personal,
            request with { TemplateId = Seed(1) })).Status);

        await projects.UpdateAsync(actor, workspace, created.Id, new(true, "Renamed"), default);
        await writer.DeleteAsync(actor, workspace, template.Summary.Id, template.Summary.RowVersion);
        var replay = await Cloner(setup).CreateAsync(actor, workspace,
            request with { Name = " Concurrent ", Description = " Details ", Key = " copy " });
        Assert.Equal(created, replay.Value);
    }

    [Fact]
    public async Task MidCloneFailureRollsBackIncludingNewLabelsAndAllowsRetry()
    {
        await using var database = new PostgreSqlFixture();
        await database.InitializeAsync();
        var scenario = await WorkItemScenario.CreateAsync(database, DateTimeOffset.UtcNow);
        var actor = scenario.OwnerUserId;
        var workspace = scenario.TeamWorkspaceId;
        var template = Guid.NewGuid();
        await using var setup = database.CreateContext();
        var payload = ProjectTemplatePayloadValidatorTests.EmptyPayload.Replace(
            "\"tasks\": []", """
            "tasks": [{"key":"one","type":"task","title":"Generated","priority":"none","labels":["Fresh label"]}]
            """, StringComparison.Ordinal);
        await setup.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO public.project_templates
                (id, name, kind, schema_version, workspace_id, created_by_user_id, payload)
            VALUES ({template}, 'Rollback', 'workspace', 1, {workspace}, {actor}, {payload}::jsonb)
            """);
        await database.ExecuteAsMigratorAsync("""
            CREATE FUNCTION public.reject_clone_task_test() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                RAISE EXCEPTION 'test clone rollback';
            END;
            $$;
            CREATE TRIGGER reject_clone_task_test BEFORE INSERT ON public.tasks
                FOR EACH ROW EXECUTE FUNCTION public.reject_clone_task_test();
            """);
        var request = new CreateProjectFromTemplate(template, Guid.NewGuid(), "Retry", null, null);
        try
        {
            await using var failed = database.CreateContext();
            await Assert.ThrowsAsync<DbUpdateException>(() => Cloner(failed).CreateAsync(actor, workspace, request));
            Assert.False(await setup.Projects.AnyAsync());
            Assert.False(await setup.ProjectTaskStatuses.AnyAsync());
            Assert.False(await setup.Tasks.AnyAsync());
            Assert.False(await setup.Labels.AnyAsync());
            Assert.False(await setup.TaskLabels.AnyAsync());
            Assert.False(await setup.ProjectTemplateRequests.AnyAsync());
        }
        finally
        {
            await database.ExecuteAsMigratorAsync("""
                DROP TRIGGER reject_clone_task_test ON public.tasks;
                DROP FUNCTION public.reject_clone_task_test();
                """);
        }
        Assert.Equal(WorkItemResultStatus.Success, (await Cloner(setup).CreateAsync(actor, workspace, request)).Status);
        Assert.Equal("Fresh label", (await setup.Labels.SingleAsync()).Name);
        Assert.Equal(1, await setup.ProjectTemplateRequests.CountAsync());
    }

    private static ProjectTemplateCloner Cloner(TempoDeskIdentityDbContext context)
    {
        var auth = new WorkspaceAuthorizationService(context);
        return new(context, auth, new ProjectTemplateReader(context, auth), TimeProvider.System);
    }
}
