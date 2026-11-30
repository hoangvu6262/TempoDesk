# SCRUM-44 Sprint Board Implementation Plan

> **For agentic workers:** Use superpowers:subagent-driven-development or superpowers:executing-plans to implement and verify the tasks below.

**Goal** — Add scoped sprint and Backlog boards, durable ordering, read-only sprint history, and task preview on the source page.

**Architecture** — React Router retains Board scope and in-place task preview state in the URL. Live Board and history use the existing task, status, sprint, and snapshot APIs. PostgreSQL mutations retain the existing workspace lock and task row-version checks.

**Tech stack** — React, React Router, dnd-kit, Base UI, ASP.NET Core .NET 10, PostgreSQL, xUnit and Playwright.

## Global constraints

- Follow the [approved SCRUM-44 design](../specs/2026-11-30-scrum-44-sprint-board-design.md).
- Reuse the existing authorization, project-scoped endpoints, workspace transaction lock, toast provider and drag sensors.
- Preserve legacy task URLs and previously written sprint snapshot JSON.
- Use the isolated `tempodesk-e2e` Compose project for browser tests and the existing PostgreSQL test fixture for service tests.

## 1. Scope Board ranking and order new snapshots

**Files**

- `server/src/TempoDesk.Infrastructure/WorkItems/TaskService.cs`
- `server/src/TempoDesk.Infrastructure/WorkItems/ProjectSprintService.cs`
- `server/tests/TempoDesk.Tests/WorkItems/ProjectSprintTests.cs`

- [ ] Add `BoardPositionIsScopedToSprint` to `ProjectSprintTests`. Arrange an active sprint, a draft, Backlog, two active tasks in the same status, and an outside anchor in each other scope. Reuse `ArrangeAsync`, `StartDraftAsync`, `CreateTaskAsync` and the sprint assignment API. Use the returned row version or reload the task after assignment.

  ```csharp
  static TaskPatch Before(Guid? anchor) =>
      new(default, default, default, default, default, default,
          default, default, new TaskBoardPosition(anchor));

  Assert.Equal(WorkItemResultStatus.Invalid,
      (await Tasks(context).UpdateAsync(scenario.Member, scenario.Workspace,
          moving.Id, Before(outside.Id), moving.RowVersion)).Status);
  var moved = await Tasks(context).UpdateAsync(scenario.Member, scenario.Workspace,
      moving.Id, Before(inScope.Id), moving.RowVersion);
  Assert.Equal(WorkItemResultStatus.Success, moved.Status);
  Assert.Equal(active.Id, moved.Value!.SprintId);
  Assert.Equal(WorkItemResultStatus.Conflict,
      (await Tasks(context).UpdateAsync(scenario.Member, scenario.Workspace,
          moving.Id, Before(null), moving.RowVersion)).Status);
  ```

  Assert the reloaded order in each scope, `Forbidden` for Viewer, and `Conflict` for a completed-sprint task using its current row version. Add a completion test with two cards whose sort keys oppose their GUID order. Assert the snapshot returns Board order and remains identical after a live status replacement. Exercise the status-replacement path with a task retained in the completed sprint.

- [ ] Run `dotnet test server/tests/TempoDesk.Tests/TempoDesk.Tests.csproj --filter FullyQualifiedName~ProjectSprintTests`. Before implementation, the cross-scope anchor succeeds and the order test fails for the fixture that opposes GUID order.
- [ ] In `TaskService.UpdateAsync`, reject `BoardPosition` for completed-sprint tasks after the row-version check. In `GetBoardSortKeyAsync`, apply the sprint predicate to the existing query so it also bounds rank normalization. Preserve the error for an invalid anchor.

  ```csharp
  if (task.Sprint?.Status == SprintStatuses.Completed)
      return new(WorkItemResultStatus.Conflict, CurrentRowVersion: task.RowVersion);

  // In the existing destination column query.
  item.SprintId == task.SprintId
  ```

  In `ProjectSprintService`, order `completion.Visible` by `task.Status.SortKey`, then `task.SortKey`, then `task.Id` before projecting to `SprintTaskSnapshot`. Keep the persisted record shape and snapshot read path.
- [ ] Rerun the sprint tests and `dotnet test server/tests/TempoDesk.Tests/TempoDesk.Tests.csproj --filter FullyQualifiedName~TaskServiceTests`. Both suites should pass.

## 2. Scope live Board and create tasks in context

**Files**

- `client/web/src/features/tasks/pages/ProjectTasksPage.tsx`
- `client/web/src/features/tasks/pages/TaskPages.scss`
- `client/web/src/features/tasks/routes/task-route-context.ts`
- `client/web/src/features/tasks/components/TaskCreatePanel.tsx`
- `client/web/src/api/task-api.ts`
- `client/web/e2e/work-item-flow.spec.ts`

