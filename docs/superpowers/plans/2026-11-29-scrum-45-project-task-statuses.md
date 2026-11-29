# SCRUM-45 Custom Project Task Statuses Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the fixed project Board columns with configurable statuses and preserve all existing task data.

**Architecture:** PostgreSQL owns scoped status identity and referential integrity. Work-item services coordinate task and status changes under the existing workspace transaction lock. The React client uses status IDs for selection and movement and categories for business summaries.

**Tech Stack:** PostgreSQL, SQL migrator, ASP.NET Core, EF Core, React, TypeScript, xUnit, Testcontainers, Playwright.

## Global Constraints

- Approved design: [SCRUM-45 Custom project task statuses](../specs/2026-11-29-scrum-45-project-task-statuses-design.md).
- One Board per project. Owner/Admin configure columns, Member manages tasks, Viewer reads.
- Names are trimmed and 1–100 characters. Categories `todo`, `in_progress`, and `done` are immutable. Keep at least one status in each category and exactly one default in `todo`.
- Migrate all task rows and verify coverage before dropping the legacy column. Coordinate the migrator, API, and web release.
- Run .NET commands from the repository root and npm commands from `client/web`. Follow the pinned SDK and Node versions.

---

### Task 1: Migrate data and map status persistence

**Files**

- Create `database/migrations/202611291200_add_project_task_statuses.sql`.
- Create `server/src/TempoDesk.Infrastructure/WorkItems/Persistence/ProjectTaskStatus.cs`.
- Modify `server/src/TempoDesk.Infrastructure/WorkItems/Persistence/WorkItemPersistenceConfiguration.cs` and `server/src/TempoDesk.Infrastructure/Identity/TempoDeskIdentityDbContext.cs`.
- Add `server/tests/TempoDesk.Tests/WorkItems/ProjectTaskStatusMigrationTests.cs`. Extend `server/tests/TempoDesk.Tests/Database/PostgreSqlFixture.cs` to apply named SQL files through a specified version in an isolated fixture database.

- [ ] Seed a legacy archived project with tasks in all categories, including a soft-deleted subtask. Snapshot IDs, parent IDs, row versions, timestamps, sort keys and deletion times before applying the new migration. Verify the same fields afterward, and verify the new joined categories and one default per project. Verify a cross-project `status_id` fails with foreign-key SQLSTATE `23503`.
- [ ] Run `dotnet test server/TempoDesk.sln --filter FullyQualifiedName~ProjectTaskStatusMigrationTests` and verify it fails because the status schema is absent.
- [ ] Create the status table with the composite project FK, unique `(workspace_id, project_id, id)`, normalized-name uniqueness, category checks and partial unique default index. Add nullable `status_id` and seed statuses with `gen_random_uuid()` and ordered keys 0, 1, 2. During the backfill, temporarily disable the existing task metadata trigger by name inside the migration transaction and enable it immediately afterward. Backfill using:

  ```sql
  UPDATE public.tasks AS task
  SET status_id = status.id
  FROM public.project_task_statuses AS status
  WHERE status.workspace_id = task.workspace_id
    AND status.project_id = task.project_id
    AND status.category = task.status;
  ```

- [ ] Raise on any unmapped row, add the scoped FK and an index on workspace/project/status/sort key, require `status_id`, then drop the legacy column. Map the new entity and add its DbSet. Keep this change with Task 2 until task persistence and runtime queries use the new schema.
- [ ] Rerun the focused migration test and verify it passes on PostgreSQL.

### Task 2: Move existing work-item paths onto status IDs

**Files**

