# Events API Contract

All routes are under `/api/events`, use the existing authenticated two-partner Worker gate, and return JSON with `Cache-Control: no-store`; private IDs not visible to the requester return the same not-found response as nonexistent IDs. Validate input on the server; no client-supplied creator or recipient is trusted. Mutations require the current event version and reject stale writes with a conflict and no side effects. Exact error shape should follow the existing API conventions.

| Method and path | Request | Result |
| --- | --- | --- |
| `GET /api/events` | Optional conditional collection validator | Complete authorized series and exceptions with viewer revision; unchanged validator returns 304. Never include another creator's private data. |
| `POST /api/events` | Local event fields and device IANA zone, one-time or valid recurrence | Created series, ID/version, viewer revision; creator inferred from authentication. |
| `PATCH /api/events/{id}` | Full intended series changes and expected version | Atomic whole-series update; all prior individual changes and cancellations are removed; audience revisions update for both previous and new visibility. |
| `DELETE /api/events/{id}` | Expected version | Delete series and invalidate future reminders, atomically. |
| `PATCH /api/events/{id}/occurrences/{key}` | Original occurrence key, permitted overrides and expected series version | Update one occurrence while preserving its identity and other occurrences. |
| `DELETE /api/events/{id}/occurrences/{key}` | Original occurrence key and expected series version | Cancel just that occurrence; invalidate its future reminders. |

**Event representation**: `id`, `creatorUid`, `visibility`, `title`, `description` (nullable), `startLocal`, `timeZone`, resolved start instant, `duration`, `recurrence` (`null` or frequency, interval, weekdays, and one end condition), internal DST compatibility policy, `version`. Exceptions carry original key and either cancellation or effective overrides. New and migrated series use UTC for startLocal, timeZone, and recurrence; clients display instants in the viewer’s zone. End is derived from the elapsed duration.

**Mutation input**: New clients submit `durationMs` as a positive safe integer in whole minutes; the derived end must be representable. For compatibility, legacy clients may instead send `endLocal` and optional `endResolution`. Reject requests mixing the two formats.

**Validation**: title nonblank; positive elapsed duration; valid IANA zone and date/time; explicit valid resolution for ambiguous or nonexistent local times; interval/count positive integers; weekly weekdays nonempty, unique and include the initial weekday; end date no earlier than initial date. Reject unknown fields, invalid keys, or malformed scope. End dates inclusive and count includes the initial actual occurrence. The standing series policy must explicitly specify gap and overlap handling; validate the initial local time separately.

**Concurrency/privacy**: D1 mutation, relevant per-viewer revision changes, and invalidation of pending reminder jobs must be atomic. A private or deleted occurrence cannot be read or mutated through an exception endpoint. Verify current authorization before every action; prevent ID enumeration via matching not-found responses. A change to sharing must invalidate both previous and new audiences' caches on their next online refresh. In-flight snapshots must not overwrite newer revisions or a different account's data.

**Reminders**: The server derives the 24-hour and start targets and recipients; clients cannot supply arbitrary recipients or send times. Create/reschedule never retroactively generates a reminder whose target has already passed. Scheduler-late processing of a previously eligible reminder must not be misclassified as a newly past target. Messages are Spanish and omit descriptions; device notification permission and service delivery are best effort.

**Mixed visibility within a series**: The snapshot is an authorized *view*, not a blind serialization of series and exceptions. For a shared series with a private exception, return an opaque suppression for the original occurrence without private fields, and never project the original shared occurrence in its place. For a private series with an individually shared exception, return only a self-contained shared occurrence to the other partner; do not return the private parent rule, title, description, or other private exceptions. Revision changes cover both viewers whenever any effective occurrence changes audience. Projection and offline storage consume only this filtered representation. Suppression may reveal that a previously shared occurrence no longer appears, but not its private replacement.
