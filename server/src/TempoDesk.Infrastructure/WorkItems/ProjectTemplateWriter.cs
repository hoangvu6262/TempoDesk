using System.Globalization;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TempoDesk.Application.WorkItems;
using TempoDesk.Application.Workspaces;
using TempoDesk.Infrastructure.Identity;
using TempoDesk.Infrastructure.WorkItems.Persistence;

namespace TempoDesk.Infrastructure.WorkItems;

internal sealed class ProjectTemplateWriter(
    TempoDeskIdentityDbContext context,
    IWorkspaceAuthorizationService authorization,
    TimeProvider clock) : IProjectTemplateWriter
{
    public async Task<WorkItemResult<ProjectTemplatePreview>> SaveAsync(
        Guid actor, Guid workspace, Guid projectId, string? name, string? description, CancellationToken ct = default)
    {
        var errors = ValidateMetadata(new(true, name), new(true, description));
        if (projectId == Guid.Empty)
            errors["projectId"] = ["Select a project."];
        if (errors.Count > 0)
            return new(WorkItemResultStatus.Invalid, Errors: errors);

        await using var transaction = await WorkItemMutationLock.BeginAsync(context, workspace, ct);
        var access = await AuthorizeAsync(actor, workspace, ct);
        if (access != WorkItemResultStatus.Success)
            return new(access);

        var project = await context.Projects.AsNoTracking()
            .Where(item => item.Id == projectId && item.WorkspaceId == workspace && item.ArchivedAt == null)
            .Select(item => new { item.BacklogSprintEnabled })
            .SingleOrDefaultAsync(ct);
        if (project is null)
            return new(WorkItemResultStatus.NotFound);

        var snapshot = await CaptureAsync(workspace, projectId, project.BacklogSprintEnabled, ct);
        if (snapshot.Status != WorkItemResultStatus.Success)
            return new(snapshot.Status, Errors: snapshot.Errors);

        var now = Now();
        using var payload = JsonSerializer.SerializeToDocument(snapshot.Value!, JsonSerializerOptions.Web);
        var template = new ProjectTemplate
        {
            Id = Guid.NewGuid(), Name = name!.Trim(), Description = WorkItemValidation.NormalizeOptional(description),
            Kind = "workspace", WorkspaceId = workspace, CreatedByUserId = actor,
            SchemaVersion = ProjectTemplatePayloadValidator.SchemaVersion, Payload = payload,
            CreatedAt = now, UpdatedAt = now
        };
        context.ProjectTemplates.Add(template);
        await context.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        context.Entry(template).State = EntityState.Detached;
        return new(WorkItemResultStatus.Success, new(template.ToSummary(), snapshot.Value!));
    }

    public Task<WorkItemResult<ProjectTemplateSummary>> UpdateAsync(
        Guid actor, Guid workspace, Guid templateId, long rowVersion,
        FieldUpdate<string> name, FieldUpdate<string?> description, CancellationToken ct = default)
    {
        var errors = ValidateMetadata(name, description);
        if (!name.IsSpecified && !description.IsSpecified)
            errors["metadata"] = ["Supply a name or description to update."];
        if (errors.Count > 0)
            return Task.FromResult(new WorkItemResult<ProjectTemplateSummary>(WorkItemResultStatus.Invalid, Errors: errors));

        return MutateAsync(actor, workspace, templateId, rowVersion, template =>
        {
            var nextName = name.IsSpecified ? name.Value!.Trim() : template.Name;
            var nextDescription = description.IsSpecified
                ? WorkItemValidation.NormalizeOptional(description.Value) : template.Description;
            if (nextName != template.Name || nextDescription != template.Description)
            {
                template.Name = nextName;
                template.Description = nextDescription;
                template.RowVersion++;
                var now = Now();
                if (now > template.UpdatedAt)
                    template.UpdatedAt = now;
            }
            return template.ToSummary();
        }, ct);
    }

    public Task<WorkItemResult<object>> DeleteAsync(
        Guid actor, Guid workspace, Guid templateId, long rowVersion, CancellationToken ct = default) =>
        MutateAsync<object>(actor, workspace, templateId, rowVersion, template =>
        {
            context.ProjectTemplates.Remove(template);
            return new object();
        }, ct);

    private async Task<WorkItemResult<ProjectTemplatePayload>> CaptureAsync(
        Guid workspace, Guid projectId, bool backlogSprintEnabled, CancellationToken ct)
    {
        var tasks = await context.Tasks.AsNoTracking()
            .Where(task => task.WorkspaceId == workspace && task.ProjectId == projectId)
            .OrderBy(task => task.SortKey).ThenBy(task => task.Id)
            .Select(task => new { task.Id, task.ParentTaskId, task.Type, task.Title,
                task.Description, task.Priority, task.EstimatedMinutes })
            .Take(ProjectTemplatePayloadValidator.MaximumEntries + 1).ToListAsync(ct);
        if (tasks.Count > ProjectTemplatePayloadValidator.MaximumEntries)
            return Invalid<ProjectTemplatePayload>("tasks",
                $"Template must contain at most {ProjectTemplatePayloadValidator.MaximumEntries} tasks and subtasks combined.");

        var statuses = await context.ProjectTaskStatuses.AsNoTracking()
            .Where(status => status.WorkspaceId == workspace && status.ProjectId == projectId)
            .OrderBy(status => status.SortKey).ThenBy(status => status.Id)
            .Select(status => new ProjectTemplateStatus(status.Name, status.Color, status.Category, status.IsDefault))
            .ToListAsync(ct);

        var keys = new Dictionary<Guid, string>();
        for (var index = 0; index < tasks.Count; index++)
            keys.Add(tasks[index].Id, (index + 1).ToString(CultureInfo.InvariantCulture));
        var ids = keys.Keys.ToArray();
        var labels = (await context.TaskLabels.AsNoTracking()
            .Where(link => link.WorkspaceId == workspace && ids.Contains(link.TaskId))
            .OrderBy(link => link.Label.NormalizedName).ThenBy(link => link.LabelId)
            .Select(link => new { link.TaskId, link.Label.Name }).ToListAsync(ct))
            .ToLookup(link => link.TaskId, link => link.Name);

        var capturedTasks = new List<ProjectTemplateTask>(tasks.Count);
        foreach (var task in tasks)
        {
            string? parent = null;
            if (task.ParentTaskId is { } parentId && !keys.TryGetValue(parentId, out parent))
                return Invalid<ProjectTemplatePayload>($"tasks[{capturedTasks.Count}].parentKey",
                    "Parent must be an active root task in the source project.");

            capturedTasks.Add(new(keys[task.Id], parent, task.Type, task.Title, task.Description,
                task.Priority, task.EstimatedMinutes, labels[task.Id].ToArray()));
        }

        var snapshot = new ProjectTemplatePayload(backlogSprintEnabled, statuses, capturedTasks);
        return ProjectTemplatePayloadValidator.Validate(ProjectTemplatePayloadValidator.SchemaVersion,
            JsonSerializer.SerializeToElement(snapshot, JsonSerializerOptions.Web));
    }

    private async Task<WorkItemResult<T>> MutateAsync<T>(
        Guid actor, Guid workspace, Guid templateId, long rowVersion, Func<ProjectTemplate, T> mutation, CancellationToken ct)
    {
        if (rowVersion <= 0)
            return Invalid<T>("rowVersion", "Row version must be positive.");

        await using var transaction = await WorkItemMutationLock.BeginAsync(context, workspace, ct);
        var access = await AuthorizeAsync(actor, workspace, ct);
        if (access != WorkItemResultStatus.Success)
            return new(access);

        var template = await context.ProjectTemplates.SingleOrDefaultAsync(item =>
            item.Id == templateId && (item.WorkspaceId == null || item.WorkspaceId == workspace), ct);
        if (template is null)
            return new(WorkItemResultStatus.NotFound);
        if (template.WorkspaceId is null)
            return new(WorkItemResultStatus.Forbidden);
        if (template.RowVersion != rowVersion)
            return new(WorkItemResultStatus.Conflict, CurrentRowVersion: template.RowVersion);

        var result = mutation(template);
        try
        {
            await context.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            return new(WorkItemResultStatus.Conflict);
        }

        return new(WorkItemResultStatus.Success, result);
    }

    private async Task<WorkItemResultStatus> AuthorizeAsync(Guid actor, Guid workspace, CancellationToken ct) =>
        (await authorization.AuthorizeAsync(actor, workspace, WorkspaceAction.ManageProjects, ct)).Status switch
        {
            WorkspaceAuthorizationStatus.Allowed => WorkItemResultStatus.Success,
            WorkspaceAuthorizationStatus.Forbidden => WorkItemResultStatus.Forbidden,
            _ => WorkItemResultStatus.NotFound
        };

    private static Dictionary<string, string[]> ValidateMetadata(
        FieldUpdate<string> name, FieldUpdate<string?> description)
    {
        var errors = name.IsSpecified
            ? new Dictionary<string, string[]>(WorkItemValidation.ProjectName(name.Value).Errors)
            : new Dictionary<string, string[]>();
        if (name.IsSpecified && name.Value?.Contains('\0') == true)
            errors["name"] = ["Name contains an invalid character."];
        if (description.IsSpecified && description.Value?.Contains('\0') == true)
            errors["description"] = ["Description contains an invalid character."];
        return errors;
    }

    private DateTimeOffset Now()
    {
        var now = clock.GetUtcNow();
        return now.AddTicks(-(now.Ticks % TimeSpan.TicksPerMicrosecond));
    }

    private static WorkItemResult<T> Invalid<T>(string field, string message) =>
        new(WorkItemResultStatus.Invalid, Errors: new Dictionary<string, string[]> { [field] = [message] });
}
