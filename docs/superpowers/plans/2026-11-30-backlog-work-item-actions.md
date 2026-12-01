# Backlog Work Item Actions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal** — Give every live Backlog row a visible vertical ellipsis and add permission-aware work-item actions.

**Architecture** — A focused Base UI menu renders choices from the row and invokes Backlog callbacks. The page retains preview navigation, pending state and reloads. Editors reuse the existing task API and workspace member picker.

**Tech stack** — React, TypeScript, React Router, Base UI, Tabler Icons, SCSS and Playwright.

## Global constraints

- Follow the [approved Backlog design](../specs/2026-11-30-backlog-work-item-actions-design.md). Use `IconDotsVertical`, with the trigger visible by default at every viewport size.
- Keep Board actions and completed sprint history intact. The sprint API remains responsible for moving the parent and its children together.
- Use the existing permission checks, API concurrency, toast and pending behavior. Use stable selectors based on work-item keys.

---

## Task 1 — Persistent menu, preview, clipboard and sprint movement

**Files** — Create `client/web/src/features/projects/components/BacklogTaskActions.tsx`. Modify `client/web/src/features/projects/pages/ProjectBacklogPage.tsx`, `client/web/src/features/projects/pages/ProjectBacklogPage.scss` and `client/web/e2e/work-item-flow.spec.ts`.

**Interface** — Export `BacklogTaskActions` from the new file. Pass `task: WorkTask`, `destinations: { id: string | null; label: string }[]`, `pending: boolean`, `onMove(id: string | null): void` and `onCopy(value: string, kind: 'link' | 'key'): void`. The component resolves Open details from the current router location.

- [x] Update the existing Backlog browser scenario from `selectOption` to the menu. Assert the trigger exists before the first sprint, works on a subtask and retains Copy key/Copy link for a Viewer. Create a parent and child and exercise both move directions. After opening on a child, assert no sprint submenu and use Escape to verify focus returns to that trigger.

  ```ts
  const trigger = row.getByRole('button', { name: /^Actions for / })
  await expect(trigger).toBeVisible()
  await trigger.click()
  await page.getByRole('menuitem', { name: 'Move work item' }).hover()
  await page.getByRole('menuitem', { name: 'First sprint', exact: true }).click()
  ```

- [x] Start the isolated browser stack with `docker compose --env-file client/web/e2e/compose.env -p tempodesk-e2e up --build -d --wait web`. Run the existing Backlog scenario with `npm --prefix client/web run test:e2e -- --grep 'Backlog carries unfinished work'`. The old markup lacks the labeled action trigger.
- [x] Implement the menu with `Menu.Root`, `Menu.Trigger`, `IconButton`, `IconDotsVertical` and the existing Board popup vocabulary. Set the accessible name to Actions for followed by the task key. Use `Menu.SubmenuRoot` and `Menu.SubmenuTrigger` for sprint destinations, with a portalled positioner so it can flip near the viewport edge. Add styling in `ProjectBacklogPage.scss` for active submenu triggers, separators and pending mutations. Keep the trigger visible in a fixed-size endpoint of the row's metadata group.
- [x] Replace the native select. Build destinations only when `canAllocate && !task.parentTaskId`. Include Backlog for a sprint row, and active/draft sprints excluding the current one. Invoke `save(() => api.move(task, id), 'Work item moved.')`. Keep read items usable while mutations are pending.

  ```tsx
  const location = useLocation()
  const navigate = useNavigate()
  const detail = () => navigate(taskPreviewLocation(location, task), {
    state: { ...location.state, taskPreviewOrigin: location.key },
    preventScrollReset: true,
  })
  const copyLink = () => onCopy(new URL(taskPath(task), window.location.origin).href, 'link')
  ```

  Page-level copy uses `navigator.clipboard.writeText` and reports success or failure through the existing toast. Test actual key and link values with browser clipboard permissions or a clipboard stub. Verify Open details retains list location and reopening the list preserves active filters.