- Modify `server/src/TempoDesk.Application/WorkItems/WorkItemModels.cs`, `WorkItemValidation.cs` and `WorkItemValues.cs` in the same directory.
- Modify `server/src/TempoDesk.Infrastructure/WorkItems/Persistence/WorkTask.cs`, `WorkItemPersistenceConfiguration.cs` in the same directory, and `ProjectService.cs`, `TaskService.cs`, `MyWorkService.cs` under `server/src/TempoDesk.Infrastructure/WorkItems/`.
- Modify `server/src/TempoDesk.Api/Features/WorkItems/WorkItemRequestDtos.cs` and `TasksController.cs`.
- Adapt `WorkItemScenario.cs`, `ProjectServiceTests.cs`, `ProjectTaskSchemaTests.cs`, `ProjectTaskPersistenceTests.cs`, `TaskServiceTests.cs`, `TaskCollaborationTests.cs`, `MyWorkServiceTests.cs`, `WorkItemApiTests.cs`, and `WorkItemValidationTests.cs` under `server/tests/TempoDesk.Tests/WorkItems/`.

- [ ] Add a project creation assertion for the three seeded statuses. Add task cases for omitted ID, a same-project custom ID, and an ID from a different project. Add a My Work case with a custom status in `done` and verify the task enters recently completed. Run the WorkItems test filter and observe the new failures.
- [ ] Introduce the shared read contract:

  ```csharp
  public sealed record ProjectTaskStatusSummary(
      Guid Id, string Name, string Color, string Category,
      decimal SortKey, bool IsDefault, long RowVersion);
  ```

- [ ] Replace legacy task mutation status strings with `Guid? StatusId` for create and presence-aware `FieldUpdate<Guid?>` for patch. Return the shared `Status` summary on task responses. Seed the three status entities when creating a project. Look up supplied status IDs in the locked project, or select its default on create. Use the status FK for Board ordering and anchor checks, and use the related category in My Work. Preserve task `If-Match` behavior and update status activity details to identify the old and new status.
- [ ] Run `dotnet test server/TempoDesk.sln --filter FullyQualifiedName~WorkItems` and verify the converted paths pass. Commit the schema and task cutover together.

### Task 3: Implement status management API

**Files**

- Create `server/src/TempoDesk.Application/WorkItems/IProjectTaskStatusService.cs` and `ProjectTaskStatusCommands.cs` in the same directory.
- Create `server/src/TempoDesk.Infrastructure/WorkItems/ProjectTaskStatusService.cs`. Register it in `server/src/TempoDesk.Infrastructure/Identity/IdentityConfiguration.cs`.
- Create `server/src/TempoDesk.Api/Features/WorkItems/ProjectTaskStatusesController.cs`.
- Create `server/tests/TempoDesk.Tests/WorkItems/ProjectTaskStatusApiTests.cs`.

- [ ] Add API tests for name normalization, forbidden Member/Viewer writes, readable Viewer list, cross-project/cross-workspace access, archived project writes, last-category deletion, stale versions, and deletion that reassigns a parent, subtask, and soft-deleted task. Start two default changes in separate requests using the same observed default and assert:

  ```csharp
  Assert.Single(responses, response => response.IsSuccessStatusCode);
  Assert.Single(responses, response =>
      response.StatusCode == HttpStatusCode.Conflict);
  ```

- [ ] Run the API test filter and verify the status routes fail before implementation.
- [ ] Implement the project-scoped `statuses` collection with GET list, POST create, PATCH `/{statusId}`, PUT `/order`, PUT `/default`, GET `/{statusId}/delete-impact` and DELETE `/{statusId}`. Use these command shapes and the shared status summary:

  ```csharp
  public sealed record ExpectedStatus(Guid Id, long RowVersion);
  public sealed record ChangeStatusDefault(
      ExpectedStatus Current, ExpectedStatus Candidate);
  public sealed record DeleteProjectTaskStatus(
      long RowVersion, int ExpectedTaskCount,
      ExpectedStatus? Replacement, bool ConfirmCategoryChange);
  ```

