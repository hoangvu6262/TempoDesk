using Microsoft.EntityFrameworkCore;
using TempoDesk.Application.WorkItems;
using TempoDesk.Infrastructure.Identity;
using TempoDesk.Infrastructure.WorkItems;
using TempoDesk.Infrastructure.Workspaces;
using TempoDesk.Tests.Database;

namespace TempoDesk.Tests.WorkItems;

public sealed class ProjectTemplateWriterTests
{
    [Fact]
    public async Task SavesOrderedPrivateSnapshotAndProtectsMetadataVersions()
    {
        await using var database = new PostgreSqlFixture();
        await database.InitializeAsync();
        var scenario = await WorkItemScenario.CreateAsync(database, DateTimeOffset.UtcNow);
        await using var context = database.CreateContext();
        var owner = scenario.OwnerUserId;
        var admin = scenario.AdminUserId;
        var workspace = scenario.TeamWorkspaceId;
        var authorization = new WorkspaceAuthorizationService(context);
        var projects = new ProjectService(context, authorization, TimeProvider.System);
        var tasks = new TaskService(context, authorization, TimeProvider.System);
        var statuses = new ProjectTaskStatusService(context, authorization, TimeProvider.System);
        var writer = new ProjectTemplateWriter(context, authorization, TimeProvider.System);
        var project = (await projects.CreateAsync(owner, workspace, "Source", null)).Value!;
        var review = (await statuses.CreateAsync(admin, workspace, project.Id, "Review", "purple", "in_progress")).Value!;
        var first = (await tasks.CreateAsync(owner, workspace, project.Id,
            new("Root", "Details", "high", review.Id, new(2026, 12, 1), new(2026, 12, 2), 45, null))).Value!;
        var second = (await tasks.CreateAsync(owner, workspace, project.Id,
            new("Subtask", null, "low", review.Id, null, null, 15, first.Id))).Value!;
        var deleted = (await tasks.CreateAsync(owner, workspace, project.Id,
            new("Deleted", null, "none", null, null, null, null, null))).Value!;
        await tasks.DeleteAsync(owner, workspace, deleted.Id, deleted.RowVersion);
        await tasks.ReplaceLabelsAsync(owner, workspace, second.Id, ["Zebra", "alpha"]);

        var saved = Assert.IsType<ProjectTemplatePreview>(
            (await writer.SaveAsync(admin, workspace, project.Id, " My snapshot ", " Details ")).Value);
        Assert.Equal("My snapshot", saved.Summary.Name);
        Assert.Equal(admin, saved.Summary.CreatedByUserId);
        Assert.Equal(workspace, saved.Summary.WorkspaceId);
        Assert.True(saved.Payload.BacklogSprintEnabled);
        Assert.Equal(["To do", "In progress", "Done", "Review"], saved.Payload.Statuses.Select(item => item.Name));
        Assert.Equal(2, saved.Payload.Tasks.Count);
        var savedRoot = Assert.Single(saved.Payload.Tasks, item => item.ParentKey is null);
        var savedChild = Assert.Single(saved.Payload.Tasks, item => item.ParentKey is not null);
        Assert.Equal("Root", savedRoot.Title);
        Assert.Equal("Subtask", savedChild.Title);
        Assert.Equal(savedRoot.Key, savedChild.ParentKey);
        Assert.Equal(["alpha", "Zebra"], savedChild.Labels);
        Assert.Equal(45, savedRoot.EstimatedMinutes);
        var row = await context.ProjectTemplates.AsNoTracking().SingleAsync(item => item.Id == saved.Summary.Id);
        using var payload = row.Payload;
        var root = payload.RootElement.GetProperty("tasks").EnumerateArray()
            .Single(task => task.GetProperty("key").GetString() == savedRoot.Key);
        foreach (var excluded in new[] { "id", "statusId", "startDate", "dueDate", "sprintId", "assignees" })
            Assert.False(root.TryGetProperty(excluded, out _));

        var updated = (await writer.UpdateAsync(owner, workspace, saved.Summary.Id, saved.Summary.RowVersion,
            new(true, "Updated"), new(true, null))).Value!;
        Assert.Equal(2, updated.RowVersion);
        Assert.Null(updated.Description);
        var unchanged = await writer.UpdateAsync(owner, workspace, updated.Id, updated.RowVersion, new(true, " Updated "), default);
        Assert.Equal(updated, unchanged.Value);
        Assert.Equal(WorkItemResultStatus.Conflict,
            (await writer.UpdateAsync(owner, workspace, updated.Id, 1, new(true, "Stale"), default)).Status);
        var stale = await writer.DeleteAsync(owner, workspace, updated.Id, 1);
        Assert.Equal(WorkItemResultStatus.Conflict, stale.Status);
        Assert.Equal(2L, stale.CurrentRowVersion);
        Assert.Equal(WorkItemResultStatus.Success, (await writer.DeleteAsync(owner, workspace, updated.Id, 2)).Status);
        Assert.Equal(WorkItemResultStatus.NotFound, (await writer.DeleteAsync(owner, workspace, updated.Id, 2)).Status);
    }