- [x] Rebuild the isolated stack and rerun the Backlog scenario. Verify the trigger is present without hover at desktop and narrow viewport widths.

## Task 2 — Edit and delete actions

**Files** — Modify `client/web/src/features/projects/components/BacklogTaskActions.tsx`, `client/web/src/features/projects/pages/ProjectBacklogPage.tsx`, `client/web/src/features/projects/pages/ProjectBacklogPage.scss`, `client/web/src/features/tasks/components/TaskMetadataEditors.tsx`, `client/web/src/api/task-api.ts` and `client/web/e2e/work-item-flow.spec.ts`. Create `client/web/src/features/projects/components/BacklogTaskActionDialog.tsx` for the three editor/confirmation modes.

**Interface** — Extend `BacklogTaskActions` with `canEdit: boolean`, `statuses: ProjectTaskStatus[]`, `onUpdate(patch: Partial<TaskDraft>): void` and `onDialog(kind: 'assignees' | 'estimate' | 'delete', trigger: HTMLElement): void`. Add `deleteTask(task: WorkTask): Promise<void>` to `TaskApi`. Resolve the selected task by ID from current Backlog data for every dialog render.

- [x] Extend browser checks for status and priority choices, adding and clearing an assignee, positive and cleared estimates, and delete cancel/confirm with parent cascade. For concurrency, intercept one row mutation with 409, assert a warning and a Backlog refresh, and verify the search stays set. Invoke the rerendered row's next action and confirm the latest version is used. Exercise keyboard submenu navigation and focus restoration on dialog dismissal.

  ```ts
  await trigger.click()
  await page.getByRole('menuitem', { name: 'Change priority' }).hover()
  await page.getByRole('menuitem', { name: 'High', exact: true }).click()
  await expect(row.getByText('High', { exact: true })).toBeVisible()
  ```

  The row may render priority as an accessible icon only. In that case assert the accessible label or read the updated task through the API, as existing work-item tests do.
- [x] Run `npm --prefix client/web run test:e2e -- --grep 'Backlog carries unfinished work'`. Expect missing edit and delete items before implementation.
- [x] Implement the status and priority submenus using loaded statuses and `TASK_PRIORITIES`/priority labels. Suppress write groups for Viewers. Disable the current option and pending writes. Call `taskApi.updateTask(task, patch)` through Backlog `save` for each selection.
- [x] Extract the existing assignee picker body and loading logic from `TaskMetadataEditors.tsx` into an exported `TaskAssigneePicker` shared by the existing popover and the Backlog dialog. Keep the current search, checked selections, clear and retry behaviors. In Backlog, apply edits through `replaceAssignees`, reload the task list with the existing revision path and keep the picker open while selecting. Keep task dialogs in their own state and give `save` an optional success callback for estimate and delete. Assignee changes keep the dialog open.
- [x] For estimate and deletion, use a Base UI dialog and return focus to the stored trigger when still in the document. The estimate form uses a number input labeled **Estimate (minutes)** and accepts a positive 32-bit integer or an empty value to clear. Use `null` for clearing and show validation before submitting. Confirm deletion with the task key/title and cascade wording for a parent. Only DELETE after confirmation.

  ```ts
  deleteTask: async (task) => {
    await client.delete(taskPath(task.workspaceId, task.id), {
      headers: { 'If-Match': `"${task.rowVersion}"` },
    })
  },
  ```

  On success reload the Backlog so deleted descendants disappear. On 409 update the rows through the existing refresh path. Keep list search, collapsed groups and scroll outside the dialog state.

- [x] Rebuild the isolated stack and rerun the Backlog scenario. Run `npm --prefix client/web run lint`, `npm --prefix client/web run build`, `npm --prefix client/web run format:check -- --end-of-line auto` and `git diff --check`. Verify the Board actions and sprint history using the work-item Playwright suite. Commit the delivered Backlog actions and tests.
