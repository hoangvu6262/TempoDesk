# Compact Project Task Board

## Scope

Make the project Tasks tab denser, using the reference board's compact columns
and toolbar as inspiration. Use TempoDesk's existing typography, colors, icons,
and focus styles. The release includes Search board, Filter, per-column task
creation, and a card action menu. Grouping, sprints, and custom columns are
separate features.

## Layout and actions

- Align the three status columns to the left. Target 17rem per column with
  compact gaps on desktop. Scroll the board horizontally on narrow screens.
  Allow the toolbar to wrap at narrow widths.
- Show the visible task count next to each column heading. Give cards up to two
  title lines and a compact row for priority, due date, and assignees. Keep
  nested subtasks accessible beneath their parent.
- Keep the card body linked to task details. Use a separate ellipsis button
  with an accessible name to open Move up, Move down, and destination column
  actions. Support pointer, touch, keyboard, Escape, and focus restoration.
- Show a plus button at the end of each column for users with task management
  permission. Open the existing create modal with the column status selected.
  The status remains editable. The standalone New task button defaults to To do.
- Viewers can search, filter, and open cards. Board mutations use the existing
  authorization checks and feedback.

## Search and filters

Search top-level task titles using a trimmed, case-insensitive substring match.
The Filter button opens priority and assignee controls. Include Unassigned and
derive assignee choices from the project's loaded top-level tasks so choices
are stable while the view is filtered. A task matches any selected value within
a filter category and all active categories together with the search query.
Keep nested subtasks visible beneath matching parents.

Keep controls in the Tasks page so opening and closing a modal preserves the
current view. Filter the existing list in memory. Count selected values on the
Filter button and provide a filter reset action. If active controls leave no
matches, offer an action that clears the search and filters together.

## Ordering while filtered

Keep the complete task list in page state as the source of truth. A drop above
a visible card inserts before that card in the full destination column. A drop
after the last visible card inserts immediately after it in the full column.
If the destination has no visible cards, append to the full column. Within a
filtered column, Move up inserts before the previous visible card and Move
down inserts immediately after the next visible card. Explicit destination
actions in the menu append to that column.

Use the existing move API and row version checks. Reload the authoritative list
after a move and reapply the view controls. Keep existing save, reload, and
retry feedback.

## Verification

- Run frontend lint and build.
- Verify compact columns, toolbar wrapping, and keyboard focus on desktop and
  mobile widths.
- Test search, combined filters, Unassigned, visible counts, clearing controls,
  and restoring the view after closing a modal.
- Create a task from each column, verify the default status, and verify viewers
  get read-only controls.
- Test drag and menu moves with hidden cards before, between, and after visible
  cards. Clear filters and reload to verify persisted positions. Verify a failed
  move leaves usable retry feedback and does not show a false success.
