# SCRUM-40 Task Reading Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a workspace/project-scoped task list and a deep-linkable, keyboard-accessible read-only task detail panel.

**Architecture:** Extend the current project detail route with a pathless task layout route. The task layout owns the list request and passes loaded tasks through outlet context; the nested panel uses that cache or falls back to the task read endpoint for direct URLs.

**Tech Stack:** React 19, TypeScript 6, React Router 8, Axios, Sass, existing TempoDesk UI kit.

## Global Constraints

- Keep project create/edit and all existing workspace, member, and account routes reachable.
- Scope every task request and rendered response by the active workspace and project.
- Render no task mutation controls in this slice.
- Support only the backend's one-level task/subtask hierarchy.
- Keep task selection in `/app/workspaces/:workspaceId/projects/:projectId/tasks/:taskId`.
- Add no runtime or development dependency.
- Automated frontend test infrastructure remains in SCRUM-41 by explicit approval; use format, lint, build, and the manual matrix in Task 4.

---

### Task 1: Task API, display helpers, and route context

**Files:**
- Create: `client/web/src/api/task-api.ts`
- Create: `client/web/src/features/tasks/task-display.ts`
- Create: `client/web/src/features/tasks/routes/task-route-context.ts`

**Interfaces:**
- Produces: `WorkTask`, `TaskAssignee`, `TaskLabel`, `TaskApi`, `createTaskApi`, display helpers, `ProjectTaskRouteContext`, `TaskListRouteContext`, `useProjectTaskRoute`, and `useTaskListRoute`.

- [ ] **Step 1: Add the typed read API**

Create `client/web/src/api/task-api.ts`:

```typescript
import type { AxiosInstance } from 'axios'

export type TaskStatus = 'todo' | 'in_progress' | 'done'
export type TaskPriority = 'none' | 'low' | 'medium' | 'high' | 'urgent'

export type TaskAssignee = { userId: string; email: string }
export type TaskLabel = { id: string; name: string }

export type WorkTask = {
  id: string
  workspaceId: string
  projectId: string
  parentTaskId: string | null
  title: string
  description: string | null
  priority: TaskPriority
  status: TaskStatus
  startDate: string | null
  dueDate: string | null
  estimatedMinutes: number | null
  sourceType: string
  sortKey: number
  rowVersion: number
  createdAt: string
  updatedAt: string
  assignees: TaskAssignee[]
  labels: TaskLabel[]
}

export type TaskApi = {
  listTasks(workspaceId: string, projectId: string): Promise<WorkTask[]>
  getTask(workspaceId: string, taskId: string): Promise<WorkTask>
}

const pathId = (value: string) => encodeURIComponent(value)

export function createTaskApi(client: AxiosInstance): TaskApi {
  return {
    listTasks: async (workspaceId, projectId) =>
      (
        await client.get<WorkTask[]>(
          `/api/workspaces/${pathId(workspaceId)}/projects/${pathId(projectId)}/tasks`,
        )
      ).data,
    getTask: async (workspaceId, taskId) =>
      (
        await client.get<WorkTask>(
          `/api/workspaces/${pathId(workspaceId)}/tasks/${pathId(taskId)}`,
        )
      ).data,
  }
}
```

- [ ] **Step 2: Add read-only display helpers**

Create `client/web/src/features/tasks/task-display.ts` with exhaustive maps for
`todo`, `in_progress`, `done`, and all five priority values. Export:

```typescript
export function taskStatusLabel(status: TaskStatus): string
export function taskPriorityLabel(priority: TaskPriority): string
export function formatTaskDate(value: string | null): string
export function formatTaskEstimate(minutes: number | null): string
```

`formatTaskDate` returns `Not set` for null and parses a `DateOnly` value as
local midnight (`${value}T00:00:00`). `formatTaskEstimate` returns `Not set`,
`45m`, `2h`, or `2h 30m` without rounding.

- [ ] **Step 3: Add nested route context types**

