# SCRUM-51 Calendar Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans and track progress with the checkboxes below.

**Goal:** Schedule and edit work sessions from the existing project Calendar, with week/list views and a personal filter.

**Architecture:** Keep the current project route and its shared task data and preview. Put Calendar-specific UI in a separate component, use the existing Axios runtime for SCRUM-50 requests, and keep form state in the dialog.

**Tech Stack:** React, TypeScript, Axios, Base UI, Sass, Playwright, SCRUM-50 ASP.NET Core API.

## Constraints

- Follow [AGENTS.md](../../../AGENTS.md) and the [approved design](../specs/2026-12-08-scrum-51-calendar-design.md). Use the shared fields, selects, buttons, feedback and dialog patterns. Keep the current form approach for this feature.
- SCRUM-50 provides the project-scoped list, task-scoped create, and project-scoped update routes. Preserve task start dates, due dates and estimates. Never interpret the client-side role or token payload as an authorization decision.
- Keep Summary, Timeline and Task Preview behavior. Calendar links refer to scheduled tasks. Month/day views, multi-assignee sessions, drag and drop, and realtime remain in later tickets.

## Task 1 — Calendar reads, navigation and Task Preview

**Files:** Create `client/web/src/api/work-session-api.ts`, `client/web/src/features/projects/components/ProjectCalendar.tsx`, `client/web/src/features/projects/components/ProjectCalendar.scss`, and `client/web/src/features/projects/calendar-dates.ts`. Update `client/web/src/features/projects/pages/ProjectWorkPage.tsx`. Test in `client/web/e2e/project-calendar.spec.ts`.

- [ ] Use `client/web/e2e/project-summary.spec.ts` as the fixture pattern. Stub `GET .../work-sessions` with a scheduled task, a session crossing local midnight, and a second project or week response. Use `page.clock.setFixedTime(new Date('2026-12-08T10:00:00Z'))` and `test.use({ timezoneId: 'Europe/Berlin' })`. Assert Week shows the cross-midnight session in both day groups, List shows it once, and Next week queries a new range. Run `npm --prefix client/web run test:e2e -- project-calendar.spec.ts` and confirm the Calendar assertions fail before implementation.
- [ ] Define `WorkSession` from `WorkSessionSummary`, and export `workSessionApi(client, workspaceId, projectId)` with `list(from: string, to: string, signal?: AbortSignal): Promise<WorkSession[]>`, `create(taskId: string, draft: WorkSessionDraft): Promise<WorkSession>`, and `update(sessionId: string, rowVersion: number, draft: WorkSessionDraft): Promise<WorkSession>`. Copy the quoted `If-Match` convention from `project-sprint-api.ts`. `WorkSessionDraft` contains `assignedUserId`, `plannedStart`, and `plannedEnd` as strings.
- [ ] Implement `localWeekStart(date: Date): Date` and `addLocalDays(date: Date, days: number): Date`. Use local date setters for calendar arithmetic and `toISOString()` for API boundaries. Use half-open intersections when assigning a session to each day. Create `ProjectCalendar({ workspace, project, tasks })`, load the selected week using an abortable request, and ignore responses for older loads. Share the same results between Week and List. Render `TaskPreviewLink`, preserve the existing preview outlet, and use existing UI components and tokens. Keep loading, retry, empty and timezone states explicit.
- [ ] In `client/web/src/features/auth/state/AuthContext.ts` and `AuthProvider.tsx`, expose `userId: string | null` from the current access token's `sub` for display filtering. The issuer already sets `sub`. Decode safely, clear it on logout, and return null for malformed fixtures. Disable the Mine option when identity is unavailable. Use `createWorkspaceApi(client).listMembers(workspace.id)` for labels, fall back gracefully when a historical assignee is absent, and compare `assignedUserId` with `userId` for Mine. Extend browser coverage for Mine versus Team. Verify this task with the same Playwright command.

## Task 2 — Create, edit and recover from errors

**Files:** Create `client/web/src/features/projects/components/WorkSessionDialog.tsx`. Update `ProjectCalendar.tsx`, `ProjectCalendar.scss`, `calendar-dates.ts`, and `client/web/e2e/project-calendar.spec.ts`.

- [ ] Extend the test to use `getByRole('button', { name: 'New work session' })` and a `Work session` dialog. Drive task selection, member selection and local start/end inputs. In route fixtures accept two POSTs for one task, return a changed row version on successful PUT, and assert `request.headers()['if-match']` equals the quoted original version. Verify two sessions display after reload. Add stale-version, error retention, invalid-time, overlap-warning and Viewer cases. Run the focused test to confirm the missing form behavior fails.
- [ ] Build the dialog with Base UI `Dialog`, shared `FormField`, `SearchSelect`, `Select`, `Input`, `Alert` and buttons. Reuse `canManageTasks` for write controls and workspace member options for assignees. Select the task only on create and show its label on edit. Convert local date-time values to UTC on submission. Validate required values, end after start, and nonexistent DST local times by round-tripping the input. Compare same-assignee overlaps with `otherStart < draftEnd && otherEnd > draftStart`, excluding the current session ID. Keep the warning informational.
- [ ] Hold the draft and original version until the API confirms success. Use the existing `ApiError` field mapping pattern from `project-errors.ts`. Refresh the week after success. On 409, keep the draft, reload the week, and require the user to confirm the reloaded version before retry. If the session is absent from the refreshed week, explain this and disable retry in that dialog. Verify the focused browser tests pass.

## Task 3 — Regression and handoff

- [ ] Update the Summary/Calendar/Timeline preview scenario in `client/web/e2e/work-item-flow.spec.ts`. Use the existing task creation setup, schedule the task for the displayed week in Calendar, and open preview from the session in Calendar. Keep the current preview coverage for Summary and Timeline.
- [ ] Build and lint with `npm --prefix client/web run build` and `npm --prefix client/web run lint`. Use the isolated Compose browser stack documented in `client/web/README.md` and run `npm --prefix client/web run test:e2e -- project-calendar.spec.ts work-item-flow.spec.ts`. Confirm the migration is present on the test stack, both commands pass, and `git diff --check` is clean. Review that Calendar reuses the controls, loading indicators and task links specified in `AGENTS.md`.
