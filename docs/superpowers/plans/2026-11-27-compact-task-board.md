# Compact Task Board Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task by task. Use superpowers:subagent-driven-development if the user explicitly asks for delegated execution. Steps use checkbox syntax for tracking.

**Goal:** Make the project Tasks board compact and add status-aware creation, card actions, title search, and filters.

**Architecture:** Keep the complete, server-ordered task list in the Tasks page. Derive the visible board from that list and translate visual drop positions into anchors in the complete destination column. Reuse the current create and move APIs.

**Tech Stack:** React, TypeScript, React Router, Sass, Base UI, TempoDesk UI components.

## Global Constraints

- Use TempoDesk's existing typography, colors, icons, and focus styles.
- Target 17rem per column with compact gaps on desktop. Scroll the board horizontally on narrow screens.
- Preserve the existing permissions, task detail links, nested subtasks, row version checks, and save/retry feedback.
- Grouping, sprints, and custom columns are separate features.
- Use the repository's Node version in `.nvmrc`. Use focused Node assertions for the pure ordering and filter rules and verify the interactive behavior in a browser.

Approved design: [Compact Project Task Board](../specs/2026-11-27-compact-task-board-design.md).

---

### Task 1: Compact the board and add per-column creation

**Files**

- Modify `client/web/src/features/tasks/pages/TaskPages.scss` and `client/web/src/features/tasks/components/TaskList.tsx` for the layout and column footer.
- Modify `client/web/src/features/tasks/pages/ProjectTasksPage.tsx` and `client/web/src/features/tasks/components/TaskCreatePanel.tsx` for create navigation and status initialization.

**Interface:** Add `onCreate?: (status: TaskStatus) => void` to `TaskBoardProps`. Pass it only when the user can manage tasks. Both creation entry points use the same modal route.

- [ ] **Capture the baseline.** Open a project at desktop and narrow widths. Confirm the current full-width columns and that the global New task button selects To do. Open each existing task detail and note the current nested subtask links.
- [ ] **Add status-aware navigation.** In `ProjectTasksPage`, reuse the existing encoded path in one function. Pass `openCreate` to the board for authorized users when the create modal is closed. Make the existing header button call `openCreate()`.

```tsx
function openCreate(status?: TaskStatus) {
  const path = `/app/workspaces/${encodeURIComponent(workspace.id)}/projects/${encodeURIComponent(project.id)}/tasks/new`
  navigate(status ? `${path}?status=${encodeURIComponent(status)}` : path)
}
```

  Import `useSearchParams` alongside `useNavigate` in `TaskCreatePanel` and replace `useState(initialDraft)`:

```tsx
const [params] = useSearchParams()
const [draft, setDraft] = useState<FormDraft>(() => {
  const status = params.get('status')
  return {
    ...initialDraft,
    status: status === 'in_progress' || status === 'done' ? status : 'todo',
  }
})
```

- [ ] **Add the footer button.** Keep the tail element as the drop zone and render the button after its empty-column copy. Import `IconPlus` and the shared `IconButton`. Leave it unavailable during a move.

```tsx
{onCreate && (
  <IconButton
    className="td-task-board__add"
    size="small"
    aria-label={`Create task in ${taskStatusLabel(status)}`}
    disabled={moving}
    onClick={() => onCreate(status)}
  >
    <IconPlus />
  </IconButton>
)}
```

- [ ] **Apply the compact dimensions.** In the board grid use `grid-template-columns: repeat(3, 17rem)`, `justify-content: start`, `align-items: start`, `gap: var(--space-3)`, and `max-width: 100%`. Keep horizontal overflow local to the board. In `&__column`, replace the minimum height of 14rem with `min-height: 8rem` and use `padding: var(--space-2)`. Tighten task list gap and cards to `var(--space-2)`. Remove the card-level status text since the column already labels it. Give the add button a full-width dashed border with the existing border token. Replace the title's one-line rule:

```scss
&__title strong {
  display: -webkit-box;
  overflow: hidden;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
```

- [ ] **Verify.** Run `npm --prefix client/web run lint` and `npm --prefix client/web run build`. In a browser, open the modal from each column, confirm status defaults and remains editable, create a task, then confirm viewers have no add button. Check board-only scrolling and two-line titles at a 375px viewport.
- [ ] **Commit the four files** with `git commit -m "feat(tasks): compact the board and add column creation"`.

### Task 2: Replace the native move selector with a card menu

**Files**

- Create `client/web/src/features/tasks/components/TaskCardActions.tsx` for the menu markup.
- Modify `client/web/src/features/tasks/components/TaskList.tsx` and `client/web/src/features/tasks/pages/TaskPages.scss` for card integration and menu styles.

**Interface:** `TaskCardActions({ title, actions, disabled })` receives `actions: { label: string; run: () => void }[]`. The board computes each action's position and keeps ownership of `onMove`.

