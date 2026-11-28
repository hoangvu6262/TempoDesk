# SCRUM-40 Task Creation Design

## Scope

This is SCRUM-40 slice 3a. It adds the missing `New task` action and a
keyboard-accessible side-panel form for creating top-level tasks in the active
project.

Task editing and row-version conflict recovery, assignee and label mutations,
subtask mutations, comments, activity, and My Work remain in later slices.

## Route and permissions

- Add
  `/app/workspaces/:workspaceId/projects/:projectId/tasks/new` for the create
  panel.
- Place `New task` beside the `Tasks` heading.
- Show the action to Owner, Admin, and Member, matching the backend
  `ManageTasks` permission.
- Viewer remains read-only and does not see the action.
- Backend authorization remains authoritative; the create request still handles
  forbidden responses.

## Form

The side-panel form contains:

- required title;
- optional description;
- status, defaulting to `todo`;
- priority, defaulting to `none`;
- optional start date;
- optional due date;
- optional estimate in minutes.

The form supports native keyboard submission. Its draft remains local while a
request is pending, while the shared API client refreshes an access token, and
after validation, forbidden, or network failures. Pending or revoked access
disables submission and prevents duplicate requests. Cancel and Escape return
to the project route.

## Data flow

Submit calls
`POST /api/workspaces/{workspaceId}/projects/{projectId}/tasks`. Empty optional
text, date, and estimate fields are sent as `null`. A successful response is
added to the task-list state without reloading the project, and navigation moves
to the new task's detail URL.

The task-list outlet context exposes an `addTask(task)` callback. It accepts a
response only when its `workspaceId` and `projectId` match the active route,
then appends it to the current list. This preserves workspace and project
isolation even if an unexpected response is returned.

## Validation and errors

Client validation checks:

- title is not blank and does not exceed 300 characters;
- due date is not before start date;
- estimate is either empty or a positive integer.

Server validation errors remain authoritative and map to their matching field.
HTTP 401 continues through shared token refresh and retry. HTTP 403 preserves
the draft, disables submission, and explains that access changed. HTTP 404
refreshes workspace state: a confirmed missing workspace returns to `/app`;
otherwise the form reports that the project is unavailable. Network and server
errors preserve the draft and allow another submit attempt.

All request failures use alert semantics and all successful creation feedback
is announced on the destination task detail route.

## User interface and accessibility

The create form reuses the existing task panel surface and project UI tokens.
Its heading receives focus when the route opens. Every control has a visible
label and field-specific error relationship. The Close button and Escape use
the same project-route navigation as the read-only panel.

On narrow screens the panel remains stacked below the task list. No modal,
third-party form package, or new dependency is added.

## Verification

The previously approved SCRUM-41 test-infrastructure exception remains in
effect. Automated verification is:

```bash
npm --prefix client/web run format:check
npm --prefix client/web run lint
npm --prefix client/web run build
```

Manual checks cover Owner/Admin/Member creation, Viewer read-only behavior,
keyboard submission, Cancel, Escape, validation, duplicate-submit prevention,
403 draft preservation, network retry, task-list insertion, and navigation to
the created task. Existing project create/edit, task reading, Members, and
account session routes remain reachable.
