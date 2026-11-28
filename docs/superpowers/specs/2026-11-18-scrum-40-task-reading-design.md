# SCRUM-40 Task Reading Design

## Scope

This is the second SCRUM-40 vertical slice. It adds a project task list and a
keyboard-accessible read-only task detail side panel. Project navigation and
project create/edit flows remain unchanged.

Task creation and editing, task deletion and restoration, row-version conflict
handling, assignee and label mutations, comments, activity, and My Work remain
in later slices.

## Routes

- Keep `/app/workspaces/:workspaceId/projects/:projectId` as the project and
  task-list route.
- Add
  `/app/workspaces/:workspaceId/projects/:projectId/tasks/:taskId` for an open
  task detail panel.
- Closing the panel navigates to the project route.
- Browser Back and Forward restore the selected task because selection is in the
  URL rather than component-only state.

## Architecture

Add `task-api.ts` beside the existing project and workspace API modules. It owns
the task response types and the list/read requests and uses the existing Axios
runtime.

Turn `ProjectDetailsPage` into the project layout boundary while preserving its
current project loading and editing behavior. The layout renders the task list
and a nested outlet for the optional task panel.

Add a focused `features/tasks` folder:

- `ProjectTasksPage` loads and displays all active tasks for the current
  project.
- `TaskDetailsPanel` renders the selected task and can read it directly for a
  deep link.
- A small route context shares the loaded task collection with the panel so a
  normal list click does not repeat the read request.
- Display helpers map status, priority, dates, and estimates to compact,
  consistent text.

Use React state and effects, React Router nested routes, the existing API
runtime, UI kit, and Sass tokens. Add no dependency.

## Data flow and hierarchy

The task list calls
`GET /api/workspaces/{workspaceId}/projects/{projectId}/tasks`. The response
contains both top-level tasks and one-level subtasks. The UI groups tasks by
`parentTaskId`, preserves the server ordering, renders top-level tasks first,
and nests each parent's subtasks beneath it.

Selecting a task navigates to the nested task URL. The panel first looks for a
matching item in the task route context. A direct URL or an item absent from the
current list falls back to
`GET /api/workspaces/{workspaceId}/tasks/{taskId}`.

The fallback response is displayed only when both its `workspaceId` and
`projectId` match the active route. A cross-workspace or cross-project task ID
therefore produces the safe task-not-found state even if the backend response
contract changes later.

Changing workspace unmounts the complete project/task subtree through the
existing `key={workspace.id}` boundary, preventing stale task data from the
previous workspace from rendering.

## Task list

The list displays task title, status, priority, due date when present, assignee
count, and subtask count. Each task and subtask is a keyboard-accessible route
link. The empty state explains that the project has no tasks without exposing a
non-working create control.

All active workspace roles may view work items. This slice does not render task
mutation controls for any role.

## Task detail panel

The panel displays title, description, status, priority, start date, due date,
estimate, assignees, labels, and whether the item is a subtask. Missing optional
values use clear read-only copy rather than empty UI.

The panel is a complementary `<aside>`, not a modal, so the task list remains
available. On open, focus moves to a focusable panel heading. A visible Close
button and the `Escape` key both navigate back to the project route. On narrow
screens the panel stacks beneath the list rather than covering content.

## Error behavior

- Loading uses the existing spinner and a status announcement.
- HTTP 401 continues through the shared one-time token refresh and retry.
- HTTP 403 remains on the task route and shows an inaccessible alert.
- A list HTTP 404 refreshes workspace state and verifies whether the workspace
  still exists. It redirects to `/app` only when that workspace is confirmed
  missing; otherwise it renders a project/tasks unavailable state.
- A panel HTTP 404 renders task-not-found inside the panel and preserves the
  project task list.
- Network and server failures preserve already-loaded project/task data and
  provide list-specific or panel-specific Retry actions.
- An invalid or mismatched task response renders task-not-found and never leaks
  data from another route scope.

## Verification

The current frontend has no test runner, and SCRUM-41 owns automated acceptance
infrastructure. Under the previously approved exception, verification remains:

```bash
npm --prefix client/web run format:check
npm --prefix client/web run lint
npm --prefix client/web run build
```

Manual checks cover an empty project, top-level tasks and subtasks, list and
panel retries, all workspace roles, keyboard navigation, focus on open, Escape,
Close, browser Back/Forward, direct URLs, and cross-workspace/project/task IDs.
They also confirm project create/edit and existing workspace, member, and
session routes remain reachable.

## Later SCRUM-40 slices

1. Task creation/editing, assignees, labels, row-version mutations, and conflict
   recovery.
2. One-level subtask mutations, comments, and compact activity history.
3. My Work grouping and navigation.
4. Cross-slice accessibility, error-state, and regression hardening.
