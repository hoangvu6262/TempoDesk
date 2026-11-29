# Task Board drag and drop with dnd kit

## Interaction

Use `@dnd-kit/react` for top-level task cards on the project Board. The whole
card is the drag surface, including the existing task link. A mouse click or
quick tap still opens task details. Begin pointer dragging after a short
movement on mouse input or a short hold on touch so ordinary scroll gestures
remain available. The card's action menu and subtask controls retain their own
interactions.

On the focused task link, Enter opens the task and Space starts a drag.
Arrow keys move the pickup, Space drops it, and Escape cancels. Keep the
existing menu actions as a separate way to move a task. Subtasks continue
following their parent card, and status-column order remains managed in Board
settings. Viewer remains read-only.

## Ordering and persistence

Use the React sortable hooks for cards grouped by status and a droppable target
for each column, including empty columns. Convert the final visible position
into the existing `statusId` and `beforeTaskId` API inputs. When filtering,
resolve the position after the last visible card against the full column so
hidden cards retain their relative order. Ignore canceled or unchanged drops.

Reuse the existing Board move request, conflict message, authoritative refresh,
and server ordering. Preserve an insertion cue and the existing task-card
navigation. Defer updating the persisted task order until drop.

## Verification

Exercise mouse drag within a column, between columns and into an empty column.
Check filtered placement and order after reload, a keyboard drag, and that
click, Enter, the action menu and cancel still work. Verify that a stale move
refreshes the Board and shows the existing error toast. Check touch activation
and scrolling on a touch-enabled browser context. Run frontend format, lint,
build, and Playwright work-item checks.