- [ ] **Add the menu using installed Base UI primitives.** Import `Menu` from `@base-ui/react/menu` and `IconDots` from `@tabler/icons-react`.

```tsx
type TaskCardActionsProps = {
  title: string
  actions: { label: string; run: () => void }[]
  disabled: boolean
}

export function TaskCardActions({ title, actions, disabled }: TaskCardActionsProps) {
  return (
    <Menu.Root>
      <Menu.Trigger
        className="td-task-board__action-trigger"
        aria-label={`Actions for ${title}`}
        disabled={disabled}
      >
        <IconDots aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={4} className="td-task-board__popup-positioner">
          <Menu.Popup className="td-task-board__popup">
            {actions.map(({ label, run }) => (
              <Menu.Item key={label} className="td-task-board__menu-item" onClick={run}>
                {label}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
```

- [ ] **Compute actions per card.** Replace the native select with the component as a sibling of the link. Pass `disabled={moving}`. Compute the entries only inside the authorized branch, where `move` is the captured `onMove` callback.

```tsx
const actions = [
  ...(index > 0
    ? [{ label: 'Move up', run: () => move(task, status, column[index - 1].id) }]
    : []),
  ...(index + 1 < column.length
    ? [{ label: 'Move down', run: () => move(task, status, column[index + 2]?.id ?? null) }]
    : []),
  ...statuses.filter((destination) => destination !== status).map((destination) => ({
    label: `Move to ${taskStatusLabel(destination)}`,
    run: () => move(task, destination, null),
  })),
]
```

  Style the trigger as a 2rem square in the top-right of the card, reserve that width in the title and keep the trigger focusable and visible on touch. Replace the old select styles. Style the portaled popup with the surface, border, radius and raised shadow tokens. Use `[data-highlighted]` for the menu item highlight and put the positioner above board content and below the task modal. Use the trigger as the focus target when the menu closes. For an action that changes columns, restore focus to the moved card's equivalent trigger after the authoritative list renders, with the Tasks heading (`tabIndex={-1}`) as a fallback if it is absent.
- [ ] **Verify.** Run `npm --prefix client/web run lint && npm --prefix client/web run build`. Use arrow keys, Enter, and Escape in the menu and confirm focus returns. Check within-column moves, cross-column moves, first/last action availability, touch, task detail links, and viewer permissions.
- [ ] **Commit the three files** with `git commit -m "feat(tasks): add compact card action menus"`.

### Task 3: Add search, filters, and filtered ordering

**Files**

- Create `client/web/src/features/tasks/task-board-view.ts` for pure view and anchor functions.
- Create `client/web/src/features/tasks/components/TaskBoardToolbar.tsx` for the controlled search and filter UI.
- Modify `client/web/src/features/tasks/pages/ProjectTasksPage.tsx` for view state and `client/web/src/features/tasks/components/TaskList.tsx` for visible cards and drag targets.
- Modify `client/web/src/features/tasks/pages/TaskPages.scss` for toolbar, popover and empty-state styles.

- [ ] **Create the feature checks first.** Use Node 22 to run the following from `client/web`. It initially fails on the missing module. Keep this command with the verification notes for the implementation.

```bash
node --input-type=module <<'NODE'
import assert from 'node:assert/strict'
import { matchesBoardView, nextBoardAnchor } from './src/features/tasks/task-board-view.ts'
const task = { title: 'Ship board', priority: 'high', assignees: [] }
assert.equal(matchesBoardView(task, { query: ' BOARD ', priorities: ['high', 'urgent'], assigneeIds: [null] }), true)
assert.equal(matchesBoardView(task, { query: 'board', priorities: ['low'], assigneeIds: [null] }), false)
assert.equal(matchesBoardView(task, { query: 'board', priorities: [], assigneeIds: ['user-a'] }), false)
assert.equal(matchesBoardView(task, { query: 'other', priorities: [], assigneeIds: [] }), false)
const column = ['hidden-start', 'a', 'hidden-gap', 'b', 'moving', 'hidden-end'].map((id) => ({ id }))
assert.equal(nextBoardAnchor(column, 'moving', 'a'), 'hidden-gap')
assert.equal(nextBoardAnchor(column, 'moving', 'b'), 'hidden-end')
assert.equal(nextBoardAnchor(column, 'moving', 'hidden-end'), null)
NODE
```

- [ ] **Implement the predicates and anchor.** Use a type-only import so the Node check can run directly.

