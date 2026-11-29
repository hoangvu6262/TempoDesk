# Task Board dnd kit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Board's native drag handlers with whole-card dragging through dnd kit.

**Architecture:** React sortable items use the task link as the activation surface. Columns register drop targets and the Board converts drag results into the existing status and anchor contract. The server remains authoritative for ordering.

**Tech Stack:** React, @dnd-kit/react, @dnd-kit/dom, @dnd-kit/helpers, TypeScript, Playwright.

## Global Constraints

- Follow the [approved Board drag design](../specs/2026-11-29-board-dnd-kit-design.md).
- Preserve the task API, first-class task links, status settings, menus and role permissions.

---

### Task 1: Switch the drag interaction

**Files**

- Modify `client/web/package.json` and `client/web/package-lock.json`.
- Modify `client/web/src/features/tasks/components/TaskList.tsx` and `client/web/src/features/tasks/pages/TaskPages.scss`. Reuse the existing anchor helper in `client/web/src/features/tasks/task-board-view.ts`.
- Extend `client/web/e2e/work-item-flow.spec.ts`.

- [x] Add a regression check that the existing task link starts a drag on
  Space and cancels on Escape, and continues to open on Enter. Run Chrome
  Playwright with `--grep 'Custom Board status'` and confirm the native drag
  implementation fails keyboard pickup.

  ```ts
  await card.press('Space')
  await expect(card.locator('..')).toHaveAttribute('data-dragging', 'true')
  await page.keyboard.press('Escape')
  await expect(card.locator('..')).not.toHaveAttribute('data-dragging', 'true')
  ```

- [x] Install the dnd kit packages. Wrap the Board in `DragDropProvider`, use
  `useSortable` with task IDs and status groups, and use `useDroppable` for
  columns. Configure a distance for mouse input, a hold for touch, and Space
  for keyboard pickup and drop. Attach activation to the existing link.
- [x] Resolve the destination to a visible insertion slot. Convert the slot
  to the next visible task's ID, or to the full-column successor of the last
  visible task. Skip canceled and unchanged moves. Call the existing
  `onMove(task, statusId, beforeTaskId)` and retain its refresh and toast.
- [x] Replace native Playwright drag interactions with stepped mouse
  gestures. Verify conflict recovery, keyboard activation and drop, click
  navigation, filtered order after reload, and touch pickup versus scrolling.
- [x] Run frontend formatting, lint, build, and the Playwright work-item suite.
  Commit the verified implementation and plan together.