    [Fact]
    public async Task RejectsForeignArchivedAndOversizedSourcesAndReadOnlyTemplates()
    {
        await using var database = new PostgreSqlFixture();
        await database.InitializeAsync();
        var scenario = await WorkItemScenario.CreateAsync(database, DateTimeOffset.UtcNow);
        await using var context = database.CreateContext();
        var owner = scenario.OwnerUserId;
        var workspace = scenario.TeamWorkspaceId;
        var personal = scenario.PersonalWorkspaceId;
        var authorization = new WorkspaceAuthorizationService(context);
        var projects = new ProjectService(context, authorization, TimeProvider.System);
        var writer = new ProjectTemplateWriter(context, authorization, TimeProvider.System);
        var source = (await projects.CreateAsync(owner, workspace, "Source", null)).Value!;
        var foreign = (await projects.CreateAsync(owner, personal, "Personal", null)).Value!;
        var privateTemplate = (await writer.SaveAsync(owner, personal, foreign.Id, "Personal snapshot", null)).Value!;
        var system = await context.ProjectTemplates.FirstAsync(item => item.WorkspaceId == null);

        foreach (var actor in new[] { scenario.MemberUserId, scenario.ViewerUserId })
        {
            Assert.Equal(WorkItemResultStatus.Forbidden, (await writer.SaveAsync(actor, workspace, source.Id, "Denied", null)).Status);
            Assert.Equal(WorkItemResultStatus.Forbidden, (await writer.DeleteAsync(actor, workspace, system.Id, 1)).Status);
        }
        Assert.Equal(WorkItemResultStatus.NotFound,
            (await writer.SaveAsync(scenario.UnrelatedUserId, workspace, source.Id, "Denied", null)).Status);
        Assert.Equal(WorkItemResultStatus.NotFound,
            (await writer.SaveAsync(owner, workspace, foreign.Id, "Foreign", null)).Status);
        Assert.Equal(WorkItemResultStatus.NotFound,
            (await writer.DeleteAsync(owner, workspace, privateTemplate.Summary.Id, 1)).Status);
        Assert.Equal(WorkItemResultStatus.Forbidden,
            (await writer.UpdateAsync(owner, workspace, system.Id, 1, new(true, "Read only"), default)).Status);
        Assert.Equal(WorkItemResultStatus.Forbidden, (await writer.DeleteAsync(owner, workspace, system.Id, 1)).Status);

        await context.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO public.tasks
                (id, workspace_id, project_id, created_by_user_id, task_number, work_item_type, title, status_id)
            SELECT gen_random_uuid(), {workspace}, {source.Id}, {owner}, n, 'task', 'Task ' || n, status.id
            FROM generate_series(1, 201) AS n
            CROSS JOIN public.project_task_statuses AS status
            WHERE status.project_id = {source.Id} AND status.is_default
            """);
        var oversized = await writer.SaveAsync(owner, workspace, source.Id, "Oversized", null);
        Assert.Equal(WorkItemResultStatus.Invalid, oversized.Status);
        Assert.Contains("tasks", oversized.Errors!.Keys);
        await projects.ArchiveAsync(owner, workspace, source.Id);
        Assert.Equal(WorkItemResultStatus.NotFound,
            (await writer.SaveAsync(owner, workspace, source.Id, "Archived", null)).Status);
        Assert.False(await context.ProjectTemplates.AnyAsync(item => item.WorkspaceId == workspace));
    }
}
