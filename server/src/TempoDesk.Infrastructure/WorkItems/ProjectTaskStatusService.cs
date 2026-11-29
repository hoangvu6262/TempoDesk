using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TempoDesk.Application.WorkItems;
using TempoDesk.Application.Workspaces;
using TempoDesk.Infrastructure.Identity;
using TempoDesk.Infrastructure.WorkItems.Persistence;

namespace TempoDesk.Infrastructure.WorkItems;

internal sealed class ProjectTaskStatusService(
    TempoDeskIdentityDbContext context,
    IWorkspaceAuthorizationService authorization,
    TimeProvider timeProvider) : IProjectTaskStatusService
{
    private static readonly HashSet<string> Colors = ["gray", "blue", "green", "purple", "orange", "red"];

    public async Task<WorkItemResult<IReadOnlyList<ProjectTaskStatusSummary>>> ListAsync(
        Guid actor, Guid workspace, Guid project, CancellationToken cancellationToken = default)
    {
        var access = await AccessAsync(actor, workspace, project, WorkspaceAction.ViewWorkItems, cancellationToken);
        if (access != WorkItemResultStatus.Success)
            return new(access);

        var statuses = await Statuses(workspace, project).AsNoTracking()
            .OrderBy(status => status.SortKey).ThenBy(status => status.Id).ToListAsync(cancellationToken);
        return new(WorkItemResultStatus.Success, statuses.Select(status => status.ToSummary()).ToArray());
    }

    public Task<WorkItemResult<ProjectTaskStatusSummary>> CreateAsync(
        Guid actor, Guid workspace, Guid project, string? name, string? color, string? category,
        CancellationToken cancellationToken = default) =>
        MutateAsync(actor, workspace, project, async () =>
        {
            if (category is not (WorkItemStatusValues.Todo or WorkItemStatusValues.InProgress or WorkItemStatusValues.Done))
                return Invalid<ProjectTaskStatusSummary>("category", "Category is invalid.");
            name = name?.Trim();
            var error = await ValidateMetadataAsync(workspace, project, null, name, color, cancellationToken);
            if (error is not null)
                return error;

            var last = await Statuses(workspace, project).MaxAsync(status => (decimal?)status.SortKey, cancellationToken);
            var now = timeProvider.GetUtcNow();
            var status = new ProjectTaskStatus
            {
                Id = Guid.NewGuid(), WorkspaceId = workspace, ProjectId = project,
                Name = name!, NormalizedName = name!.ToUpperInvariant(), Color = color!,
                Category = category, SortKey = (last ?? -1m) + 1m, CreatedAt = now, UpdatedAt = now
            };
            context.ProjectTaskStatuses.Add(status);
            return Success(status.ToSummary());
        }, cancellationToken);

    public Task<WorkItemResult<ProjectTaskStatusSummary>> UpdateAsync(
        Guid actor, Guid workspace, Guid project, Guid id, long version, string? name, string? color,
        CancellationToken cancellationToken = default) =>
        MutateAsync(actor, workspace, project, async () =>
        {
            var status = await FindAsync(workspace, project, id, cancellationToken);
            if (status is null)
                return new(WorkItemResultStatus.NotFound);
            if (status.RowVersion != version)
                return Conflict<ProjectTaskStatusSummary>(status);
            name = name?.Trim();
            var error = await ValidateMetadataAsync(workspace, project, id, name, color, cancellationToken);
            if (error is not null)
                return error;
            if (status.Name != name || status.Color != color)
            {
                status.Name = name!;
                status.NormalizedName = name!.ToUpperInvariant();
                status.Color = color!;
                Touch(status);
            }
            return Success(status.ToSummary());
        }, cancellationToken);

    public Task<WorkItemResult<IReadOnlyList<ProjectTaskStatusSummary>>> ReorderAsync(
        Guid actor, Guid workspace, Guid project, IReadOnlyList<ExpectedStatus> order,
        CancellationToken cancellationToken = default) =>
        MutateAsync<IReadOnlyList<ProjectTaskStatusSummary>>(actor, workspace, project, async () =>
        {
            var statuses = await Statuses(workspace, project).ToDictionaryAsync(status => status.Id, cancellationToken);
            if (statuses.Count != order.Count || order.Select(item => item.Id).Distinct().Count() != order.Count ||
                order.Any(item => !statuses.TryGetValue(item.Id, out var status) || status.RowVersion != item.RowVersion))
                return new(WorkItemResultStatus.Conflict);
            var reordered = order.Select(item => statuses[item.Id]).ToArray();
            for (var index = 0; index < reordered.Length; index++)
            {
                if (reordered[index].SortKey == index)
                    continue;
                reordered[index].SortKey = index;
                Touch(reordered[index]);
            }
            return new(WorkItemResultStatus.Success, reordered.Select(status => status.ToSummary()).ToArray());
        }, cancellationToken);

    public Task<WorkItemResult<ProjectTaskStatusSummary>> SetDefaultAsync(
        Guid actor, Guid workspace, Guid project, ChangeStatusDefault change,
        CancellationToken cancellationToken = default) =>
        MutateAsync(actor, workspace, project, async () =>
        {
            var current = await Statuses(workspace, project).SingleAsync(status => status.IsDefault, cancellationToken);
            if (current.Id != change.Current.Id || current.RowVersion != change.Current.RowVersion)
                return Conflict<ProjectTaskStatusSummary>(current);
            var candidate = await FindAsync(workspace, project, change.Candidate.Id, cancellationToken);
            if (candidate is null || candidate.Category != WorkItemStatusValues.Todo)
                return Invalid<ProjectTaskStatusSummary>("candidate", "Select a To do status in this project.");
            if (candidate.RowVersion != change.Candidate.RowVersion)
                return Conflict<ProjectTaskStatusSummary>(candidate);
            if (candidate.Id != current.Id)
                await ReplaceDefaultAsync(current, candidate, cancellationToken);
            return Success(candidate.ToSummary());
        }, cancellationToken);

    public async Task<WorkItemResult<StatusDeleteImpact>> DeleteImpactAsync(
        Guid actor, Guid workspace, Guid project, Guid id, CancellationToken cancellationToken = default)
    {
        var access = await AccessAsync(actor, workspace, project, WorkspaceAction.ManageProjects, cancellationToken);
        if (access != WorkItemResultStatus.Success)
            return new(access);
        var impact = await Statuses(workspace, project).AsNoTracking()
            .Where(status => status.Id == id)
            .Select(status => new StatusDeleteImpact(
                context.Tasks.IgnoreQueryFilters().Count(task =>
                    task.WorkspaceId == workspace && task.ProjectId == project && task.StatusId == status.Id),
                status.RowVersion))
            .SingleOrDefaultAsync(cancellationToken);
        return impact is null ? new(WorkItemResultStatus.NotFound) : Success(impact);
    }

    public Task<WorkItemResult<object>> DeleteAsync(
        Guid actor, Guid workspace, Guid project, Guid id, DeleteProjectTaskStatus request,
        CancellationToken cancellationToken = default) =>
        MutateAsync<object>(actor, workspace, project, async () =>
        {
            var source = await FindAsync(workspace, project, id, cancellationToken);
            if (source is null)
                return new(WorkItemResultStatus.NotFound);
            if (source.RowVersion != request.RowVersion)
                return Conflict<object>(source);
            if (!await Statuses(workspace, project).AnyAsync(
                    status => status.Id != id && status.Category == source.Category, cancellationToken))
                return Invalid<object>("category", "Keep at least one status in each category.");
            var tasks = context.Tasks.IgnoreQueryFilters()
                .Where(task => task.WorkspaceId == workspace && task.ProjectId == project);
            var affected = await tasks.Where(task => task.StatusId == id)
                .OrderBy(task => task.SortKey).ThenBy(task => task.Id).ToListAsync(cancellationToken);
            if (affected.Count != request.ExpectedTaskCount)
                return Conflict<object>(source);
            if (request.Replacement is null)
            {
                if (affected.Count != 0 || source.IsDefault)
                    return Invalid<object>("replacement", "Select a replacement status.");
            }
            else
            {
                var replacement = await FindAsync(workspace, project, request.Replacement.Id, cancellationToken);
                if (replacement is null || replacement.Id == id ||
                    (source.IsDefault && replacement.Category != WorkItemStatusValues.Todo))
                    return Invalid<object>("replacement", "Select an eligible replacement status in this project.");
                if (replacement.RowVersion != request.Replacement.RowVersion)
                    return Conflict<object>(replacement);
                if (source.Category != replacement.Category && !request.ConfirmCategoryChange)
                    return Invalid<object>("confirmCategoryChange", "Confirm that the status category will change.");

                if (source.IsDefault)
                    await ReplaceDefaultAsync(source, replacement, cancellationToken);
                var sortKey = await tasks.Where(task => task.StatusId == replacement.Id && task.ParentTaskId == null)
                    .MaxAsync(task => (decimal?)task.SortKey, cancellationToken) ?? 0m;
                var now = timeProvider.GetUtcNow();
                foreach (var task in affected)
                {
                    task.StatusId = replacement.Id;
                    if (task.ParentTaskId is null)
                        task.SortKey = sortKey += 1000m;
                    context.TaskActivityLogs.Add(new TaskActivityLog
                    {
                        Id = Guid.NewGuid(), WorkspaceId = workspace, TaskId = task.Id,
                        ActorUserId = actor, EventType = TaskActivityTypes.Updated, CreatedAt = now,
                        Details = JsonSerializer.SerializeToDocument(new
                        {
                            changes = new { status = new { from = source.ActivityValue(), to = replacement.ActivityValue() } }
                        })
                    });
                }
                await context.SaveChangesAsync(cancellationToken);
            }
            context.ProjectTaskStatuses.Remove(source);
            return new(WorkItemResultStatus.Success);
        }, cancellationToken);

    private async Task<WorkItemResult<T>> MutateAsync<T>(
        Guid actor, Guid workspace, Guid project, Func<Task<WorkItemResult<T>>> action,
        CancellationToken cancellationToken)
    {
        await using var transaction = await WorkItemMutationLock.BeginAsync(context, workspace, cancellationToken);
        var access = await AccessAsync(actor, workspace, project, WorkspaceAction.ManageProjects, cancellationToken);
        if (access != WorkItemResultStatus.Success)
            return new(access);
        var result = await action();
        if (result.Status == WorkItemResultStatus.Success)
        {
            await context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }
        return result;
    }

    private async Task<WorkItemResultStatus> AccessAsync(Guid actor, Guid workspace, Guid project,
        WorkspaceAction action, CancellationToken cancellationToken)
    {
        var access = await authorization.AuthorizeAsync(actor, workspace, action, cancellationToken);
        if (access.Status == WorkspaceAuthorizationStatus.Forbidden)
            return WorkItemResultStatus.Forbidden;
        return access.Status == WorkspaceAuthorizationStatus.Allowed &&
            await context.Projects.AnyAsync(item => item.Id == project && item.WorkspaceId == workspace &&
                item.ArchivedAt == null, cancellationToken)
            ? WorkItemResultStatus.Success
            : WorkItemResultStatus.NotFound;
    }

    private async Task<WorkItemResult<ProjectTaskStatusSummary>?> ValidateMetadataAsync(
        Guid workspace, Guid project, Guid? id, string? name, string? color, CancellationToken cancellationToken)
    {
        if (string.IsNullOrEmpty(name) || name.Length > 100 || name.Contains('\0'))
            return Invalid<ProjectTaskStatusSummary>("name", "Name must contain 1 to 100 characters.");
        if (color is null || !Colors.Contains(color))
            return Invalid<ProjectTaskStatusSummary>("color", "Color is invalid.");
        var normalized = name.ToUpperInvariant();
        return await Statuses(workspace, project).AnyAsync(
            status => status.Id != id && status.NormalizedName == normalized, cancellationToken)
            ? Invalid<ProjectTaskStatusSummary>("name", "A status with this name already exists.")
            : null;
    }

    private async Task ReplaceDefaultAsync(ProjectTaskStatus current, ProjectTaskStatus replacement,
        CancellationToken cancellationToken)
    {
        current.IsDefault = false;
        Touch(current);
        await context.SaveChangesAsync(cancellationToken);
        replacement.IsDefault = true;
        Touch(replacement);
    }

    private void Touch(ProjectTaskStatus status)
    {
        status.RowVersion++;
        status.UpdatedAt = timeProvider.GetUtcNow();
    }

    private IQueryable<ProjectTaskStatus> Statuses(Guid workspace, Guid project) =>
        context.ProjectTaskStatuses.Where(status => status.WorkspaceId == workspace && status.ProjectId == project);

    private Task<ProjectTaskStatus?> FindAsync(Guid workspace, Guid project, Guid id, CancellationToken cancellationToken) =>
        Statuses(workspace, project).SingleOrDefaultAsync(status => status.Id == id, cancellationToken);

    private static WorkItemResult<T> Success<T>(T value) => new(WorkItemResultStatus.Success, value);
    private static WorkItemResult<T> Conflict<T>(ProjectTaskStatus status) =>
        new(WorkItemResultStatus.Conflict, CurrentRowVersion: status.RowVersion);
    private static WorkItemResult<T> Invalid<T>(string field, string message) =>
        new(WorkItemResultStatus.Invalid, Errors: new Dictionary<string, string[]> { [field] = [message] });
}
