# SCRUM-40 Task Creation Modal Design

## Scope

This design changes the existing top-level task creation form from an inline
side panel to a centered modal dialog. The route, fields, permissions,
validation, request handling, and successful task insertion from the approved
task creation design remain unchanged.

Task editing, assignees, labels, subtasks, comments, activity, and My Work are
outside this change.

## Route and page layout

The existing
`/app/workspaces/:workspaceId/projects/:projectId/tasks/new` route continues to
render the creation form. Opening this route places a modal above the project
page instead of adding a second task-workspace column. The task list remains at
its normal width behind the modal.

No new dependency or reusable application-wide modal abstraction is added.
The task creation component owns the small amount of dialog-specific behavior
needed by this flow.

## Dialog behavior

- Center the dialog in the viewport over a translucent backdrop.
- Keep the dialog within the viewport and scroll its contents when necessary.
- Close through the Close button, Cancel button, Escape key, or a click on the
  backdrop.
- Do not close when a user clicks inside the dialog.
- While a create request is pending, disable backdrop and Escape dismissal so
  an accidental action cannot hide an in-flight form.
- Preserve route navigation as the single close mechanism: every successful
  dismissal returns to the active project URL.
- Lock document scrolling while the dialog is mounted and restore the previous
  overflow value when it unmounts.

The existing success flow remains unchanged: after creation, navigation
replaces the modal route with the new task detail route and announces
`Task created.`

## Accessibility and responsive layout

The modal container uses `role="dialog"`, `aria-modal="true"`, and references
the visible `New task` heading. The title input remains the initial focus
target. Existing field labels, validation relationships, alert semantics, and
button loading state remain intact.

The desktop dialog is approximately 36 rem wide. On narrow screens it uses the
available viewport width with a small outer margin. The form's paired fields
continue to collapse into one column on small screens.

## Styling

Add a fixed, full-viewport backdrop above the page content. The dialog reuses
the existing task panel border, radius, surface, spacing, and shadow tokens,
but no longer uses sticky positioning or participates in the task-workspace
grid. Remove the create route from the grid modifier; task detail may continue
to use the existing side-panel layout.

## Verification

The approved SCRUM-41 frontend test-infrastructure exception remains in effect.
Automated verification is:

```bash
npm --prefix client/web run format:check
npm --prefix client/web run lint
npm --prefix client/web run build
```

Manual verification covers centered desktop and mobile layout, unchanged task
page width, title focus, Close, Cancel, Escape, backdrop dismissal, inside-click
retention, scroll lock and restoration, pending-request dismissal protection,
validation, error draft preservation, and successful navigation.
