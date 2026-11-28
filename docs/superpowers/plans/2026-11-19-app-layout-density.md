# Application Layout Density Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Widen authenticated work surfaces and reduce page-level vertical spacing to the approved moderate density.

**Architecture:** Adjust the authenticated shell once for shared width and padding, then reduce only top-level section gaps in the page-specific Sass files. Preserve component-local padding, responsive stacking, typography, routes, and behavior.

**Tech Stack:** Sass, existing TempoDesk design tokens, React/Vite build pipeline.

## Global Constraints

- Increase the authenticated desktop content maximum from `72rem` to `88rem`.
- Use `var(--space-8) var(--space-6)` for desktop main padding and `var(--space-6) var(--space-5)` at widths up to `720px`.
- Align authenticated header content with the shared main container.
- Use `var(--space-6)` for the approved page-level vertical gaps.
- Keep narrow form-page limits, sidebar dimensions, typography, component-local padding, touch targets, and existing breakpoints unchanged.
- Add no dependency, route change, component abstraction, or runtime behavior.
- The SCRUM-41 frontend test-infrastructure exception remains in effect; verify with format, lint, build, and manual layout comparison.

---

### Task 1: Tighten shared and page-level layout spacing

**Files:**
- Modify: `client/web/src/app/AuthenticatedAppShell.scss:61-103`
- Modify: `client/web/src/features/projects/pages/ProjectPages.scss:1-46`
- Modify: `client/web/src/features/tasks/pages/TaskPages.scss:1-5`
- Modify: `client/web/src/features/workspaces/components/WorkspaceManagement.scss:1-3`
- Modify: `client/web/src/features/workspaces/pages/WorkspacePages.scss:17-20`
- Modify: `client/web/src/features/sessions/SessionManagementPage.scss:2-8`

**Interfaces:**
- Consumes: existing spacing tokens `--space-4`, `--space-5`, `--space-6`, and `--space-8`.
- Produces: updated layout styles only; no TypeScript or exported interface changes.

- [ ] **Step 1: Widen and align the authenticated shell**

In `AuthenticatedAppShell.scss`, replace the header padding and header child layout with:

```scss
&__header {
  display: flex;
  min-height: 4.5rem;
  align-items: center;
  border-bottom: 1px solid var(--color-border);
  padding: var(--space-4) 0;
  background: var(--color-surface);
}

&__header > div {
  display: grid;
  width: min(100%, 88rem);
  margin: 0 auto;
  padding: 0 var(--space-6);
  gap: var(--space-1);
}
```

Replace the shared main rule with:

```scss
&__main {
  width: min(100%, 88rem);
  margin: 0 auto;
  padding: var(--space-8) var(--space-6);
}
```

Inside the existing `max-width: 720px` media query, replace the header and main overrides with:

```scss
&__header > div {
  padding: 0 var(--space-5);
}

&__main {
  padding: var(--space-6) var(--space-5);
}
```

The header itself keeps its desktop vertical padding and no longer needs a
mobile override because only the inner horizontal padding changes.

- [ ] **Step 2: Reduce Project and Tasks page-level gaps**

In `ProjectPages.scss`, apply these exact declarations:

```scss
.td-project-page {
  max-width: 56rem;

  &--wide {
    max-width: none;
  }

  &__header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-5);
    margin-bottom: var(--space-6);
  }

  &__back {
    display: inline-block;
    margin-bottom: var(--space-4);
  }
}
```

Keep all unlisted declarations inside `.td-project-page` unchanged. In
`TaskPages.scss`, change only the task workspace top margin:

```scss
.td-task-workspace {
  display: grid;
  gap: var(--space-6);
  margin-top: var(--space-6);
}
```

- [ ] **Step 3: Reduce Members, workspace form, and Sessions page gaps**

In `WorkspaceManagement.scss`, change the top-level declaration to:

```scss
.td-workspace-management {
  display: grid;
  gap: var(--space-6);
}
```

In `WorkspacePages.scss`, keep the intro's top margin and change only its
bottom margin:

```scss
&__intro {
  margin: var(--space-3) 0 var(--space-6);
  color: var(--color-text-muted);
}
```

In `SessionManagementPage.scss`, change the page header spacing to:

```scss
&__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-6);
  margin-bottom: var(--space-6);
}
```

- [ ] **Step 4: Format and verify the CSS deliverable**

Run:

```bash
npm --prefix client/web run format
npm --prefix client/web run lint
npm --prefix client/web run build
git diff --check
```

Expected: Prettier completes, ESLint exits 0, TypeScript/Vite build succeeds,
and `git diff --check` prints nothing.

- [ ] **Step 5: Review the exact scope**

Confirm from the diff that only the six listed Sass files changed, the main
maximum is `88rem`, wide project pages have no extra maximum, page-level gaps
use `var(--space-6)`, and no card/input/button/modal/list-item padding changed.

- [ ] **Step 6: Commit**

```bash
git add client/web/src/app/AuthenticatedAppShell.scss \
  client/web/src/features/projects/pages/ProjectPages.scss \
  client/web/src/features/tasks/pages/TaskPages.scss \
  client/web/src/features/workspaces/components/WorkspaceManagement.scss \
  client/web/src/features/workspaces/pages/WorkspacePages.scss \
  client/web/src/features/sessions/SessionManagementPage.scss
git commit -m "fix(web): tighten authenticated page spacing"
```

### Task 2: Final verification checkpoint

**Files:**
- Verify only: the six Sass files changed in Task 1.

**Interfaces:**
- Consumes: the committed layout-density changes from Task 1.
- Produces: fresh verification evidence and a clean worktree; no code interface.

- [ ] **Step 1: Run fresh automated checks after commit**

Run:

```bash
npm --prefix client/web run format:check
npm --prefix client/web run lint
npm --prefix client/web run build
git status --short
```

Expected: formatting matches, ESLint exits 0, the production build succeeds,
and `git status --short` prints nothing.

- [ ] **Step 2: Perform browser comparison when localhost access is available**

Compare Project details, Members, Sessions, Projects list, workspace creation,
and the task creation modal at desktop and mobile widths. Confirm aligned
header/main edges, wider work surfaces, moderate section spacing, preserved
narrow-form readability, unchanged control padding, and no horizontal overflow.

If localhost browser access remains unavailable, record that limitation in the
handoff instead of claiming the visual checks passed.
