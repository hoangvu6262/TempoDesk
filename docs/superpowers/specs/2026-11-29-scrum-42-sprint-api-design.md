# SCRUM-42 sprint lifecycle API

Store project-scoped sprints with planned dates, UTC lifecycle timestamps, actor metadata and a row version. A null task sprint means backlog. The database scopes task assignments to their workspace and project and allows one active sprint per project.

Owner and Admin manage sprint lifecycle. Member can move top-level tasks into and out of draft or active sprints. Viewer can read the sprint list and completion history. Archived projects retain read access to sprint history.

Use the existing workspace transaction lock for sprint and task mutations. Require a row version for lifecycle mutations and task moves. A completion preview returns a token derived from the sprint version and the task and status versions it covers. Completion recalculates the token under the lock and rejects stale requests.

A completion records the visible tasks and their statuses in an immutable snapshot. Move unfinished trees to backlog or a same-project draft without changing task statuses. Reject a completed parent with an unfinished live child. Keep soft-deleted children with their parent during moves. Return the recorded snapshot independently from live status data.

Implement PostgreSQL migration and mappings, application contracts, API endpoints and task membership integration. Verify concurrency, stale requests, snapshot stability, archive access and workspace roles with PostgreSQL integration tests.

## HTTP contract

All paths below start with `/api/workspaces/{workspaceId}/projects/{projectId}`.

- `GET /sprints` lists sprint metadata, including row versions, for the project.
- `POST /sprints` creates a draft. `PUT /sprints/{sprintId}` replaces draft metadata. Both accept `name`, `goal`, `startDate` and `endDate`. Planned dates use `YYYY-MM-DD`.
- `POST /sprints/{sprintId}/start` starts a draft. `DELETE /sprints/{sprintId}` removes an empty draft.
- `GET /sprints/{sprintId}/completion-preview` returns `rowVersion`, `completionToken`, and IDs of blocking parents. `finishedCount` and `unfinishedCount` reflect current task statuses. `carriedCount` includes all visible members of unfinished trees, even finished subtasks. `doneCount` excludes carried items.
- `POST /sprints/{sprintId}/complete` accepts the preview's `completionToken` and an explicit `destinationSprintId`. Use null to carry unfinished trees back to backlog.
- `GET /sprints/{sprintId}/snapshot` returns the archived work items and status values recorded at completion. The snapshot identifies carried items and their destination.
- `PUT /tasks/{taskId}/sprint` assigns a top-level task and its children. Send an explicit `destinationSprintId` or null for backlog. Task responses expose `sprintId`.
- `POST /tasks` accepts an optional `sprintId` for a new top-level task. The sprint must be a draft or active sprint in the same project. Subtasks inherit their parent's sprint. Creation and allocation take place in the same transaction.

For update, start, complete, delete and move, send the sprint or task row version as a quoted `If-Match` value. A stale version or completion token returns HTTP 409. Validation errors include the invalid field. Completed sprints and their allocations are read-only. Current task metadata and status configuration can evolve independently of the recorded snapshot.
