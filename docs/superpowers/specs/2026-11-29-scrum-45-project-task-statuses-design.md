# SCRUM-45 — Custom project task statuses

## Scope

MVP-R1 projects have one Board, with one column per status. Owner and Admin
manage statuses. Member can move and edit tasks using the existing task
permissions. Viewer can read the Board and its status configuration.
SCRUM-42 will use the status ID, name, and category when taking sprint
snapshots.

## Data and migration

- Add `project_task_statuses` with ID, workspace ID, project ID, name,
  normalized name, color, category, sort key, default flag, UTC creation and
  update timestamps, and a positive row version. Status IDs remain stable
  through metadata edits and reorder.
- Require a trimmed name of 1–100 characters, case-insensitive uniqueness
  within the project, an allowed color token, and one of the categories
  `todo`, `in_progress`, or `done`. Category is immutable after creation.
- Require at least one status per category and exactly one default, which must
  be in `todo`. PostgreSQL enforces the category, default category, scoped
  uniqueness, and maximum of one default. The mutation service enforces the
  minimum counts under the existing work-item transaction lock.
- Add nullable `tasks.status_id`, seed To do, In progress, and Done in that
  order for every existing project, and map all tasks by project and legacy
  status. Include archived projects, subtasks, and soft-deleted tasks. Make
  To do the default and preserve task IDs, row versions, and sort keys.
- Abort the migration if any task lacks a mapping. Apply the composite
  workspace/project/status foreign key and `NOT NULL`, switch the task
  status/order index to `status_id`, and drop the legacy status column in the
  same migration. Release the migrator, API, and web client together because the
  previous API depends on the removed column.
- Seed the same three statuses when a project is created, in the project
  creation transaction. Task creation without an explicit status uses the
  current project default.

## API and concurrency

- Add project-scoped status API operations for listing columns in order,
  creating, updating name/color, reordering, setting the default, previewing
  delete impact, and deleting. Task reads return status ID, name, color,
  category, and column order. Task updates and Board moves use status IDs
  within the task's project. My Work uses category for completion grouping.
- Use the existing work-item transaction lock for status and task mutations so
  changes to status configuration, task references, and project archive are
  serialized with one another. Check workspace membership, role, project scope,
  and archive state inside mutation transactions. Follow existing work-item
  conventions for forbidden and unavailable resources.
- Use row versions for edits and deletes. Reorder submits the complete ordered
  list and observed row versions, so an intervening create, delete, or reorder
  produces a conflict. Setting a default checks both the observed current
  default and the candidate under the lock, and increments the versions of
  changed statuses. A second concurrent request based on the old default
  receives `409`.
- Delete preview counts every referencing task row, including subtasks and
  soft-deleted rows. Deletion rechecks status versions and the confirmed count
  under the lock and returns `409` if the confirmation is stale. A referenced
  status requires a distinct replacement in the same project. Replacement in
  another category requires explicit confirmation. Deleting the default
  requires an eligible `todo` replacement to become default atomically, or
  an earlier separate default change.
- Reject deletion of the last status in a category. Reassign all references,
  increment affected task versions, update their timestamps, record task
  activity with the authenticated actor and old/new status IDs, and remove the
  column in one transaction. Preserve the parent links and deletion markers.
  Append reassigned Board cards to the destination while preserving their
  relative order. Roll back all changes if any step fails.

## Board and forms

- Load project columns in server order. Display their names and colors. Use
  status IDs for filter selection, drag-and-drop, task create/edit forms, and
  detail controls. Keep the existing task order within each column on reload.
  Show status names on tasks and group Summary metrics by category.
- Provide Add status and Board settings for Owner and Admin. Board settings
  supports rename, color, reorder, default selection, and deletion. The delete
  confirmation shows the affected count and replacement selector as needed,
  and explains the impact of choosing a different category.
- Refresh columns and tasks after configuration changes or conflicts. Reset
  project-specific selection when navigating to another project, and clear a
  filter if its status has been removed. Preserve existing loading, validation,
  and retry behavior.

## Verification

- Run migrations on fresh PostgreSQL and a database at the previous schema
  version with all three legacy statuses, subtasks, soft-deleted rows, and an
  archived project. Verify full mapping and preservation of task identity and
  order.
- Cover normalized name uniqueness, scoped foreign keys and same-project
  replacement, invalid colors, retention of each category, concurrent default
  changes, stale reorder/delete confirmations, and Owner/Admin, Member, Viewer,
  and cross-workspace access. Test replacement activity, task versions, and
  transactional rollback, including when affected tasks are soft-deleted.
- Exercise the Board flow of creating Review, moving a task to it, renaming,
  recoloring, reordering, and reloading. Verify quick create uses the chosen
  default and deletion confirms a cross-category replacement and retains task
  and subtask identities. Run existing task and Board regression checks.
