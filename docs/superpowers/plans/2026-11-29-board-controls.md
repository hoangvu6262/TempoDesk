# Compact Board Controls Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put icon actions where they apply and reuse TempoDesk's Select for status settings.

**Architecture:** The Board owns its two settings entry points. Both open the same side panel, and the Add status entry point is the last item in the Board scroller. The palette styles serve both Board markers and Select swatches.

**Tech Stack:** React, Base UI, Sass, Playwright.

## Global Constraints

- Follow the [approved Board controls design](../specs/2026-11-29-board-controls-design.md).
- Preserve status mutations, ordering, permissions, and task drag-and-drop.

---

### Task 1: Place controls and update status forms

**Files**

- Modify `client/web/src/features/tasks/pages/ProjectTasksPage.tsx` and `TaskPages.scss`.
- Modify `client/web/src/features/tasks/components/TaskList.tsx` and `BoardSettings.tsx`. Rename the existing `TaskDetailIconAction.tsx` helper to `TaskIconAction.tsx` in the same directory and update its callers.
- Update `client/web/e2e/work-item-flow.spec.ts`.

- [x] Require Add status inside the Board scroller and verify its tooltip.
  Assert that the settings dialog touches the right viewport edge. In the add,
  edit and delete forms, open the combobox and click its option. Verify that
  a selected color and its list option both show a swatch.

  ```ts
  const addStatus = page.locator('.td-task-board').getByRole('button', { name: 'Add status' })
  await expect(addStatus).toBeVisible()
  await page.getByRole('combobox', { name: 'Category' }).click()
  await page.getByRole('option', { name: 'In progress', exact: true }).click()
  ```

  Run the existing Chrome Playwright test with `--grep 'Custom Board status'`.
  The old layout fails because Add status is in the toolbar.
- [x] Use the existing tooltip icon-button helper for both toolbar actions and
  for the Board's trailing action. Put the leading toolbar group and right
  action group in one wrapping row. Move Board settings to a right-aligned
  Base UI dialog and retain existing form and mutation state. Use the shared
  `FormField` and `Select` for each picker and a rectangular color element in
  `SelectOption.icon` so the list and trigger share the same palette.
- [x] Run frontend format, lint, build, and all Playwright work-item tests.
  Commit the plan, UI changes, and updated tests together.
