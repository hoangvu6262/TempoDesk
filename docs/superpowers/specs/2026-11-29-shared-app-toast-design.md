# Shared application toast

## Behavior

Mount one toast provider and viewport above the app routes. Render the viewport
in a portal at the bottom right of the browser, above the Board and task
dialogs. Constrain its width to the viewport on small screens. Reuse Base UI's
existing toast primitives and TempoDesk's alert colors, spacing, and controls.

Feature code sends a short message with a success or error variant to the
shared provider. Toasts persist as task dialogs open or close and as the user
navigates between routes. They are announced to assistive technology, dismiss
automatically, and offer a keyboard-accessible close button.

## First consumers

Route task create, edit, inline actions, and Board moves through the shared
toast. Send creation and edit notifications from the operation that saves the
task so opening or reloading a route cannot replay a saved notification.
Remove the Task Preview-specific toast and the Board's transient move feedback.
Keep field validation, reload prompts for stale edits, and unavailable-page
alerts in context.

## Verification

Exercise creation, inline edits, and Board moves in the browser. Verify that
each action shows one notification, the viewport remains visible after closing
Task Preview, and the user can dismiss a toast. Verify that a failed move
produces an error toast and the Board reloads authoritative task data. Run
frontend formatting, lint, and production build checks.
