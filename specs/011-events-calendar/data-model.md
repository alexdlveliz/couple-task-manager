# Data Model: Events Calendar

**Status**: Design draft; series edits replace all individual changes and cancellations.

## Event series

One row per one-time or repeating event: opaque `id`, creator partner UID, `visibility` (`shared` or `private`), title, optional description, UTC start date and time, UTC time zone, resolved initial start instant, elapsed duration, recurrence rule or none, internal compatibility DST policy, `revision`, creation/update instants, and deletion state if needed for safe synchronization. End is derived as start instant plus elapsed duration. Require nonblank title, a valid input device zone and date/time, positive duration, valid visibility, and an authorized creator. Resolve input gaps forward and overlaps earlier. Establish concrete length/range limits during implementation consistent with existing task validation; do not silently truncate.

A recurrence rule has frequency `daily | weekly | monthly | yearly`, positive integer interval, sorted unique ISO weekdays 1–7 for weekly (must include initial weekday), and one ending: `never`, inclusive local `untilDate`, or positive `count` including the first occurrence. Weeks start Monday. Month/year dates retain the original anchor and skip invalid dates without consuming count. Counts and limits must be evaluated without unbounded iteration, including very old rules and future ranges.

## Occurrence exception

At most one exception per `(series_id, original_local_start)` where original start is a canonical, unambiguous occurrence identity under that series version. It records cancelled or overridden state; override fields include effective local start/zone resolution, duration, title, description and visibility as allowed by the authorized edit. The creator remains the original creator. An individual move retains its original identity. Exception lookup must include overrides moved into the requested range even when the original date is outside it, and suppress originals moved out. Whole-series edits remove all previous exceptions, including cancellations, before projecting the new rule; deleting the series removes or invalidates its exceptions and future jobs atomically.

## Viewer revision and snapshot

A monotonically increasing revision per authorized partner covers the complete event collection, independent of board/bucket revisions. A mutation increments revisions for every viewer whose authorized result changes (old and new audiences on visibility changes). The authenticated complete snapshot is a filtered authorized representation, including visible series and exceptions or self-contained shared exceptions of private series, plus safe suppressions of private exceptions to shared series; include collection revision. The representation must not reveal private parent or exception fields or regenerate a hidden occurrence. See the API contract for mixed-visibility rules. Read-only client cache is partitioned by UID and stores a complete snapshot, revision, and freshness metadata. Never cache partial mutation responses as full snapshots. Snapshot size, bounded pagination, consistency across pages, and cost require design and load verification before release; if pagination becomes necessary, a fixed revision snapshot token must prevent mixed-revision pages.

## Reminder schedule and delivery

For each effective occurrence, point (`advance` = start minus exactly 24 h; `start` = start), and eligible partner, at most one logical reminder generation is identified by `(series generation, original occurrence identity, point, recipient)`. Record target instant, schedule/version, creation eligibility cutoff, status and delivery association. A schedule generation changes when timing/rule is rescheduled; changes invalidate stale work and prohibit retroactive generation for new target times already past at save. A previously due eligible reminder delayed by a service interruption is distinct from one whose target was already past at creation/rescheduling. A due job must match current version, effective occurrence, recipients, and registrations immediately before submission. Leases/retry and physical device deliveries are separate; successful push submission is not proof of receipt and crash recovery may repeat an external attempt.

Index due time and processing state, series and occurrence key, creator/visibility, and revision lookups. Bound scans, retention, and reconciliation; cleanup must not permit generation duplicates for still-eligible occurrences. Avoid storing descriptions in notification payloads.

## Transitions and consistency

- **Create**: validate, atomically save event and revisions, schedule only future eligible points.
- **Occurrence override/cancel**: authorize current occurrence, save exception, invalidate stale jobs, increment affected viewer revisions, and schedule future points for effective data.
- **Series edit**: authorize, persist updated rule and replacement of all exceptions, invalidate the prior generation and jobs, bump affected revisions, regenerate future candidates in bounded work.
- **Delete**: confirm at UI, atomically cancel selected occurrence or series, invalidate undelivered jobs, bump affected viewer revisions.
- **Delivery**: bounded due selection → deduplicated generation → leased device attempts → delivered/submitted, retryable, terminal, or invalidated. Recheck authorization on each attempt; already submitted notifications cannot be recalled.

Concurrency requires optimistic revision checks to prevent lost updates and atomic mutation/revision/job invalidation. Concurrent notification submission and visibility change have an unavoidable external-service race: a notification already submitted before the change commits cannot be recalled.
