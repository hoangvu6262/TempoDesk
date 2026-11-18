# SCRUM-40 Task Creation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the missing `New task` action and a side-panel form for creating top-level tasks in the active project.

**Architecture:** Extend the existing task API and list outlet context with one create mutation and a scope-checked `addTask` callback. Add a static `tasks/new` child route so the form reuses the task panel layout while the task list remains mounted.

**Tech Stack:** React 19, TypeScript 6, React Router 8, Axios, Sass, existing TempoDesk UI kit.

## Global Constraints

- Show `New task` only to Owner, Admin, and Member; Viewer remains read-only.
- Keep the draft mounted through pending, refresh-token, validation, forbidden, and network states.
- Scope the response by workspace and project before adding it to the list.
- Prevent duplicate submission and support Cancel and Escape.
- Add no dependency and no task edit, assignee, label, subtask, comment, or activity mutation.
- Automated frontend tests remain deferred to SCRUM-41 by explicit approval.

---

### Task 1: Task creation API and list mutation boundary

**Files:**
- Modify: `client/web/src/api/task-api.ts`
- Modify: `client/web/src/features/tasks/routes/task-route-context.ts`
- Modify: `client/web/src/features/tasks/pages/ProjectTasksPage.tsx`
- Create: `client/web/src/features/tasks/task-errors.ts`
- Create: `client/web/src/features/tasks/task-permissions.ts`

**Interfaces:**
- Produces `TaskDraft`, `TaskApi.createTask`, `taskFieldError`,
  `canManageTasks`, and `TaskListRouteContext.addTask(task): boolean`.

- [ ] **Step 1: Extend the task API**

Add:

```typescript
export type TaskDraft = {
  title: string
  description: string | null
  priority: TaskPriority
  status: TaskStatus
  startDate: string | null
  dueDate: string | null
  estimatedMinutes: number | null
}
```

Add this method to `TaskApi` and `createTaskApi`:

```typescript
createTask(
  workspaceId: string,
  projectId: string,
  draft: TaskDraft,
): Promise<WorkTask>

createTask: async (workspaceId, projectId, draft) =>
  (
    await client.post<WorkTask>(
      `/api/workspaces/${pathId(workspaceId)}/projects/${pathId(projectId)}/tasks`,
      draft,
    )
  ).data
```

- [ ] **Step 2: Add error and permission helpers**

`task-errors.ts` exports `taskFieldError(error, fieldName)` using the same
case-insensitive `ApiError.errors` lookup as project forms.

`task-permissions.ts` exports:

```typescript
export function canManageTasks(role: WorkspaceRole) {
  return role === 'owner' || role === 'admin' || role === 'member'
}
```

- [ ] **Step 3: Extend outlet context with scope-checked insertion**

Add `addTask(task: WorkTask): boolean` to `TaskListRouteContext`. In
`ProjectTasksPage`, implement it with `useCallback`: reject responses whose
workspace or project IDs differ; otherwise append to the current list and
return true. Pass it through the existing Outlet context.

- [ ] **Step 4: Detect both detail and creation panels**

Replace the `taskId`-only panel modifier check with `useMatch` against the
absolute `.../tasks/*` path so both `tasks/:taskId` and `tasks/new` activate the
two-column layout.

- [ ] **Step 5: Verify and commit**

Run format, lint, and build, then commit:

```bash
git add client/web/src/api/task-api.ts client/web/src/features/tasks
git commit -m "feat(web): add task creation foundation"
```

---

### Task 2: New-task side-panel form and route

**Files:**
- Create: `client/web/src/features/tasks/components/TaskCreatePanel.tsx`
- Modify: `client/web/src/features/tasks/components/TaskDetailsPanel.tsx`
- Modify: `client/web/src/features/tasks/pages/ProjectTasksPage.tsx`
- Modify: `client/web/src/features/tasks/pages/TaskPages.scss`
- Modify: `client/web/src/routes/AppRoutes.tsx`

**Interfaces:**
- Consumes `TaskDraft`, `createTaskApi`, `TaskListRouteContext.addTask`,
  `canManageTasks`, and workspace refresh.

- [ ] **Step 1: Add the New task action**

Change the task-list heading to a flex header. Render a `New task` Button only
when `canManageTasks(workspace.role)` and the create route is not already open.
Navigate to the absolute `tasks/new` route.

- [ ] **Step 2: Build the controlled create panel**

`TaskCreatePanel` owns string form state for title, description, dates, and
estimate plus typed status and priority. Use `FormField`, `Input`, native select,
and textarea controls. Defaults are status `todo` and priority `none`.

Client validation must produce field errors for blank or over-300-character
title, due date before start date, and non-positive/non-integer estimate. Convert
empty optional values to null before calling `createTask`.

- [ ] **Step 3: Handle mutation results safely**

On success, call `addTask`. If it rejects the response scope, keep the form and
show `The server returned a task outside the current project.` Otherwise
navigate to the new task URL with router state `{ success: 'Task created.' }`.

Map server validation errors to fields. On 403, keep the draft mounted, disable
the controls, and explain that access changed. On 404, refresh workspaces and
return to `/app` only when the workspace is confirmed missing; otherwise keep
the form and report that the project is unavailable. Network and server failures
keep the form enabled for retry.

- [ ] **Step 4: Add keyboard and read-panel feedback**

Focus the create heading on mount. Close and Escape navigate to the project
route. Update `TaskDetailsPanel` to read optional router state and announce its
`success` string with `role="status"` above task details.

- [ ] **Step 5: Wire the static route**

Import `TaskCreatePanel` and add it before the parameter route:

```tsx
<Route path="tasks/new" element={<TaskCreatePanel />} />
<Route path="tasks/:taskId" element={<TaskDetailsPanel />} />
```

- [ ] **Step 6: Style the form and commit**

Reuse the existing task-panel surface. Add form grid, textarea/select, actions,
field sizing, alert, and mobile action styles using existing tokens. Run format,
lint, and build, then:

```bash
git add client/web/src/features/tasks client/web/src/routes/AppRoutes.tsx
git commit -m "feat(web): add new task panel"
```

---

### Task 3: Acceptance verification

- [ ] **Step 1: Run clean checks**

```bash
git status --short
npm --prefix client/web run format:check
npm --prefix client/web run lint
npm --prefix client/web run build
git diff --check
```

- [ ] **Step 2: Verify roles and keyboard behavior manually**

Check Owner/Admin/Member see the action and can submit with keyboard; Viewer
does not see it and a direct `/tasks/new` visit shows a permission message.
Check focus, Cancel, Escape, pending state, and duplicate-submit prevention.

- [ ] **Step 3: Verify validation and failures manually**

Check title length, date order, estimate, server validation, 403 draft
preservation, 404 project handling, and network retry.

- [ ] **Step 4: Verify successful insertion and regressions**

Confirm success navigates to the created detail, announces feedback, and adds
the task to the unchanged list. Recheck project editing, task reading, Members,
and account sessions.

- [ ] **Step 5: Inspect the branch**

Run `git diff --stat 9b31d56..HEAD`, `git log --oneline 9b31d56..HEAD`, and
`git status --short`. Commit only fixes required by verification.