- [ ] Add `Sprint Board scopes live cards and preserves order on reload` to the existing Playwright suite. Use `register`, `authorization`, `signIn` and `dragCard`. Create a project in the UI, then create an active sprint, a draft and tasks using the existing Backlog flow and API. Assert the scope picker and card membership.

  ```ts
  const scope = page.getByRole('combobox', { name: 'Board scope' })
  await expect(scope).toHaveValue('active')
  await expect(page.getByRole('link', { name: /Active card/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Backlog card/ })).toHaveCount(0)
  await scope.selectOption('backlog')
  await expect(page.getByRole('link', { name: /Backlog card/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Active card/ })).toHaveCount(0)
  ```

  Select the draft, verify its cards and dates, and reload. In the active sprint drag across columns and before an existing card. Verify card order, status and membership after reload. Verify Board creation uses the current sprint ID and column status, and Backlog creation leaves the sprint null. Add a delayed response for the previous scope and assert it does not overwrite the current state.
- [ ] Rebuild the isolated test stack, then run `npm --prefix client/web run test:e2e -- --grep 'Sprint Board scopes live cards'`. Before implementation the scope picker is missing.
- [ ] Use `boardScope` in `useSearchParams` with values `active`, `backlog`, or a sprint ID. Treat an absent or invalid scope as Active if available, else Backlog. Use the resolved sprint and keep unrelated URL parameters. Keep the page keyed by workspace and project.

  ```ts
  const activeSprint = sprints.find(({ status }) => status === 'active')
  const selectedSprint =
    scope === 'active'
      ? activeSprint
      : sprints.find(({ id }) => id === scope)
  const sprintId = selectedSprint?.id ?? null
  const scopedTasks = tasks.filter((task) => task.sprintId === sprintId)
  ```

  Load tasks, statuses and sprints together. Add an optional `AbortSignal` to `TaskApi.listTasks` and discard responses from obsolete revisions, including refreshes from mutations after a scope change. Keep all project tasks available to the preview context. Pass only scoped tasks to grouping, filters, cards and drag anchors. Prune `statusIds` and `assigneeIds` against the available options, including the null option if unassigned cards exist. Show name, goal, dates and lifecycle status using the Board options region. Omit missing metadata fields.
- [ ] Add `boardSprintId?: string` to `TaskListRouteContext`. Carry `boardScope` through Board creation, and read the sprint from the route context for top-level creation when the contextual form has no explicit sprint. Preserve the parent-inheritance path and reject creation while an open sprint scope is unresolved or closed. Keep status selection in the existing `statusId` parameter.
- [ ] Refresh tasks, sprint metadata and statuses through the same data path after drag success, failure and status changes. Continue using `moveTask(task, statusId, beforeTaskId)` and the existing warning/error toast. Do not move cards optimistically. Extend the scenario to return 500 and 409 for drag, then verify server order and scope remain visible and the next valid move succeeds. Rebuild and rerun the focused scenario.

## 3. Render closed sprint snapshots

**Files**

- `client/web/src/api/project-sprint-api.ts`
- `client/web/src/features/tasks/components/SprintHistoryBoard.tsx` (new)
- `client/web/src/features/tasks/pages/ProjectTasksPage.tsx`
- `client/web/e2e/work-item-flow.spec.ts`

- [ ] Add `Closed sprint Board uses the completion snapshot`. Close a sprint with a carried card. Change the carried card's live title and delete or rename its original status. Select the completed sprint on the Board.

  ```ts
  await expect(page.getByRole('region', { name: 'Historical status' }))
    .toContainText('Original card title')
  await expect(page.getByRole('button', { name: 'New task' })).toHaveCount(0)
  await page.getByRole('button', { name: /Original card title/ }).click()
  await expect(page.getByRole('dialog')).toContainText('Original card title')
  await expect(page.getByRole('button', { name: 'Edit task' })).toHaveCount(0)
  ```

  Check that Backlog displays the carried card with its current title after completion, while the closed sprint retains the recorded value. Before implementation the completed Board does not display the snapshot.
