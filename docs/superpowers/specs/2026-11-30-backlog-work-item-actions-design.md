# Backlog work item actions

Each live work-item row on the project Backlog page exposes a vertical ellipsis (`⋮`) at its right edge. The affordance is visible at rest on desktop and touch layouts, including on subtasks and for Viewers. It replaces the row's native Move to selector. Use TempoDesk's existing icon button and menu styling, with the Backlog and Board layouts retaining their own action sets.

## Menu and permissions

- All rows offer **Open details**, **Copy link** and **Copy key**. Open details uses the in-place task preview and retains the current Backlog view. Copy link uses the canonical task URL, and copy key uses the displayed work-item key. Report clipboard success or failure through the existing toast.
- For Owner, Admin and Member, live rows also offer **Change status**, **Change priority**, **Assignees**, **Estimate** and **Delete**. Use project statuses, supported priorities, the existing workspace assignee picker and the task API's estimate in minutes. An empty estimate clears it. Use nested menus for finite status and priority choices and the existing dialog patterns for assignees, estimates and deletion.
- **Move work item** shows valid other active or draft sprints, plus Backlog when the task belongs to an open sprint. Show this submenu for top-level live tasks with at least one valid destination. Moving a parent uses the existing sprint API, which moves its subtasks in the same transaction. Subtasks expose their own menu for the other permitted actions.
- Deleting a parent uses the existing soft-delete endpoint. The confirmation explains that this also deletes its subtasks. The confirmation for a subtask refers to the selected item.
- Completed sprint snapshots remain read-only and retain their history presentation. The row action menu does not write to snapshots.

## Interaction and data flow

Use Base UI menu keyboard navigation and focus restoration. Give each trigger an accessible label containing the task key. Group navigation and clipboard actions, work-item changes, and delete with separators. Opening the menu must leave the row preview closed until the user chooses Open details. Escape closes the active menu or dialog and restores focus when the original trigger still exists.

Send supported edits through the current task and sprint APIs, using the latest task version where required. Expose the existing delete route through the frontend task API. Reuse the Backlog page's pending, toast and reload behavior. Keep the current filter, collapsed groups, and scroll location during refresh. Refresh on a stale-version conflict so the next action uses current values. Refresh all Backlog rows after a sprint move or parent delete so related children follow the server result.

## Verification

- Verify that a top-level item, a subtask and a Backlog with no open sprint all expose the vertical ellipsis. Check keyboard navigation, focus and the availability of read actions for Viewers.
- Verify a parent can move with its subtasks to a sprint and back to Backlog, and the subtask menu offers no sprint destination. Copy a key and canonical link, and open details without leaving the current list.
- Exercise changes to status, priority, assignees and estimate, plus cancel and confirm of deletion. Check that parent deletion removes its subtasks, and a stale-version conflict reloads the affected list without losing the selected filter.
