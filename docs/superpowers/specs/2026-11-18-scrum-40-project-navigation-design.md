# SCRUM-40 Project Navigation Design

## Scope

This is the first vertical slice of SCRUM-40. It adds workspace-scoped project
navigation, project listing, project details, and project create/edit flows.
Task lists, task details, subtasks, comments, activity, and My Work remain in
later slices.

Project archiving is not included in this slice because the approved UI scope
only covers creating and editing projects.

## Routes and navigation

- Add `/app/workspaces/:workspaceId/projects` for the project list.
- Add `/app/workspaces/:workspaceId/projects/:projectId` for project details.
- Add a `Projects` navigation item below `Overview` in the authenticated app
  sidebar.
- Keep the existing Overview, Members, workspace creation, and account session
  routes reachable.
- Continue using `key={workspace.id}` on `WorkspaceRoute` so changing the active
  workspace unmounts the project feature before the next workspace loads.

## Architecture

Add a project API module beside `workspace-api.ts`. It owns the project response
type and the list, read, create, and update requests. It uses the existing Axios
instance so token refresh and normalized API errors continue to work without a
second client.

Add a focused `features/projects` folder:

- `ProjectListPage` owns list loading and renders loading, empty, unavailable,
  and ready states.
- `ProjectDetailsPage` reads the selected route parameter, uses an item already
  loaded by the feature when available, and can load the project directly for a
  deep link.
- `ProjectForm` is shared by create and edit flows and owns its local draft.
- Small project-specific permission and error helpers keep role and API-status
  decisions out of presentation components.

Use React state and effects, the existing API context, UI kit, and SCSS
conventions. Do not add a state-management, form, modal, or data-fetching
dependency.

## Data flow

Entering the project list calls
`GET /api/workspaces/{workspaceId}/projects`. Selecting a project navigates to
its workspace-scoped detail route. A direct visit to a detail route calls
`GET /api/workspaces/{workspaceId}/projects/{projectId}` when no matching loaded
project is available.

Creating a project calls `POST /api/workspaces/{workspaceId}/projects`. On
success, the UI inserts the returned project into the alphabetically sorted list
and navigates to its details. Editing calls
`PATCH /api/workspaces/{workspaceId}/projects/{projectId}` with the changed name
and description and replaces the corresponding local item with the response.

Form drafts remain local while requests are pending and while the shared API
client refreshes an access token. A form resets or closes only after a successful
mutation. All mutation controls prevent duplicate submission.

## Permissions

All active workspace roles may view projects. Only Owner and Admin may create
or edit them, matching the backend `ManageProjects` policy. Member and Viewer
see project content without enabled mutation controls. The frontend check is a
usability hint; the backend remains authoritative and every mutation still
handles forbidden responses.

## Error and feedback behavior

- Loading uses the existing spinner and a status announcement.
- An empty list explains that the workspace has no projects. Owner and Admin
  receive the create action; Member and Viewer receive read-only copy.
- Validation errors from HTTP 400 appear next to their matching field while the
  draft remains unchanged.
- HTTP 401 continues through the existing one-time token refresh and retry.
- HTTP 403 keeps the draft, disables or removes mutation controls, and explains
  that access changed.
- A missing project returns a safe not-found state with a link to the project
  list. A missing workspace refreshes workspace access and returns to `/app`.
- Network and server failures preserve current data and drafts and provide a
  retry action.
- Successful and failed mutations use accessible status and alert regions.

## User interface

The project list page has a heading, short description, and an Owner/Admin-only
`New project` button. Each project is a keyboard-accessible link showing its
name, a compact description, and updated time.

The shared create/edit form contains a required name and optional description.
It supports native keyboard submission and exposes pending state through the
existing button component. The details page shows the project name and
description plus an Owner/Admin-only `Edit` action. It does not render fake task
controls or placeholder task functionality before the task slice exists.

The pages reuse the app shell, UI kit, spacing, typography, focus styles, and
responsive conventions already established by the workspace feature.

## Verification

The current frontend has no test runner or `test` script, and SCRUM-41 owns the
automated acceptance-test infrastructure. With explicit approval, this slice
does not introduce Vitest or Testing Library. Verification is:

```bash
npm --prefix client/web run format:check
npm --prefix client/web run lint
npm --prefix client/web run build
```

Manual checks cover workspace switching, direct project URLs, Owner/Admin
mutations, Member/Viewer read-only behavior, keyboard submission, duplicate
submission prevention, validation, forbidden, not-found, and retry states.

## Later SCRUM-40 slices

1. Task list and read-only task detail panel.
2. Task creation/editing, assignees, labels, row-version mutations, and conflict
   recovery.
3. One-level subtasks, comments, and compact activity history.
4. My Work grouping and navigation.
5. Cross-slice accessibility, error-state, and regression hardening.
