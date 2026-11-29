# Work item keys and types

A work item has a stable, readable key such as `TEST-42`. Existing UUID-based URLs and API identifiers continue to work.

## Project key

Suggest a key in the create-project form from the first letters of up to four words in the name. Normalize accents (including `Đ` to `D`), uppercase the result and use the leading letters and digits of the name when the initials are too short. Use `PR` when the name cannot produce a valid suggestion. Update the suggestion while the field is untouched and let the creator override it before saving. The server validates the key after trimming and uppercasing. It must match `[A-Z][A-Z0-9]{1,7}` and be unique across the workspace, including archived projects. When a chosen key is taken, the form asks the creator to choose another one. Renaming a project leaves its key intact.

Backfill deterministic project keys for existing projects, including archived projects. Resolve collisions with numeric suffixes within the eight-character limit. For existing API clients that omit the key when creating a project, the server generates an available key.

## Work item number

Task, Subtask, Story and Bug share a single sequence per project. Allocate the next number in the same transaction as creation using the existing workspace mutation lock. Enforce uniqueness in the database using the project ID and number. Never recycle numbers from deleted items. Backfill all existing items, including soft-deleted ones, by creation time with UUID as the tie-breaker, then initialize the counter above the highest assigned number in each project.

Return the formatted key in work item responses. Display the key and type icon on the Board, in task details and in the subtask list. Board search matches the key as well as its existing fields.

## Work item type

Persist a work item type independently of its source. Top-level work items can be created as Task, Story or Bug, and the edit form allows changes among those three types. New top-level items default to Task. The existing child creation flow assigns Subtask and can be used under any of the three top-level types. Existing top-level items become Task and existing child items become Subtask. Preserve the existing parent rules. Reject type and parent combinations that violate these rules. Changing a top-level type leaves its key and children intact.

Reuse the project's icon library for a checked square (Task), stacked squares (Subtask), bookmark (Story) and bug (Bug). The icon has an accessible type label and a tooltip where it appears without visible type text.

## Verification

Verify migration of existing projects and work items, project-key collisions within and across workspaces, concurrent number allocation, and type validation on creation and edit. Verify that Board search finds an item by key, its key remains stable after a type change, and the correct icon appears for each type.
