# Shopping data model

## D1

- **shopping_revision** — Singleton integer initially zero. Increment once per committed visible mutation. Read together with collections and items in one batch.
- **shopping_collections** — UUID id, kind (list or template), trimmed nonblank name, nameVersion and version initially 1. Name edits advance both. Any child mutation advances version only. Index kind and id. Names may repeat. No source link or archive.
- **shopping_items** — UUID id, collectionId foreign key with cascading delete, name, quantity, measure, customMeasure, note, checked and detailVersion initially 1. Index collectionId and checked. Validate parent kind and membership inside the write. Duplicate names remain independent. Details advance detailVersion. Checks only affect checked and enclosing revisions. Lists start false. Templates use null for checked.
- **shopping_streams** — Partner UID and random device stream ID as composite key, lastSequence initially zero and lastOutcome (applied or missing). Keep the latest cursor across list deletion and sign-out for retry safety. No shopping contents. Only the next sequence can advance the cursor. Consume missing targets atomically without incrementing shopping revision.

Reject blank names after trimming. Normalize empty optional strings to null. Quantity is free text. Measure is null or a FR-004 choice. Require a trimmed customMeasure only for Otro and clear it otherwise. Enforce shared validation on the Worker. Use fresh IDs for copies, preserving all details and resetting versions and checked state. Reject stale source versions before any copy. Use guarded writes and transactional revision maintenance, including on cascades.

## IndexedDB

Extend the existing project and UID record with optional shopping snapshot, stream ID, next sequence and pending entries. Treat legacy records as unloaded with an empty queue. Allocate sequence and append {sequence, listId, itemId, checked} atomically. Use the existing generation to reject late callbacks. Preserve the stream and counter across ordinary refreshes. Start a fresh stream after account invalidation.

Project queued values over the latest complete snapshot in sequence order. Derive counts from the projection. Keep missing targets queued until the server reports them. Persist acknowledgment and remove only the matching head. Prevent a stale snapshot from replacing newer data. After a successful check, retain its projected state until an authoritative snapshot at or beyond the acknowledged revision arrives. Persist this overlay separately from unsent work.

State transitions are queued → sending → applied or reported missing. Transport failures return to queued. Reload resumes from the persisted head. Confirmed sign-out invalidates the record and stops replay. A request already accepted by the server remains authoritative.
