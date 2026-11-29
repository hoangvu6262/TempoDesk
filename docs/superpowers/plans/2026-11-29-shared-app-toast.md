# Shared Application Toast Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver task notifications through one app-level toast viewport.

**Architecture:** Wrap routes in Base UI's `Toast.Provider` and mount a fixed, portaled viewport alongside the routes. Task actions write to the provider at the point of mutation.

**Tech Stack:** React, Base UI, Sass, Playwright.

## Global Constraints

- Follow the [approved toast design](../specs/2026-11-29-shared-app-toast-design.md).
- Preserve task form validation, conflict recovery, and page-level availability alerts.
- Use the installed Base UI primitives and the existing browser test stack.

---

### Task 1: Move task feedback into the shared viewport

**Files**

- Create `client/web/src/app/AppToasts.tsx` and `client/web/src/app/AppToasts.scss`.
- Modify `client/web/src/App.tsx`.
- Modify `client/web/src/features/tasks/components/TaskCreatePanel.tsx`, `client/web/src/features/tasks/components/TaskDetailsPanel.tsx`, and `client/web/src/features/tasks/pages/ProjectTasksPage.tsx`.
- Remove the obsolete toast styles from `client/web/src/features/tasks/pages/TaskPages.scss`.
- Extend `client/web/e2e/work-item-flow.spec.ts`.

- [x] Create a task, close its details, then assert the notification survives and can be dismissed:

  ```ts
  await page.getByRole('button', { name: 'Close task details' }).click()
  await expect(page.getByText('Task created.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Dismiss notification' }).click()
  await expect(page.getByText('Task created.', { exact: true })).toHaveCount(0)
  ```

  Cover an inline edit and a Board move conflict in the same work-item suite.
  Run `E2E_BROWSER_CHANNEL=chrome npm run test:e2e -- --grep 'Custom Board status'`
  from `client/web` and verify the old toast disappears when the panel closes.
- [x] Mount the provider in `App.tsx`. Render each `Toast.Root` from the shared
  manager in `Toast.Portal` and `Toast.Viewport`. At mutation call sites use
  `add({ title: message, type: 'success' })` for success and
  `add({ title: message, type: 'error', priority: 'high' })` for errors.
  Emit save feedback before navigation and remove the previous route-state
  payload and panel-only state. Keep the Board refresh after move success or
  failure.
- [x] Run frontend format, lint, production build and all Playwright
  work-item flows. Verify the toast is visible while dialogs are open, and
  can be dismissed after they close. Commit the plan, code and tests together.
