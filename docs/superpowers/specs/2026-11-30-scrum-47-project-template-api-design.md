# SCRUM-47 — Project template API and transactional cloning

SCRUM-47 exposes the SCRUM-46 catalog through the API, saves project snapshots as private workspace templates, and creates independent projects from a template. The existing blank-project flow remains available. SCRUM-48 consumes these APIs for the template picker and management screens.

## API and authorization

Use authenticated workspace-scoped controllers and the existing work-item response conventions. All paths below start with `/api/workspaces/{workspaceId}`.

- `GET /project-templates` lists system templates and private templates in the route workspace. `GET /project-templates/{templateId}` returns metadata and the validated typed preview. Both use the SCRUM-46 reader and allow Owner, Admin, Member and Viewer.
- `POST /project-templates/from-project` accepts `projectId`, `name` and optional `description`. It creates a private template owned by the route workspace and records the authenticated creator. Return `201` with the preview and template location.
- `PATCH /project-templates/{templateId}` accepts a positive `rowVersion` and one or both of `name` and `description`. An omitted field keeps its value. Explicit null clears the description. Return the updated metadata and increment the row version for a material change.
- `DELETE /project-templates/{templateId}` requires a positive `rowVersion` in the request body and returns `204` on success.
- `POST /projects/from-template` accepts `templateId`, a nonempty UUID `requestId`, `name`, optional `description` and optional `key`. Return `201` with the project response and project location on initial creation and successful replay.

All four mutation routes require Owner or Admin in the route workspace through the existing management permission. Check authorization inside the workspace transaction. The source project must be active and in the route workspace. The source template must be system-owned or private to that workspace. Return `404` for missing membership, missing templates, foreign private templates, and unavailable source projects. Return `403` for insufficient roles and attempted system-template edits or deletions. Return field errors with `400` for invalid input or payload, and `409` for stale row versions or request ID conflicts. The route workspace and authenticated actor determine ownership and request scope.

## Save and manage a snapshot

Acquire the workspace work-item lock, authorize the actor, and load only the portable source data. Save status names, colors, categories, default and board order. Take non-deleted tasks and subtasks with their types, titles, descriptions, priorities, estimates and label names. Sort statuses by sort key then ID. Sort tasks by sort key then ID so their relative root order and each parent's child order remain stable. Assign template-local keys from the ordered task list and map parent references to those keys. Read at most 201 task rows before loading labels so an oversized source can fail without materializing its remaining task data.

Serialize the snapshot to the SCRUM-46 version-1 contract and validate it before inserting. Inconsistent references or invalid snapshot fields produce field errors. The snapshot excludes assignees, dates, source status assignments, sprint records and assignments, comments, activities, time entries and integration data. Template edits affect metadata alone. A successful clone has its own records and no dependency on the template's continued existence.

## Create an independent project

Under the same workspace lock and transaction, authorize the destination, check the request receipt, and resolve and validate the source template before allocating records. Reuse the existing project name and key validation and key allocation rules for blank and template-based creation. The caller supplies new project metadata.

Allocate fresh IDs for the project, its statuses and all work items. Rebuild statuses in snapshot order and put each task in the copied default `todo` status with `SprintId = null`. Allocate task numbers in payload order and set the project counter to the highest allocated number. Build the key-to-ID map before attaching parent references so a child may appear before its parent in the payload. Keep ordering within roots and within each set of siblings. Use the authenticated actor as creator and new timestamps. Source history remains on the source project.

Resolve label names using the existing workspace normalization and uniqueness rules. Reuse matching destination labels and create missing ones inside the clone transaction. Use fresh task-label associations. Persist the project, statuses, tasks, labels, associations and request receipt as one atomic operation.

Persist and expose `backlogSprintEnabled` on the project. Backfill existing projects and default blank creation to true to preserve their current capabilities. Clones use the snapshot value, and subsequent snapshots capture the stored setting. Sprint Scrum has the flag enabled and starts with zero sprint rows. SCRUM-48 consumes the project setting in the web UI.

## Idempotency and rollback

Store a durable receipt keyed by workspace, actor and request ID, with a database uniqueness constraint. Store a fingerprint of the normalized creation input (template ID, name, description and key) and the immutable successful project response. Compare the request fingerprint after authorization and before querying the template or allocating a project key. A replay with the same fingerprint returns the original response and location even if the project was renamed or the template was deleted. A different fingerprint with the same receipt key returns conflict. Distinct actors or workspaces have independent keys.

The existing workspace row lock serializes same-workspace creation across application instances. Write the receipt in the same transaction as the clone. A failure leaves no partial project, new labels, or receipt, so retrying the key can succeed. Retain receipts without a foreign key to the source template.

## Verification

- Test the authenticated HTTP contract, status codes, visibility, metadata edits with row versions and independent idempotency using the existing API test patterns.
- On PostgreSQL, clone all three system templates and a private snapshot containing custom statuses, task/subtask order, label variants, priority and estimates. Assert fresh IDs and mappings, one matching destination label, default status, backlog membership and no sprint rows. Verify excluded source data remains only on the source, and template edit/delete leaves the clone intact.
- Run concurrent requests through separate database contexts. Assert the same request produces one project and equivalent responses, a changed payload yields conflict, and replay after template deletion returns the saved response.
- Inject a database failure during task or association insertion. Verify the project, statuses, task records, newly inserted labels and receipt all roll back, then retry successfully with the same request ID.
- Exercise Owner/Admin, Member/Viewer, nonmembers and actors with membership in two workspaces. Verify the blank-project flow and migrations on clean and populated PostgreSQL.
