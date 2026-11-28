# SCRUM-40 Task Creation Modal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the task creation side panel with a centered, accessible modal while preserving its route, form state, validation, permissions, and API behavior.

**Architecture:** Keep `TaskCreatePanel` as the route component and add only modal lifecycle behavior there: backdrop dismissal, guarded Escape handling, and document scroll locking. Keep task detail in the existing grid side panel, while modal-specific styles position the create form above the unchanged project page.

**Tech Stack:** React 19, TypeScript 6, React Router 8, Sass, existing TempoDesk UI components.

## Global Constraints

- Keep `/app/workspaces/:workspaceId/projects/:projectId/tasks/new` and all existing task creation data flow unchanged.
- Add no dependency and no application-wide modal abstraction.
- Close via Close, Cancel, Escape, or backdrop click; backdrop and Escape do nothing while submitting.
- Use `role="dialog"`, `aria-modal="true"`, and the visible `New task` heading as the accessible name.
- Lock document scrolling while mounted and restore the prior inline overflow value on unmount.
- Keep the desktop dialog approximately 36 rem wide and collapse paired fields on narrow screens.
- The SCRUM-41 frontend test-infrastructure exception remains in effect; verify with format, lint, build, and manual behavior checks.

---

### Task 1: Convert task creation to a modal

**Files:**
- Modify: `client/web/src/features/tasks/components/TaskCreatePanel.tsx:1-332`
- Modify: `client/web/src/features/tasks/pages/ProjectTasksPage.tsx:18-23,125-128`
- Modify: `client/web/src/features/tasks/pages/TaskPages.scss:1-8,109-273`

**Interfaces:**
- Consumes: existing `TaskCreatePanel`, `submitting: boolean`, `close(): void`, and the task creation route outlet.
- Produces: modal DOM using `.td-task-modal` and `.td-task-modal__dialog`; no exported API changes.

- [ ] **Step 1: Preserve the task page width for the create route**

Keep the current create-route match, but apply the two-column modifier only to task details:

```tsx
<section
  className={`td-task-workspace${taskPanelMatch && !taskCreateMatch ? ' td-task-workspace--panel' : ''}`}
  aria-labelledby="tasks-heading"
>
```

- [ ] **Step 2: Replace heading focus with modal lifecycle behavior**

Remove `useRef` from the React import and delete `headingRef`. Keep the title input's existing `autoFocus`, then replace the current Escape effect with these two effects:

```tsx
useEffect(() => {
  function closeOnEscape(event: KeyboardEvent) {
    if (event.key === 'Escape' && !submitting) navigate(projectPath)
  }
  window.addEventListener('keydown', closeOnEscape)
  return () => window.removeEventListener('keydown', closeOnEscape)
}, [navigate, projectPath, submitting])

useEffect(() => {
  const previousOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  return () => {
    document.body.style.overflow = previousOverflow
  }
}, [])
```

This makes the title input the initial focus target and restores the exact prior inline body overflow value when the route leaves.

- [ ] **Step 3: Wrap the existing form in the dialog and backdrop**

Replace the return opening from:

```tsx
return (
  <aside className="td-task-panel" aria-labelledby="task-create-heading">
    <header className="td-task-panel__header">
      <h2 id="task-create-heading" ref={headingRef} tabIndex={-1}>
        New task
      </h2>
```

to:

```tsx
return (
  <div
    className="td-task-modal"
    onClick={(event) => {
      if (event.target === event.currentTarget && !submitting) close()
    }}
  >
    <aside
      className="td-task-modal__dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-create-heading"
    >
      <header className="td-task-panel__header">
        <h2 id="task-create-heading">New task</h2>
      </header>
```

Keep the existing Close button, permission alert, form fields, validation, and
submit behavior between the header and final closing tags. Replace the return
closing from:

```tsx
      )}
    </aside>
  )
```

to:

```tsx
      )}
    </aside>
  </div>
)
```

The `event.target === event.currentTarget` guard makes clicks inside the dialog inert without adding another event handler.

- [ ] **Step 4: Add modal styles without changing the detail panel**

Add the following block before `.td-task-panel`:

```scss
.td-task-modal {
  position: fixed;
  z-index: 10;
  inset: 0;
  display: grid;
  place-items: center;
  overflow-y: auto;
  padding: var(--space-6);
  background: rgb(15 23 42 / 45%);

  &__dialog {
    width: min(36rem, 100%);
    max-height: calc(100vh - var(--space-10));
    overflow: auto;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-large);
    padding: var(--space-5);
    background: var(--color-surface);
    box-shadow: var(--shadow-raised);
  }
}
```

Remove no `.td-task-panel` rules because task details still use them. Add the narrow-screen spacing adjustment inside the existing media query:

```scss
.td-task-modal {
  padding: var(--space-3);

  &__dialog {
    max-height: calc(100vh - var(--space-6));
  }
}
```

- [ ] **Step 5: Format and verify the deliverable**

Run:

```bash
npm --prefix client/web run format
npm --prefix client/web run lint
npm --prefix client/web run build
git diff --check
```

Expected: Prettier completes, ESLint exits 0, TypeScript/Vite build succeeds, and `git diff --check` prints nothing.

- [ ] **Step 6: Review modal-specific behavior**

Confirm from the diff that:

- the create route no longer adds `td-task-workspace--panel`;
- the title input still has `autoFocus`;
- the dialog has `role="dialog"`, `aria-modal="true"`, and `aria-labelledby`;
- backdrop and Escape checks include `!submitting`;
- scroll cleanup restores `previousOverflow`;
- task creation validation and API submission code are unchanged.

- [ ] **Step 7: Commit**

```bash
git add client/web/src/features/tasks/components/TaskCreatePanel.tsx \
  client/web/src/features/tasks/pages/ProjectTasksPage.tsx \
  client/web/src/features/tasks/pages/TaskPages.scss
git commit -m "fix(web): show task creation in modal"
```

### Task 2: Final verification checkpoint

**Files:**
- Verify only: `client/web/src/features/tasks/components/TaskCreatePanel.tsx`
- Verify only: `client/web/src/features/tasks/pages/ProjectTasksPage.tsx`
- Verify only: `client/web/src/features/tasks/pages/TaskPages.scss`

**Interfaces:**
- Consumes: the committed modal implementation from Task 1.
- Produces: fresh verification evidence and a clean worktree; no code interface.

- [ ] **Step 1: Run fresh automated checks after the commit**

Run:

```bash
npm --prefix client/web run format:check
npm --prefix client/web run lint
npm --prefix client/web run build
git status --short
```

Expected: formatting matches, ESLint exits 0, the production build succeeds, and `git status --short` prints nothing.

- [ ] **Step 2: Perform browser checks when localhost browser access is available**

Open an editable project and confirm: New task opens centered above a dimmed page; the task area keeps its full width; Title receives focus; clicking inside retains the modal; Close, Cancel, Escape, and backdrop close it; Escape and backdrop do not close during submission; mobile layout fits the viewport and scrolls within the dialog; successful creation opens the new task details.

If localhost browser access remains unavailable, record that limitation in the handoff instead of claiming these checks passed.