Create `client/web/src/features/tasks/routes/task-route-context.ts`:

```typescript
import { useOutletContext } from 'react-router'
import type { Project } from '../../../api/project-api'
import type { WorkTask } from '../../../api/task-api'
import type { Workspace } from '../../../api/workspace-api'

export type ProjectTaskRouteContext = {
  workspace: Workspace
  project: Project
}

export type TaskListRouteContext = ProjectTaskRouteContext & {
  tasks: WorkTask[] | undefined
}

export function useProjectTaskRoute() {
  return useOutletContext<ProjectTaskRouteContext>()
}

export function useTaskListRoute() {
  return useOutletContext<TaskListRouteContext>()
}
```

- [ ] **Step 4: Format, lint, and build**

Run `npm --prefix client/web run format`, `lint`, and `build`. All must exit 0.

- [ ] **Step 5: Commit**

```bash
git add client/web/src/api/task-api.ts client/web/src/features/tasks
git commit -m "feat(web): add task reading foundation"
```

---

### Task 2: Project task list and nested layout

**Files:**
- Modify: `client/web/src/features/projects/pages/ProjectDetailsPage.tsx`
- Modify: `client/web/src/routes/AppRoutes.tsx`
- Create: `client/web/src/features/tasks/pages/ProjectTasksPage.tsx`
- Create: `client/web/src/features/tasks/components/TaskList.tsx`
- Create: `client/web/src/features/tasks/pages/TaskPages.scss`

**Interfaces:**
- `ProjectDetailsPage` produces `ProjectTaskRouteContext`.
- `ProjectTasksPage` consumes it, owns the list request, and produces
  `TaskListRouteContext` for the later panel route.
- `TaskList` consumes `tasks`, `workspaceId`, and `projectId` and emits route
  links only.

- [ ] **Step 1: Make project details a nested layout**

Import `Outlet` and `ProjectTaskRouteContext` in `ProjectDetailsPage`. After the
existing project description/edit section, render:

```tsx
<Outlet
  context={{ workspace, project } satisfies ProjectTaskRouteContext}
/>
```

Keep all existing project loading, retry, permission, and mutation behavior.

- [ ] **Step 2: Build the one-level task list component**

`TaskList` preserves server ordering, selects `parentTaskId === null` as
top-level tasks, and maps children by parent ID. Render each item as an absolute
`NavLink` to:

```typescript
`/app/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(task.id)}`
```

Each item shows title, status, priority, optional due date, assignee count, and
top-level subtask count. Render children in a nested list with
`aria-label={`Subtasks for ${task.title}`}`.

- [ ] **Step 3: Add task loading and error states**

Create `ProjectTasksPage.tsx`. Use `useProjectTaskRoute()`, create the task API
from `useApiRuntime()`, and own:

```typescript
const [tasks, setTasks] = useState<WorkTask[]>()
const [error, setError] = useState<string>()
const [loadVersion, setLoadVersion] = useState(0)
```

Load the task list with an active guard. HTTP 403 shows a permission alert. On
404, refresh workspace state and navigate to `/app` only when the active
workspace is confirmed missing; otherwise show `Tasks are unavailable for this
project.` Network/server failures show Retry.

Render loading, error, empty, or `TaskList` inside the list column, and always
render:

```tsx
<Outlet
  context={{ workspace, project, tasks } satisfies TaskListRouteContext}
/>
```

This keeps direct panel URLs independent of list failures.

- [ ] **Step 4: Wire the persistent task-list route**

Change the project detail route in `AppRoutes.tsx` to:

```tsx
<Route path=":projectId" element={<ProjectDetailsPage />}>
  <Route element={<ProjectTasksPage />}>
    <Route index />
  </Route>
</Route>
```

Import `ProjectTasksPage`. Do not change sibling project-list, Members, workspace
creation, or account session routes.

- [ ] **Step 5: Add responsive list styles**

