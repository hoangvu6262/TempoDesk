using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TempoDesk.Application.WorkItems;
using TempoDesk.Application.Workspaces;
using TempoDesk.Infrastructure.Identity;
using TempoDesk.Infrastructure.WorkItems.Persistence;

namespace TempoDesk.Infrastructure.WorkItems;

internal sealed class ProjectTemplateCloner(
    TempoDeskIdentityDbContext context,
    IWorkspaceAuthorizationService authorization,
    IProjectTemplateReader templates,
    TimeProvider clock) : IProjectTemplateCloner
{
    public async Task<WorkItemResult<ProjectSummary>> CreateAsync(
        Guid actor, Guid workspace, CreateProjectFromTemplate request, CancellationToken ct = default)
    {
        var validation = ProjectCreation.Validate(request.Name, request.Description, request.Key);
        var errors = validation.Errors is null ? new Dictionary<string, string[]>() : new(validation.Errors);
        if (request.TemplateId == Guid.Empty)
            errors["templateId"] = ["Select a template."];
        if (request.RequestId == Guid.Empty)
            errors["requestId"] = ["A nonempty request ID is required."];
        if (errors.Count > 0)
            return new(WorkItemResultStatus.Invalid, Errors: errors);

        await using var transaction = await WorkItemMutationLock.BeginAsync(context, workspace, ct);
        var access = await authorization.AuthorizeAsync(actor, workspace, WorkspaceAction.ManageProjects, ct);
        if (access.Status != WorkspaceAuthorizationStatus.Allowed)
            return new(access.Status == WorkspaceAuthorizationStatus.Forbidden
                ? WorkItemResultStatus.Forbidden : WorkItemResultStatus.NotFound);

        var input = validation.Value!;
        var fingerprint = Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(
            new { request.TemplateId, input.Name, input.Description, input.Key })));
        var receipt = await context.ProjectTemplateRequests.AsNoTracking().SingleOrDefaultAsync(item =>
            item.WorkspaceId == workspace && item.ActorUserId == actor && item.RequestId == request.RequestId, ct);
        if (receipt is not null)
        {
            using var response = receipt.Response;
            return receipt.Fingerprint == fingerprint
                ? new(WorkItemResultStatus.Success, response.Deserialize<ProjectSummary>())
                : new(WorkItemResultStatus.Conflict);
        }

        var template = await templates.GetAsync(actor, workspace, request.TemplateId, ct);
        if (template.Status != WorkItemResultStatus.Success)
            return new(template.Status, Errors: template.Errors);

        var key = await ProjectCreation.AllocateKeyAsync(context, workspace, input, ct);
        if (key.Status != WorkItemResultStatus.Success)
            return new(key.Status, Errors: key.Errors);

        var payload = template.Value!.Payload;
        var now = clock.GetUtcNow();
        now = now.AddTicks(-(now.Ticks % TimeSpan.TicksPerMicrosecond));
        var project = new Project
        {
            Id = Guid.NewGuid(), WorkspaceId = workspace, Key = key.Value!, Name = input.Name,
            Description = input.Description, BacklogSprintEnabled = payload.BacklogSprintEnabled,
            CreatedAt = now, UpdatedAt = now, LastTaskNumber = payload.Tasks.Count
        };
        context.Projects.Add(project);
        var statuses = payload.Statuses.Select((status, index) => new ProjectTaskStatus
        {
            Id = Guid.NewGuid(), WorkspaceId = workspace, ProjectId = project.Id,
            Name = status.Name, NormalizedName = status.Name.ToUpperInvariant(), Color = status.Color,
            Category = status.Category, SortKey = index, IsDefault = status.IsDefault,
            CreatedAt = now, UpdatedAt = now
        }).ToArray();
        context.ProjectTaskStatuses.AddRange(statuses);
        var statusId = statuses.Single(status => status.IsDefault).Id;
        await AddTasksAsync(actor, project, payload.Tasks, statusId, now, ct);

        var summary = ProjectCreation.ToSummary(project);
        using var savedResponse = JsonSerializer.SerializeToDocument(summary);
        var requestReceipt = new ProjectTemplateRequest
        {
            WorkspaceId = workspace, ActorUserId = actor, RequestId = request.RequestId,
            Fingerprint = fingerprint, Response = savedResponse
        };
        context.ProjectTemplateRequests.Add(requestReceipt);
        await context.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        context.Entry(requestReceipt).State = EntityState.Detached;
        return new(WorkItemResultStatus.Success, summary);
    }

    private async Task AddTasksAsync(Guid actor, Project project, IReadOnlyList<ProjectTemplateTask> tasks,
        Guid statusId, DateTimeOffset now, CancellationToken ct)
    {
        var workspace = project.WorkspaceId;
        var names = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var task in tasks)
        {
            foreach (var name in task.Labels)
            {
                var normalized = WorkItemValidation.Label(name);
                names.TryAdd(normalized.NormalizedValue!, normalized.Value!);
            }
        }
        var labels = (await WorkspaceLabels.ResolveAsync(context, workspace, names, now, ct))
            .ToDictionary(label => label.NormalizedName, label => label.Id, StringComparer.Ordinal);
        var ids = tasks.ToDictionary(task => task.Key, _ => Guid.NewGuid(), StringComparer.Ordinal);

        for (var index = 0; index < tasks.Count; index++)
        {
            var task = tasks[index];
            var taskId = ids[task.Key];
            var clone = new WorkTask
            {
                Id = taskId, WorkspaceId = workspace, ProjectId = project.Id, StatusId = statusId,
                ParentTaskId = task.ParentKey is { } parent ? ids[parent] : null, Number = index + 1,
                Type = task.Type, Title = task.Title, Description = task.Description, Priority = task.Priority,
                EstimatedMinutes = task.EstimatedMinutes, SortKey = (index + 1) * 1000m, CreatedByUserId = actor,
                CreatedAt = now, UpdatedAt = now
            };
            foreach (var name in task.Labels)
            {
                clone.TaskLabels.Add(new TaskLabel
                {
                    WorkspaceId = workspace, TaskId = taskId, LabelId = labels[name.ToUpperInvariant()]
                });
            }
            context.Tasks.Add(clone);
        }
    }
}
