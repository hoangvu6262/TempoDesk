namespace TempoDesk.Application.WorkItems;

public interface IProjectSprintService
{
    Task<WorkItemResult<IReadOnlyList<SprintSummary>>> ListAsync(
        Guid actor, Guid workspace, Guid project, CancellationToken cancellationToken = default);

    Task<WorkItemResult<SprintSummary>> CreateAsync(
        Guid actor, Guid workspace, Guid project, SprintDraft draft, CancellationToken cancellationToken = default);

    Task<WorkItemResult<SprintSummary>> UpdateAsync(
        Guid actor, Guid workspace, Guid project, Guid sprintId, long rowVersion,
        SprintDraft draft, CancellationToken cancellationToken = default);

    Task<WorkItemResult<SprintSummary>> StartAsync(
        Guid actor, Guid workspace, Guid project, Guid sprintId, long rowVersion,
        CancellationToken cancellationToken = default);

    Task<WorkItemResult<SprintSummary>> DeleteAsync(
        Guid actor, Guid workspace, Guid project, Guid sprintId, long rowVersion,
        CancellationToken cancellationToken = default);

    Task<WorkItemResult<SprintCompletionPreview>> PreviewAsync(
        Guid actor, Guid workspace, Guid project, Guid sprintId, CancellationToken cancellationToken = default);

    Task<WorkItemResult<SprintSummary>> CompleteAsync(
        Guid actor, Guid workspace, Guid project, Guid sprintId, long rowVersion,
        string completionToken, Guid? destinationSprintId, CancellationToken cancellationToken = default);

    Task<WorkItemResult<IReadOnlyList<SprintTaskSnapshot>>> SnapshotAsync(
        Guid actor, Guid workspace, Guid project, Guid sprintId, CancellationToken cancellationToken = default);

    Task<WorkItemResult<TaskSummary>> MoveTaskAsync(
        Guid actor, Guid workspace, Guid project, Guid taskId, long rowVersion,
        Guid? destinationSprintId, CancellationToken cancellationToken = default);
}