- [ ] Extend `SprintSnapshotItem` to cover `parentTaskId`, `description`, `type`, `priority`, `startDate`, `dueDate`, `estimatedMinutes`, `statusId`, `statusCategory` and `statusColor`, matching the API DTO and existing types.
- [ ] Add `SprintHistoryBoard({ sprint, items }: { sprint: Sprint; items: SprintSnapshotItem[] })`. Group cards by captured `statusId` in first-seen column order and keep stored order within each column. Render captured label/color, title, key and stored detail fields. Use search by title/key and filter by recorded statuses. Open a Base UI dialog backed by the selected snapshot item. Keep history independent of live task resolvers and remove mutation controls.
- [ ] Mount the history branch after fetching `snapshot(sprint.id, signal)` only for a completed scope. Key by sprint ID, abort obsolete requests and expose a contextual retry. Rebuild and rerun the closed sprint test and existing Backlog history test.

## 4. Open Task Preview on its source page

**Files**

- `client/web/src/features/tasks/components/TaskDetailsPanel.tsx`
- `client/web/src/features/tasks/components/TaskCreatePanel.tsx`
- `client/web/src/features/tasks/components/TaskList.tsx`
- `client/web/src/features/tasks/routes/task-path.ts`
- `client/web/src/features/tasks/routes/task-route-context.ts`
- `client/web/src/features/tasks/pages/ProjectTasksPage.tsx`
- `client/web/src/features/tasks/pages/MyWorkPage.tsx`
- `client/web/src/features/projects/pages/ProjectBacklogPage.tsx`
- `client/web/src/features/projects/pages/ProjectWorkPage.tsx`
- `client/web/src/features/projects/components/ProjectSummary.tsx`
- `client/web/src/features/projects/components/SprintDialogs.tsx`
- `client/web/e2e/work-item-flow.spec.ts`

- [ ] Add `Task Preview stays on the source page` using the same task from Backlog, Summary, Board, Calendar, Timeline and My Work. Select a Board scope and filter, open the task, edit the title, then close the preview. Assert route pathname, selected sprint, filter, scroll and updated title. Open a subtask, use browser Back, and exercise a direct `/tasks/:taskId` URL.

  ```ts
  const source = new URL(page.url())
  await page.getByRole('link', { name: /Scoped task/ }).click()
  await expect(page.getByRole('dialog')).toContainText('Scoped task')
  expect(new URL(page.url()).pathname).toBe(source.pathname)
  await page.goBack()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page).toHaveURL(source.href)
  ```

  Before implementation, opening from Backlog navigates to the Board.
- [ ] Reuse the existing preview content behind a context prop and retain the route adapter for legacy URLs. Add `taskPreviewLocation(location, task)` to `task-path.ts`, with `location` containing `pathname` and `search`, and `task` containing `workspaceId`, `projectId` and `id`. Return the same pathname with an encoded `preview` parameter identifying the task. Keep all existing query parameters. Host preview next to the page content. Opening from a list pushes a history entry, switching tasks within the preview replaces it, and closing removes only the preview selection. Use a history marker for in-app opens and a replace fallback for a directly loaded preview URL. Remove any hard-coded Board navigation on preview close and route parent/subtask selection through the same source behavior.
- [ ] For project pages, use their loaded project tasks and fetch statuses for preview editing. For My Work, resolve the task's actual workspace and project, then load the project task context from the existing APIs. Verify the requested task matches the authorized workspace and project in the returned data before rendering or applying edits. Feed saved tasks back to the originating list or refresh it when its membership may have changed. Retain current role checks and focus restoration for the dialog.
- [ ] Change live task links at each source to use the helper. Keep legacy route handlers and the canonical task URL in `taskPath`. Update existing Playwright route assertions that expected list clicks to navigate to the Board. Keep separate assertions for direct links. Rebuild and run the preview test and the existing work-item scenarios.

## 5. Acceptance and final verification

- [ ] Extend the Playwright scenario with a Viewer invited into the project workspace using the existing register/mail-token helpers. Verify the Viewer can switch scope and open Preview, lacks create and status-edit controls, and sees no drag affordance. Confirm a Viewer PATCH returns 403 for the current task row version. Navigate between two workspaces with distinct project/sprint names and confirm the new Board uses its own default and has no stale cards or filters.
- [ ] Run the full verification set from the repo root.

  ```powershell
  dotnet test server/tests/TempoDesk.Tests/TempoDesk.Tests.csproj
  npm.cmd --prefix client/web run lint
  npm.cmd --prefix client/web run build
  npm.cmd --prefix client/web run format:check -- --end-of-line auto
  docker compose --env-file client/web/e2e/compose.env -p tempodesk-e2e up --build -d --wait web
  $env:E2E_BROWSER_CHANNEL = 'chrome'
  npm.cmd --prefix client/web run test:e2e
  docker compose --env-file client/web/e2e/compose.env -p tempodesk-e2e stop
  git diff --check
  ```

  Expect all service tests and browser scenarios to pass. Inspect the diff for changes to unrelated routes or persisted data. Stop the isolated stack after the run.
