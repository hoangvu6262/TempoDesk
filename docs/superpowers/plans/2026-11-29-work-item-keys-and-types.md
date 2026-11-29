# Work Item Keys and Types Implementation Plan

**Goal** Give projects and work items stable, readable codes and show the four work item types in the existing task flows.

- [x] Cover shared allocation, type changes and deleted subtasks in `TaskServiceTests.cs` and the legacy migration test. Verify the first task key assertion fails on the original API.
- [x] Add a SQL migration in `database/migrations` to backfill project keys, numbers and types. Preserve task versions and timestamps. Add uniqueness, positive-number and type constraints.
- [x] Map the fields in `WorkItemPersistenceConfiguration.cs` and wire them through project and task services and API DTOs. Serialize creation with the existing workspace mutation lock and keep UUID routes.
- [x] Extend `ProjectForm.tsx`, `TaskCreatePanel.tsx`, `TaskList.tsx`, `TaskDetailsPanel.tsx`, `TaskDetailsView.tsx` and `TaskSubtasks.tsx` for project codes, the task type selector and icons. Match keys in `task-board-view.ts`.
- [x] Run the Release test suite, web lint and production build, and Playwright checks for project creation, code lookup and task types.
