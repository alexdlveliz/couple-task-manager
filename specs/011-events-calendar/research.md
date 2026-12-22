# Research: Events Calendar

## Recurrence and time zones

**Decision**: Reuse the existing `@js-temporal/polyfill` 0.5.1 and develop a shared, bounded occurrence projector. Store an IANA zone and original local anchor, derive instants using the selected zone, use elapsed duration for end instants, and use the original scheduled local date/time as occurrence identity even if an exception moves it. Calculate 24-hour reminders using instant arithmetic. Expand only the requested view range or a rolling scheduler horizon, never an unbounded series.

**Rationale**: The project already uses Temporal for its task calendar. Zoned local arithmetic preserves a recurring wall time and instant arithmetic preserves elapsed duration. Anchoring monthly/yearly calculations avoids unintended date drift after an invalid date. Week calculations use Monday and count only actual generated occurrences. The projector must account for long events starting before the visible range and exceptions moved into or out of it.

**Alternatives considered**: Infinite materialization is unbounded; native `Date` arithmetic alone obscures zone transitions; adding a recurrence library increases complexity without eliminating project-specific exceptions, authorization, and DST requirements.

**Source**: [Temporal polyfill 0.5.1 changelog](https://github.com/js-temporal/temporal-polyfill/blob/v0.5.1/CHANGELOG.md), [Temporal zone conversion and disambiguation](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Temporal/ZonedDateTime).

## Storage, access and synchronization

**Decision**: Add separate event-series, occurrence-exception, reminder schedule/outbox, and viewer-revision data. Authorize every read and mutation against enabled partners and current effective visibility; shared is available to both, private only to its creator. Persist mutations and revision changes atomically, including both affected viewers when visibility changes. Provide complete viewer-authorized snapshots and UID-scoped caches, with conditional revision checks, stale-response protection, and read-only offline use. A mutation response never replaces a complete snapshot.

**Rationale**: `src/worker/tasks.ts`, `src/worker/bucket-list.ts`, and their client synchronization counterparts already establish the application's privacy, authoritative server, revision, and cache patterns. Exceptions require original occurrence identity to survive moves and cancellations.

**Alternatives considered**: Reusing task rows merges unrelated domains and task-only constraints; caching partial mutation results as a complete calendar silently loses events; storing infinite occurrence rows is not viable.

**Privacy limit**: Authorization can prevent future server access, and online synchronization can invalidate cached data. Previously authorized data on another device while it remains offline cannot be remotely recalled; offline displays must describe their stale state. Avoid asserting otherwise.

## Reminder processing and delivery

**Decision**: Extend the existing minute cron with bounded due processing, indexed rolling materialization, unique occurrence/reminder-point/recipient generation, and event-specific outbox support. Recheck event existence, revision, visibility, authorization, and eligible registration immediately before submission; cancel or supersede stale pending jobs on mutations. Preserve retry/lease handling, the existing device notification controls, and best-effort push semantics.

**Rationale**: `notification_events` requires `task_id` and task-only types, so event reminders cannot be assumed to fit its schema unchanged. Exactly-once *generation* can be enforced; delivery may duplicate after transport accepts a push but before local acknowledgement, and already accepted pushes cannot be recalled. Scheduling and network delay mean the one-minute timing goal must be measured, not promised as guaranteed.

**Alternatives considered**: Running a separate timer for every event is unnecessary at two-partner scale; reusing task-specific rows without a schema change is invalid; processing every series on every cron scales poorly. An event-specific outbox or carefully migrated generic schema are both viable; choose during implementation after checking migration compatibility, without changing the external contract.

## Free-tier feasibility gate

**Decision**: Treat performance and quota compliance as a release gate, not an established result. Measure the combined existing and event scheduler under representative and burst fixtures, including recurrence expansion, database rows read/written (including indexes), memory, CPU, subrequests, and a backlog; capture normal and failure behavior. Start the estimate with 1,440 cron invocations/day per environment plus actual browser traffic, and report account-wide totals for all environments.

**Rationale**: [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) list 10 ms CPU per free-plan cron invocation and 100,000 requests/day, and [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) lists 5 million rows read and 100,000 rows written per day and 5 GB total storage. These are shared with existing workloads and subject to change; no workload has been measured yet. D1 overage stops queries until reset. Cron execution and notifications remain dependent on platform availability.

**Alternatives considered**: Assuming limits are immaterial risks silent reminder and save failures; proposing a paid service would violate the constitution without amendment.

## Resolved product decisions

- The creator chooses standing policies for future DST gaps and overlaps when creating a series. The plan offers skip or move forward for a nonexistent local time, and earlier or later instant for a repeated time; both choices are explicit and explained. A gap skipped by the chosen policy does not count as an occurrence. The original event's entered local time still needs an explicit valid resolution.
- A whole-series edit replaces all individually changed or cancelled occurrences with the new series rule. Warn before applying so users understand that exceptions will be removed. A whole-series deletion removes the series and its exceptions.
- The API's filtered snapshot representation must support mixed per-occurrence visibility without exposing a private parent or exception, or reconstructing a hidden occurrence from a shared rule; see [events API contract](contracts/events-api.md).
