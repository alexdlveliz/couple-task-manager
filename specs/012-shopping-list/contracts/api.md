# Shopping API

All paths below start with /api/shopping. Use Firebase bearer authentication and server partner authorization for every route including conditional reads. Return private no-store responses. Use JSON, reject unknown fields and cross-parent IDs, and avoid logging contents. Use existing Spanish API error conventions with stable codes. Return 401 for invalid authentication, 403 for nonpartners, 404 for missing targets, 409 for conflicts, 400 for invalid input and 503 for transient storage failure.

## Reads

GET / returns 200 {revision, collections} with ETag "shopping-rN" or 304 for matching If-None-Match. Each collection contains id, kind, name, nameVersion, version and items. Each item contains id, detailVersion, checked and the five detail fields in the [model](../data-model.md). Stable order by ID within groups. Only complete reads replace snapshots. Use a revision-only query for matching tags. On mismatch read the revision and contents together in one batch.

## Online writes

Use /lists or /templates for {group}. Return 201 {id, revision} for creates and 200 {revision} otherwise. Refresh after success. Never automatically repeat an ambiguous create. Reconcile against a fresh snapshot first.

| Method and path | Body and conditions |
|---|---|
| POST /{group} | {name} or {name, sourceId, sourceVersion} to copy from the opposite kind |
| PATCH /{group}/{id} | {name, nameVersion} |
| POST /{group}/{id}/items | All five detail fields, optional values nullable |
| PATCH /{group}/{id}/items/{itemId} | All detail fields and detailVersion, never checked |
| DELETE /{group}/{id}/items/{itemId} | If-Match with quoted detailVersion |
| DELETE /templates/{id} | If-Match with quoted collection version |
| POST /lists/{id}/finish | {version, confirmIncomplete} |

Return 409 stale when the relevant version differs. Refresh and retain drafts for review. For finish, compare the version first. Return 409 incomplete if unchecked items remain and confirmation is false. Only accept true after explicit confirmation for that version. Delete the list and children atomically. A missing list cannot be recreated by retry.

## Checked state

PUT /lists/{id}/items/{itemId}/checked accepts {checked, streamId, sequence}. Require a boolean, UUID and positive safe integer. Process in server commit order, independent of detail edits. For the next sequence, apply the desired state and advance the cursor in one transaction. Return 200 {sequence, revision, outcome} where outcome is applied or missing. A missing target consumes the sequence without changing shopping data. Repeat the last outcome for an identical retry without another write. Return 409 sequence for gaps or older requests. Re-read the local head before handling late replies. Only acknowledge the matching head. Never send subsequent operations ahead of an unresolved head.