```ts
import type { TaskPriority, WorkTask } from '../../api/task-api'

export type TaskBoardView = {
  query: string
  priorities: TaskPriority[]
  assigneeIds: (string | null)[]
}

export const emptyBoardView: TaskBoardView = {
  query: '', priorities: [], assigneeIds: [],
}

export function matchesBoardView(
  task: Pick<WorkTask, 'title' | 'priority' | 'assignees'>,
  view: TaskBoardView,
) {
  return task.title.toLowerCase().includes(view.query.trim().toLowerCase()) &&
    (view.priorities.length === 0 || view.priorities.includes(task.priority)) &&
    (view.assigneeIds.length === 0 ||
      (task.assignees.length === 0 && view.assigneeIds.includes(null)) ||
      task.assignees.some(({ userId }) => view.assigneeIds.includes(userId)))
}

export function nextBoardAnchor(
  column: readonly Pick<WorkTask, 'id'>[],
  movingId: string,
  afterId: string,
): string | null {
  const remaining = column.filter(({ id }) => id !== movingId)
  const index = remaining.findIndex(({ id }) => id === afterId)
  return index < 0 ? null : remaining[index + 1]?.id ?? null
}
```

- [ ] **Wire the toolbar and empty state.** Define `TaskBoardToolbarProps = { tasks: WorkTask[]; view: TaskBoardView; onChange: (view: TaskBoardView) => void }`. Use `Input type="search" aria-label="Search board" placeholder="Search board"` with `onChange={(event) => onChange({ ...view, query: event.target.value })}`. Use `Popover.Root/Trigger/Portal/Positioner/Popup` from `@base-ui/react/popover` for Filter. Display the count from `view.priorities.length + view.assigneeIds.length` when positive. Use native checkboxes wrapped by labels in Priority and Assignee fieldsets. Build the assignee choices from the full task list:

```tsx
const assignees = [...new Map(
  tasks.filter((task) => task.parentTaskId === null)
    .flatMap((task) => task.assignees)
    .map(({ userId, email }) => [userId, email] as const),
)].sort(([, left], [, right]) => left.localeCompare(right))
const priorities: TaskPriority[] = ['none', 'low', 'medium', 'high', 'urgent']

function toggle<T>(values: T[], value: T) {
  return values.includes(value)
    ? values.filter((selected) => selected !== value)
    : [...values, value]
}
```

  Use `taskPriorityLabel` for labels, and `null` for the Unassigned option. The Reset filters button sets both arrays to empty and retains `view.query`. In the Tasks page use `const [view, setView] = useState(emptyBoardView)`. Build the visible IDs without changing the full list:

```tsx
const visibleTaskIds = new Set(
  (tasks ?? [])
    .filter((task) => task.parentTaskId === null && matchesBoardView(task, view))
    .map((task) => task.id),
)
const hasViewControls = Boolean(view.query.trim() || view.priorities.length || view.assigneeIds.length)
```

  Pass `visibleTaskIds: ReadonlySet<string>` to `TaskBoard` and keep passing all current `tasks`. Render the toolbar with the loaded board, and if `hasViewControls && visibleTaskIds.size === 0` show “No matching tasks” and a “Clear search and filters” button that calls `setView(emptyBoardView)`. Keep all columns present. Style the toolbar with `display: flex; flex-wrap: wrap; gap: var(--space-2)`, and the portaled filter popup with the same surface and focus styles as the card menu.
- [ ] **Translate visible positions to real anchors.** In each board column keep `fullColumn` from the complete list and `const column = fullColumn.filter(({ id }) => visibleTaskIds.has(id))` for rendering. Keep the subtask map and source-column no-op check based on all tasks. In `BoardPosition` separate the visible marker from the actual request anchor:

```ts
type BoardPosition = {
  status: TaskStatus
  beforeTaskId: string | null
  markerBeforeId: string | null
}
```

  Keep the current midpoint hit-testing and skip the dragged card. Resolve the result this way, where `before` is the DOM card found by that hit test:

```ts
const markerBeforeId = before?.dataset.taskId ?? null
const last = column.filter(({ id }) => id !== dragged?.id).at(-1)
const beforeTaskId = markerBeforeId ??
  (last && dragged ? nextBoardAnchor(fullColumn, dragged.id, last.id) : null)
return { status, beforeTaskId, markerBeforeId }
```

  In preview compare both IDs, and use only `markerBeforeId` to render the insertion line, including the tail marker. Ignore drops directly on the dragged card in its source column by checking `event.target instanceof Element && event.target.closest('[data-task-id]')?.getAttribute('data-task-id') === dragged.id` before submitting and ending the drag. Keep Move up anchored to `column[index - 1].id` and change Move down to `nextBoardAnchor(fullColumn, task.id, column[index + 1].id)`. Keep explicit destination menu actions appending with `null`.
- [ ] **Verify and commit.** Rerun the Node assertions, then run `npm --prefix client/web run lint && npm --prefix client/web run build` and `git diff --check`. In a project, place hidden tasks before, between, and after two visible tasks. Verify drop-before, drop-after, same-card drop, empty-visible destination, and menu Up/Down. Clear the filters and reload to confirm the full order. Open and close both modals with filters set and confirm the view persists. Verify combined priorities/assignees, Unassigned, visible counts, empty results, reset behavior, and a simulated failed move or refresh. Stage the five files and commit with `git commit -m "feat(tasks): search and filter the project board"`.
