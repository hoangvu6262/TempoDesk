# Project FullCalendar Implementation Plan

> Use Superpowers Executing Plans and the [approved design](../specs/2026-12-08-fullcalendar-project-calendar-design.md).

1. In `client/web/e2e/project-calendar.spec.ts`, exercise changing to Month, navigating via the date-range picker, and using Today without switching views. Add a time-grid click test that verifies the session draft receives the selected start time. Run Playwright against the current Calendar and confirm the new controls are absent.
2. Install FullCalendar React, core, time grid, day grid, list and interaction packages at the same version. Replace the hand-built layout in `client/web/src/features/projects/components/ProjectCalendar.tsx` with FullCalendar views and use `datesSet` to request the visible exclusive date range via the existing API. Keep session filtering, focus and mutation handling. Pass selected start/end dates into `WorkSessionDialog.tsx` and retain the default times for all-day selections.
3. Add `CalendarDatePicker.tsx` for the mini month and two-month popover. Use the shared buttons and selects. Synchronize the active range and jump through FullCalendar's date API. Style the layout in `ProjectCalendar.scss` with TempoDesk's theme tokens and collapse the columns at narrow widths.
4. Run frontend lint/build and Calendar Playwright tests. Confirm the Task Preview scenario in `client/web/e2e/work-item-flow.spec.ts` opens a task from a persisted session on the isolated E2E stack.
