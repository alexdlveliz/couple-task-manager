# Data Model: Simplify Task Board

## Task

| Field | Rules |
| --- | --- |
| ID, title, timestamps | Existing identity, title validation and creation/edit timestamps. The migration preserves all of them. |
| Assignee | Existing authorized assignee. Shared tasks have one assignee and both partners can manage them. Private tasks are assigned to their creator. |
| Visibility and creator | Existing shared/private model. Visibility and creator stay fixed after creation. The creator is the only partner authorized to see or act on a private task. |
| Status | `todo` means pending. `completed` means complete. A new task starts `todo`. |
| Deadline | Existing optional instant. The board uses the displayed local calendar for date groups and compares instants for overdue state. |

Allowed transitions are creation to `todo`, completion to `completed`, reopening to `todo`, and authorized deletion from either status. Repeating a quick completion against a completed row succeeds without a new event or revision. Deletion leaves no editable row. A later completion or editor save against that ID returns the missing-task response.

## Upgrade from four statuses

1. Before changing rows, determine which audiences can see any `in_progress` or `blocked` task. Advance the global revision once if any row changes. Advance each affected slot once. Guard revision bounds so a failed migration leaves both rows and revisions intact.
2. Update those statuses to `todo` in place. Existing `todo` and `completed` stay valid. Enforce the two-state invariant on subsequent inserts and status updates with database triggers. Preserve original indexes, ownership triggers and references. Run the upgrade atomically.
3. Preserve `notification_deadlines` and `notification_overdue_dedup` rows, scheduled eligibility and prior notification events. The migration itself queues no notifications. Completion leaves the deadline and cycle identity intact. Deletion uses the existing cascade and cancellation behavior.
4. Maintain the offline snapshot’s project, UID, schema version and generation. Decode legacy `in_progress` and `blocked` as `todo` after validating the stored snapshot. Retain the existing compatibility behavior for a missing visibility field and reject unknown statuses. Persist canonical rows only from complete authorized snapshots.
5. Verify the rollout on an upgraded local database and on a fresh one. Coordinate the migration with the Worker and client release. Old clients that submit a retired status after the storage cutover must refresh to the new application. The legacy write is rejected.

## Board projection

The visibility selector accepts all authorized tasks, shared tasks, or the viewer’s private tasks. Every included row belongs to exactly one group. The summary and sections are computed from one filtered snapshot using the same clock and display time zone. Group, filter and overdue marker state have no persistent fields. See the [board contract](contracts/board-ui.md) for the group and count rules.