- [ ] Use `ViewWorkItems` for list and `ManageProjects` for configuration and delete impact. Under the shared lock, compare complete order lists and versions for reorder, and compare the observed current default and candidate before updating both flags. Save the old default flag before setting the new one within the same transaction to respect the partial unique index.
- [ ] Count all task references in delete preview. Under the lock, recheck impact, versions, category minimum, replacement scope, and required confirmation. Reassign tasks and append top-level cards in stable order. Write an activity row for every affected task with the authenticated actor and source/destination status IDs. Delete the old status only after the references move, using one transaction for reassignment, activity, and deletion. Exercise rollback by forcing the delete step to fail in a PostgreSQL integration test and then querying task, status, and activity state from another context.
- [ ] Run `dotnet test server/TempoDesk.sln --filter FullyQualifiedName~ProjectTaskStatusApiTests` and verify all cases pass. Commit the status API.

### Task 4: Connect Board, task forms, and summaries

**Files**

- Create `client/web/src/api/project-task-status-api.ts` and `client/web/src/features/tasks/components/BoardSettings.tsx`.
- Modify `client/web/src/api/task-api.ts`, `client/web/src/features/tasks/pages/ProjectTasksPage.tsx`, and `client/web/src/features/tasks/routes/task-route-context.ts`.
- Modify `TaskList.tsx`, `TaskBoardToolbar.tsx`, `TaskCardActions.tsx`, `TaskCreatePanel.tsx`, `TaskDetailsPanel.tsx`, `TaskDetailsView.tsx`, and `TaskSubtasks.tsx` under `client/web/src/features/tasks/components/`.
- Modify `client/web/src/features/tasks/task-board-view.ts`, `task-display.ts`, `task-draft.ts` in the same directory, and `client/web/src/features/tasks/pages/TaskPages.scss`.
- Modify `client/web/src/features/projects/project-summary.ts`, `client/web/src/features/projects/components/ProjectSummary.tsx`, and `client/web/src/features/tasks/pages/MyWorkPage.tsx`.
- Add the custom-status flow to `client/web/e2e/work-item-flow.spec.ts` to reuse its project setup.

- [ ] Write a Playwright scenario using the existing project/task setup. Create Review, move a task to it, rename and recolor it, reorder the column, reload, and assert the column and card order. Set another todo column as default and create a task without preselecting a column. Delete Review with a replacement from another category and verify warning, confirmation, and task survival. Run `npm run test:e2e -- --grep 'Custom Board status'` to isolate the new flow.
- [ ] Expose `ProjectTaskStatus` with the seven fields in the shared summary using camelCase. Use `statusId` in task mutations and `task.status` in reads. Board filters and columns use `task.status.id`; business metrics use `task.status.category`; visible labels and colors use summary metadata. Project-scoped state supplies dynamic options for task create/edit, detail, subtask, and move controls.
- [ ] Add Owner/Admin controls using existing form, dialog, and button components. Submit full ordered ID/version pairs and display saving, validation, and conflict feedback. Display delete impact and require the applicable replacement and category confirmation. Refresh columns and tasks on successful configuration changes and on conflicts, clearing invalid filters and resetting project-scoped state on navigation.
- [ ] Run `npm run format:check`, `npm run lint`, `npm run build`, and `npm run test:e2e`. Verify both new and existing Board flows, then commit the client cutover.

### Task 5: Verify the integrated release

- [ ] Run `dotnet test server/TempoDesk.sln --configuration Release` and confirm the migration, status management, task, and permission tests pass.
- [ ] Run the frontend checks from Task 4 against an integrated PostgreSQL/API stack. Confirm the suite exercises a fresh migration, old-data migration, custom Review flow, default selection, and deletion with replacement.
- [ ] Compare the final diff and test results against each criterion in the approved spec and `docs/sprints/sprint-04-tickets.md`. Run `git diff --check` and inspect `git status --short --branch` before handoff.

### Local verification

- PostgreSQL migration verified on a fresh database and on legacy rows,
  including an archived project and a soft-deleted subtask.
- Release server suite passed 128 tests, including concurrent default
  selection, stale reorder, permission and scope checks, and delete rollback.
- Web formatting, lint, and production build passed. Three Playwright flows
  passed with Chrome against the isolated Compose stack, including the
  custom-status flow.