Create `TaskPages.scss`. In `ProjectTasksPage`, read `taskId` with `useParams()`
and apply `td-task-workspace--panel` when it exists. Use a single list column by
default and a list/panel grid for that modifier. Add focus-visible task cards,
compact metadata, an indented subtask list with a border guide, and an `800px`
stacked layout.

- [ ] **Step 6: Verify and commit the working list**

Run format, lint, and build, then:

```bash
git add client/web/src/features/tasks client/web/src/features/projects/pages/ProjectDetailsPage.tsx client/web/src/routes/AppRoutes.tsx
git commit -m "feat(web): add project task list"
```

---

### Task 3: Read-only task detail panel

**Files:**
- Create: `client/web/src/features/tasks/components/TaskDetailsPanel.tsx`
- Modify: `client/web/src/features/tasks/pages/TaskPages.scss`

**Interfaces:**
- Consumes `TaskListRouteContext` and `createTaskApi`.
- Produces the `tasks/:taskId` nested route element.

- [ ] **Step 1: Implement cache-first loading and route-scope validation**

Read `taskId` from params and `workspace`, `project`, and `tasks` from
`useTaskListRoute()`. Derive the cached task only when its ID matches. If absent,
call `getTask(workspace.id, taskId)`.

Before rendering any fetched task, require:

```typescript
task.workspaceId === workspace.id && task.projectId === project.id
```

Treat a mismatch, missing task ID, or HTTP 404 as task-not-found. HTTP 403 and
network errors stay inside the panel and expose Retry without clearing the task
list.

- [ ] **Step 2: Add keyboard behavior**

Render a complementary `<aside>`. Give its `<h2>` `tabIndex={-1}` and focus it
when `taskId` changes. Register a window keydown listener while mounted; on
`Escape`, navigate to the absolute project route. The visible Close button uses
the same navigation function.

- [ ] **Step 3: Render all read fields**

Render description, status, priority, start date, due date, estimate, assignees,
labels, and `Subtask` when `parentTaskId` exists. Use `Not set`, `Unassigned`, and
`No labels` for missing values. Use semantic definition lists and unordered
lists rather than disabled controls.

- [ ] **Step 4: Complete panel styles and verify**

Style the panel as a bordered surface with a sticky desktop position, visible
heading/Close row, focus outline, compact definition grid, and wrapping chips.
Add this child beside the index route in `AppRoutes.tsx`:

```tsx
<Route path="tasks/:taskId" element={<TaskDetailsPanel />} />
```

Import `TaskDetailsPanel`, then run format, lint, and build; all must exit 0.

- [ ] **Step 5: Commit the panel**

```bash
git add client/web/src/features/tasks client/web/src/routes/AppRoutes.tsx
git commit -m "feat(web): add task detail panel"
```

---

### Task 4: Acceptance verification and handoff

**Files:**
- Modify only exact files required by failures found below.

- [ ] **Step 1: Run clean automated verification**

```bash
git status --short
npm --prefix client/web run format:check
npm --prefix client/web run lint
npm --prefix client/web run build
git diff --check
```

- [ ] **Step 2: Verify task navigation manually**

Check empty, top-level, and one-level subtask lists; mouse and keyboard link
activation; focus on panel open; Close; Escape; Back/Forward; and a direct task
URL.

- [ ] **Step 3: Verify isolation and errors manually**

Check cross-workspace and cross-project task IDs, Viewer access, 403, task 404,
project/list 404, and network retry. None may reveal another scope's task or
redirect to Overview while the workspace still exists.

- [ ] **Step 4: Verify regression routes**

Confirm project create/edit and `/app`, workspace creation, Members, and account
sessions remain reachable.

- [ ] **Step 5: Inspect commits and final worktree**

Run `git diff --stat 0032550..HEAD`, `git log --oneline 0032550..HEAD`, and
`git status --short`. Commit only necessary verification fixes; do not create an
empty commit.
