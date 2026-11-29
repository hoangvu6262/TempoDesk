namespace TempoDesk.Application.WorkItems;

public sealed record ExpectedStatus(Guid Id, long RowVersion);
public sealed record ChangeStatusDefault(ExpectedStatus Current, ExpectedStatus Candidate);
public sealed record DeleteProjectTaskStatus(
    long RowVersion, int ExpectedTaskCount, ExpectedStatus? Replacement, bool ConfirmCategoryChange);
public sealed record StatusDeleteImpact(int TaskCount, long RowVersion);

public interface IProjectTaskStatusService
{
    Task<WorkItemResult<IReadOnlyList<ProjectTaskStatusSummary>>> ListAsync(
        Guid actor, Guid workspace, Guid project, CancellationToken cancellationToken = default);
    Task<WorkItemResult<ProjectTaskStatusSummary>> CreateAsync(
        Guid actor, Guid workspace, Guid project, string? name, string? color, string? category,
        CancellationToken cancellationToken = default);
    Task<WorkItemResult<ProjectTaskStatusSummary>> UpdateAsync(
        Guid actor, Guid workspace, Guid project, Guid id, long version, string? name, string? color,
        CancellationToken cancellationToken = default);
    Task<WorkItemResult<IReadOnlyList<ProjectTaskStatusSummary>>> ReorderAsync(
        Guid actor, Guid workspace, Guid project, IReadOnlyList<ExpectedStatus> order,
        CancellationToken cancellationToken = default);
    Task<WorkItemResult<ProjectTaskStatusSummary>> SetDefaultAsync(
        Guid actor, Guid workspace, Guid project, ChangeStatusDefault change,
        CancellationToken cancellationToken = default);
    Task<WorkItemResult<StatusDeleteImpact>> DeleteImpactAsync(
        Guid actor, Guid workspace, Guid project, Guid id, CancellationToken cancellationToken = default);
    Task<WorkItemResult<object>> DeleteAsync(
        Guid actor, Guid workspace, Guid project, Guid id, DeleteProjectTaskStatus request,
        CancellationToken cancellationToken = default);
}
