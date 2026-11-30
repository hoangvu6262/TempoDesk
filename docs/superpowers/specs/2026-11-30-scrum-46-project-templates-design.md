# SCRUM-46 — Project template schema and system templates

SCRUM-46 provides versioned project snapshots, a reusable payload validator, and a workspace-scoped backend service for listing and previewing templates. It builds on the single-board status model from SCRUM-45. SCRUM-47 owns HTTP endpoints, workspace template mutations, and project creation from a template. SCRUM-48 owns the preview UI.

## Storage and system templates

Add `public.project_templates` through a new SQL-first migration and map it in the existing EF context. Store `id`, `name`, nullable `description`, `kind` (`system` or `workspace`), `schema_version`, nullable `workspace_id` and `created_by_user_id`, `created_at`, `updated_at`, `row_version`, and a `jsonb` payload. Use foreign keys to workspaces and users. A workspace template requires both ownership and a creator. Both are null for a system template. Enforce this pairing, a nonblank name, a positive schema and row version, and an object-shaped payload in PostgreSQL. Start row versions at 1 and map the field as an EF concurrency token. Index the workspace-scoped catalog lookup. Use a database guard so the runtime role can write workspace rows in future tickets while only the migration owner can insert, update, or delete system rows or turn a workspace row into a system row.

The migration seeds exactly three version-1 system templates with fixed IDs, metadata, timestamps, and payloads. All three use the SCRUM-45 defaults in order: **To do** (`gray`, `todo`, default), **In progress** (`blue`, `in_progress`), and **Done** (`green`, `done`).

- **Simple Kanban** starts with an empty task list and backlog/sprint disabled.
- **Sprint Scrum** starts with an empty task list and backlog/sprint enabled in the snapshot. The payload contains no sprint records. SCRUM-47 will apply the setting when creating a project. The user creates the first sprint.
- **Work Checklist** has backlog/sprint disabled. It includes one root task, **Prepare the work**, with two ordered subtasks, **Gather requirements** and **Review the checklist**.

The migration adds the catalog without rewriting existing project, status, task, or sprint rows.

## Version 1 payload and validation

The typed payload contains the backlog/sprint flag, an ordered array of statuses, and an ordered array of tasks. Array position is the source of order. The task array preserves the relative order of roots and of children under each parent. A status includes its name, color, category, and default flag. A task contains a template-local key, optional parent key, work-item type, title, optional description, priority, optional estimate in minutes, and label names. The snapshot carries portable structure. SCRUM-47 will create fresh IDs, resolve label names in the destination workspace, and place cloned tasks in the default status and backlog. Source task IDs, status assignments, assignees, dates, sprint assignments, comments, activity, time entries, and integration data are excluded from version 1.

A validator in Application takes the schema version and payload and returns field-level errors using the existing work-item result convention. It rejects unsupported versions, missing or malformed fields, and a compact UTF-8 JSON payload larger than 1 MiB. It also checks these rules:

- Status names follow SCRUM-45 length and normalization rules and are unique after normalization. Colors and categories use the existing allowed values. There must be at least one `todo`, `in_progress`, and `done` column, and exactly one default in `todo`.
- The task list may be empty and can contain at most 200 entries, counting roots and subtasks together. Each task has a unique, nonblank local key. A parent key must identify a distinct root in the same payload. Reject dangling references, self-parenting, cycles, and nesting beyond one level. Roots use valid root work-item types and children use `subtask`.
- Task titles, priority, and label names follow current work-item validation. Compare label names using the existing trim and case normalization rules. Reject duplicate normalized labels on a task and allow different tasks to reuse the same label. An estimate is either null or a positive integer number of minutes.

Use field paths such as `statuses[1].category` and `tasks[3].parentKey`. Report the entry-count limit at `tasks` and the byte-size limit at `payload`. The same validator checks stored payloads when building a preview and serves as the pre-write and pre-clone validation boundary for SCRUM-47. The three SQL seed payloads are fixed repository fixtures and are checked against this validator by migration tests.

## Catalog and preview

Add an Application read contract with list and get operations taking the actor and target workspace. Infrastructure uses `ViewWorkItems` authorization and filters the database query to system templates or templates owned by that workspace. Owner, Admin, Member, and Viewer can read within a workspace they can access. A missing ID and a foreign template ID both return `NotFound`. A caller with membership in multiple workspaces still sees only the private templates belonging to the workspace passed to the operation.

List returns metadata ordered by kind (system first), name, and ID. Get returns metadata and the validated, typed preview with column order, backlog/sprint setting, and the task hierarchy represented by parent keys. Use an `Invalid` result with field-level errors if the stored version or payload cannot be previewed. Both operations use read-only queries and existing workspace authorization failure semantics.

## Verification

- Unit test the validator with valid and invalid payloads. Cover unknown category, missing category, invalid default count or category, bad ordering input shape, duplicate keys, invalid parents and nesting, invalid labels, priorities and estimates, unsupported versions, the 200 versus 201 boundary with both roots and subtasks, and the 1 MiB limit.
- Run all migrations on clean PostgreSQL and separately apply the new migration over the preceding schema with existing projects, statuses, tasks, and sprints. Confirm existing rows retain their values and both installations contain the same three seed records and payloads.
- Preview all three seeds through the read service. Verify the exact status order, Scrum's flag with no sprint records, and Checklist's parent keys and child order. Exercise the runtime role against the database guard for system inserts, updates, deletes, and reclassification.
- Exercise list and get with two workspaces, authorized members including a Viewer, an actor with membership in both workspaces, and a non-member. Confirm that cross-workspace lookup returns the same result as a missing template. Use an isolated database fixture for seed assertions so shared test cleanup cannot remove the catalog under test.
