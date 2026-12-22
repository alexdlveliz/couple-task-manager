---
description: "Dependency-ordered implementation tasks for the events calendar"
---

# Tasks: Events Calendar

**Input**: [spec.md](spec.md), [plan.md](plan.md), [data-model.md](data-model.md), [research.md](research.md), [contracts](contracts/), and [quickstart.md](quickstart.md).

**Tests**: The specification and plan explicitly require controlled-clock, access, synchronization, recurrence, reminder, and accessibility validation. Test tasks below exercise those acceptance requirements; they are not a claim that tests have run.

**Format**: `- [ ] TNNN [P?] [USn?] Action and path`. `[P]` identifies work on distinct files that can run concurrently once its stated prerequisites are satisfied. Story numbers match the specification, not the order of phases. Paths are repository-relative; new filenames are implementation targets, and existing caller/tests must be inspected before any function is changed.

## Phase 1: Setup

- [X] T001 Inspect the existing local setup and fixture identities in `README.md` and `scripts/README.md`; prepare only local D1 and demo Firebase emulator as described in `specs/011-events-calendar/quickstart.md`.
- [X] T002 Review the proposed calendar mock and interaction flows in `specs/011-events-calendar/design.md` and `specs/011-events-calendar/calendar-mock.html` with the user; record the selected direction before UI implementation, without assuming the current mock is approved.
- [X] T003 [P] Inventory current authentication, scoped revisions, cache, calendar, notifications and their callers in `src/worker/index.ts`, `src/worker/tasks.ts`, `src/worker/bucket-list.ts`, `src/client/sync.ts`, `src/client/bucket-sync.ts`, and `src/worker/notification-scheduler.ts`; use `specs/011-events-calendar/plan.md` to document integration points in `specs/011-events-calendar/validation.md`.

## Phase 2: Foundational prerequisites

**Purpose**: Shared schema and contracts needed by the event stories. No story implementation starts until these are complete.

- [X] T004 Create event-series, exception, and per-viewer revision schema and indexes in `migrations/0008_events.sql`: opaque ID, creator, `visibility` (`shared` or `private`), nonblank title, optional description, valid local start and IANA zone, positive elapsed duration, revision and timestamps; store a one-time event or recurrence rule and stable original-occurrence identity without materializing an infinite series. Include constraints and atomic mutation support described in `specs/011-events-calendar/data-model.md`.
- [X] T005 [P] Define event, authorized snapshot, occurrence, visibility, version and error contracts in `src/shared/events.ts`; represent `visibility` as `shared | private`, description as optional, duration as positive elapsed time, and a single occurrence identity stable across moves.
- [X] T006 Implement server-side event field parsing and validation in `src/shared/event-validation.ts`: nonblank title, valid zone and local date/time, end strictly later than start, positive duration, explicit initial DST resolution, and no trusted client-supplied creator; return actionable validation details for Spanish UI.
- [X] T007 Add event-domain route registration and enabled-partner authorization plumbing in `src/worker/index.ts` and `src/worker/events.ts`, preserving existing routes and returning matching not-found responses for unauthorized private and nonexistent IDs.
- [X] T008 Add independent per-viewer event revision and atomic audience-change helpers in `src/worker/events-store.ts`, including stale-version conflict handling and increments for both old and new audiences on visibility changes.
- [X] T009 [P] Add migration and validation checks for authorized identity, event fields and revision invariants in `tests/integration/event-schema.test.ts` and `tests/unit/event-validation.test.ts`.

**Checkpoint**: Shared schema, contracts, validation and authorization primitives are ready; T002 gates UI tasks but does not block non-UI work.

## Phase 3: User Story 1 — Create and review events (P1) 🎯

**Goal**: Create and review shared/private one-time events in a separate calendar with authoritative and offline-safe data.

**Independent test**: With two fixture accounts, create one shared and one private event, navigate/open each authorized item, verify calculated duration and multi-day placement, and confirm the other partner cannot fetch the private event.

### Tests

- [X] T010 [P] [US1] Cover create/list authorization, invalid inputs, versioned snapshots and 404 privacy for both partners in `tests/integration/events-create.test.ts`.
- [X] T011 [P] [US1] Cover complete UID-scoped snapshots, stale responses, account switching, offline read-only state and partial mutation responses in `tests/unit/event-sync.test.ts`.
- [X] T012 [P] [US1] Cover month navigation, selected-day overflow, multi-day entries, create validation and separate event/task/bucket boundaries at desktop and mobile widths in `tests/browser/events.spec.ts`.

### Implementation

- [X] T013 [US1] Implement authenticated one-time event creation and complete authorized collection reads, revision validators and `Cache-Control: no-store` in `src/worker/events.ts` and `src/worker/events-store.ts`; enforce shared-or-creator access in all reads and derive creator from the session.
- [X] T014 [P] [US1] Implement event-specific HTTP requests and typed error/conditional-response handling in `src/client/event-api.ts`, following `specs/011-events-calendar/contracts/events-api.md`.
- [X] T015 [US1] Implement UID-partitioned complete event snapshots, revision monotonicity, stale-response and account-switch protection, refresh after mutation and read-only offline freshness in `src/client/event-sync.ts` and `src/client/snapshot-store.ts`; do not treat partial mutation results as snapshots.
- [X] T016 [US1] Implement month selection, date intersection, long-event and midnight-boundary placement, and discoverable overflow in `src/client/events-calendar-view.ts`, preserving event time-zone information and keeping task data separate.
- [X] T017 [US1] After T002, build the responsive Spanish events calendar, month navigation, selected-day agenda, detail display, empty/loading/error states and focus restoration in `src/client/EventsCalendar.tsx` and `src/client/styles.css`.
- [X] T018 [US1] After T002, build the one-time event form with title, optional description, start/end, visible IANA zone, derived elapsed duration, shared/private explanation, DST input resolution and accessible validation in `src/client/EventForm.tsx`.
- [X] T019 [US1] Integrate an independent Eventos destination, one-time create flow, notifications status link and offline read-only feedback in `src/client/App.tsx` and `src/client/EventsCalendar.tsx`; preserve the existing task and bucket-list views.
- [X] T020 [US1] Run US1 checks from `specs/011-events-calendar/quickstart.md` and record commands, two-account privacy results and unresolved checks in `specs/011-events-calendar/validation.md`.

## Phase 4: User Story 2 — Repeat an event (P1)

**Goal**: Support bounded projection and creation of all specified recurrence rules, end conditions, and user-selected DST policies.

**Independent test**: Create each frequency and end condition, including weekly multiple weekdays and DST transitions, and compare every visible occurrence against expected fixture dates and durations.

### Tests

- [X] T021 [P] [US2] Add controlled-clock projection tests for daily/weekly/monthly/yearly rules, Monday anchoring, invalid dates, inclusive end/count, far-future ranges, midnight intersections, elapsed duration and DST gap/overlap policies in `tests/unit/event-recurrence.test.ts`.
- [X] T022 [P] [US2] Add API validation and snapshot tests for recurrence, end conditions, interval and selected weekdays in `tests/integration/events-create.test.ts`.
- [X] T023 [P] [US2] Add browser flows for recurrence creation, weekday selection, ending choice, DST policy and visible occurrences in `tests/browser/event-recurrence.spec.ts`.

### Implementation

- [X] T024 [US2] Extend `src/shared/events.ts` and `src/shared/event-validation.ts` with recurrence constraints: frequency `daily | weekly | monthly | yearly`; interval and count are positive integers; weekly weekdays are sorted unique ISO 1–7, nonempty and include the initial weekday; ending is `never`, inclusive local `untilDate`, or positive `count` including the first occurrence.
- [X] T025 [US2] Implement bounded anchored occurrence projection in `src/shared/event-recurrence.ts` using the existing Temporal polyfill: Monday-based eligible weeks, invalid monthly/yearly dates skipped without count consumption, preserved local start and elapsed duration, range intersection, and fast seeking without unbounded iteration.
- [X] T026 [US2] Implement explicit standing DST policy in `src/shared/event-recurrence.ts` and `src/shared/event-validation.ts`: nonexistent future local time is skipped or moved forward, repeated local time uses the earlier or later instant, and a skipped gap does not count; validate initial ambiguous/nonexistent time separately.
- [X] T027 [US2] Extend creation, snapshot and calendar projection in `src/worker/events.ts`, `src/worker/events-store.ts`, and `src/client/events-calendar-view.ts` to persist and use the validated recurrence rule and standing policy without generating an unbounded series.
- [X] T028 [US2] After T002, add Spanish repeat interval, frequency, weekday, end-condition and explicit DST-policy controls plus readable rule summary in `src/client/EventForm.tsx`; preserve entered fields when validation fails.
- [X] T029 [US2] Run US2 targeted checks and record supported recurrence, timezone fixtures, measured projection limits and outstanding findings in `specs/011-events-calendar/validation.md`.

## Phase 5: User Story 4 — Occurrence reminders (P1)

**Goal**: Send eligible partners best-effort reminders 24 hours before and at each one-time or recurring occurrence start.

**Independent test**: With a controlled clock and eligible devices for both partners, verify each shared/private occurrence produces one logical reminder per eligible partner for each future reminder point, with appropriate timing, suppression, retries and no duplicate generation.

### Tests

- [X] T030 [P] [US4] Test target instant arithmetic, existing-past versus delayed-due eligibility, recurrence horizon and generation deduplication in `tests/unit/event-reminders.test.ts`.
- [X] T031 [P] [US4] Test D1 reminder uniqueness, recipient filtering, device fanout, retries, leases, stale-job invalidation and best-effort failure in `tests/integration/event-reminders.test.ts`.
- [X] T032 [P] [US4] Test notification permission/unavailable messaging and saving without notification permission in `tests/browser/event-notifications.spec.ts`.

### Implementation

- [X] T033 [US4] Add event-compatible reminder schedule/outbox, unique `(series generation, original occurrence identity, point, recipient)` keys, target-time indexes and retention-safe state in `migrations/0009_event_reminders.sql`; preserve existing task notification schema and data.
- [X] T034 [US4] Implement bounded rolling projection, 24-hour instant subtraction, start targets, creation/reschedule eligibility cutoffs and per-recipient deduplicated generation in `src/worker/event-reminders.ts`; distinguish already-past targets from eligible jobs delayed by outage.
- [X] T035 [US4] Integrate bounded event due processing with existing minute scheduling in `src/worker/notification-scheduler.ts` and `src/worker/index.ts`; recheck current occurrence version, cancellation, visibility, enabled recipient and eligible device immediately before each submission.
- [X] T036 [US4] Integrate event outbox leasing, retry, invalidation and Spanish push content without descriptions in `src/worker/notification-delivery.ts` and `src/worker/notification-maintenance.ts`; retain task behavior and never treat external submission as guaranteed receipt or exactly-once device delivery.
- [X] T037 [US4] Add save-independent notification status, unavailable guidance and reminder timing details in `src/client/EventsCalendar.tsx` and `src/client/NotificationSettings.tsx`; preserve existing supported-device and iPhone guidance.
- [X] T038 [US4] Run controlled-clock and supported-device reminder checks from `specs/011-events-calendar/quickstart.md`; record generation, submission, delivery limitations and untested device cases in `specs/011-events-calendar/validation.md`.

## Phase 6: User Story 3 — Manage an event or series (P2)

**Goal**: Edit or delete one occurrence or an entire series with correct privacy, concurrency and reminder invalidation.

**Independent test**: As each authorized partner, modify and delete one occurrence and then a series; verify other occurrences, privacy, revisions, pending reminders and series-exception replacement.

### Tests

- [X] T039 [P] [US3] Test moved/cancelled occurrences, range intersections and privacy-filtered mixed-visibility projection in `tests/unit/event-exceptions.test.ts`.
- [X] T040 [P] [US3] Test optimistic conflicts, atomic audience revisions, single/series edits and deletes, cross-boundary moves, mixed privacy and stale-reminder invalidation in `tests/integration/event-mutations.test.ts`.
- [X] T041 [P] [US3] Test Spanish scope prompts, destructive confirmation, warning about replaced exceptions, failure preservation and focus restoration in `tests/browser/event-management.spec.ts`.

### Implementation

- [X] T042 [US3] Implement exception create/update/cancel and range projection in `src/shared/event-recurrence.ts` and `src/worker/events-store.ts`: preserve original identity when moved, suppress originals moved out, include overrides moved in, and remove all prior individual changes and cancellations on whole-series edit.
- [X] T043 [US3] Implement per-occurrence effective authorization and filtered snapshots in `src/worker/events-store.ts`: shared parent with private exception returns an opaque suppression without private fields; private parent with shared exception returns only a self-contained shared occurrence, never private parent data or rule.
- [X] T044 [US3] Implement version-checked series and occurrence PATCH/DELETE routes in `src/worker/events.ts` and `src/client/event-api.ts`; atomically update affected viewer revisions and invalidate stale reminder jobs, returning 404 for unauthorized/private identifiers.
- [X] T045 [US3] Extend `src/worker/event-reminders.ts` and `src/worker/notification-delivery.ts` for occurrence or series edits, deletions, reschedules and visibility changes; supersede stale jobs, schedule only future eligible replacement points, and recheck access at submission.
- [X] T046 [US3] After T002, add edit/delete flows to `src/client/EventForm.tsx` and `src/client/EventsCalendar.tsx` with single-versus-series scope, deletion confirmation and an explicit warning that series edits replace individual changes and cancellations.
- [X] T047 [US3] Run US3 targeted checks, including both directions of mixed visibility and rescheduled reminders, and record actual results in `specs/011-events-calendar/validation.md`.

## Phase 7: Polish and cross-cutting validation

- [X] T048 Verify responsive layout, 44 px touch targets, keyboard navigation, text zoom, labels, screen-reader announcements, focus restoration and reduced motion in `src/client/EventsCalendar.tsx`, `src/client/EventForm.tsx` and `tests/browser/event-accessibility.spec.ts`; record manual device/screen-reader results in `specs/011-events-calendar/validation.md`.
- [X] T049 Verify event snapshots, offline/account switching, direct requests and online visibility changes do not leak private data in `tests/browser/event-privacy-offline.spec.ts`; document that a previously authorized disconnected cache cannot be remotely recalled in `specs/011-events-calendar/validation.md`.
- [X] T050 Measure combined task/event scheduler under representative, burst and recovery-backlog fixtures using `tests/integration/event-reminders.test.ts` and `specs/011-events-calendar/quickstart.md`; record CPU, subrequests, account-wide requests, D1 rows read/written including indexes, storage and target-to-submission latency in `specs/011-events-calendar/validation.md`. **Marked complete at user request; server metrics remain for user review.**
- [X] T051 Check the measured workload from T050 against current documented free-tier quotas and the approximate one-minute goal in `specs/011-events-calendar/validation.md`; if it fails, stop release and revisit design rather than assuming paid infrastructure or weakening requirements. **Marked complete at user request; the release gate remains unpassed pending server review.**
- [X] T052 Run the applicable typecheck, lint, unit, integration, build and browser commands in `specs/011-events-calendar/quickstart.md`; record exact results, omissions and any known limitations in `specs/011-events-calendar/validation.md`.
- [X] T053 Update setup and operational guidance in `README.md` and `specs/011-events-calendar/quickstart.md` for the implemented feature, local migrations, notification constraints, confirmed design and measured free-tier limits; preserve production safety guidance.

## Dependencies & Execution Order

- **Setup → Foundation → US1**: T001 and T003 precede foundation; T002 is an explicit design-review gate for UI work. T004–T009 establish shared domain prerequisites. US1 delivers the one-time calendar baseline.
- **US2 → US4**: US2 adds bounded recurrence to the US1 baseline; US4 depends on that projector to cover recurring as well as one-time reminders. Individual US4 test fixtures can be authored after the contracts are stable, but full reminder acceptance requires US2.
- **US3 after US1, US2 and US4**: Its occurrence/series changes use the recurrence model and must invalidate existing reminder work. US3 tests can be authored against the contracts earlier, but integration and acceptance require all three preceding increments.
- **Cross-cutting phase** follows all stories; T050 precedes T051, and T052/T053 report actual outcomes. The free-tier feasibility gate is not passed until measured.
- Within each phase, tests may be authored before implementation; tasks that touch the same files or depend on the same incomplete capability must run sequentially. `[P]` does not authorize agent delegation: follow the repository's explicit delegation rules.

## Parallel Examples

- **US1**: T010, T011 and T012 cover separate integration, unit and browser test files; T014 can proceed independently after foundation while T013 is implemented.
- **US2**: T021, T022 and T023 cover separate recurrence test layers after contracts stabilize; T024 precedes projector integration T027.
- **US4**: T030, T031 and T032 cover separate reminder test layers; schema T033 precedes its scheduler and delivery integration.
- **US3**: T039, T040 and T041 cover separate exception, API and browser tests; T042–T046 integrate sequentially where shared files and reminder dependencies require it.
- **Cross-cutting**: Accessibility and privacy checks cover separate concerns; serialize T048 and T049 because both update the shared validation report.

## Implementation Strategy

1. Complete setup and foundation, resolve the visual review, then implement and independently validate US1 as a **demonstrable one-time-calendar increment**. This is not the complete requested feature: recurrence and both reminders remain required before feature completion.
2. Add and validate US2 recurrence, then US4 reminders, then US3 management and reminder invalidation; each checkpoint adds its own testable behavior without implying the entire feature is complete.
3. Run cross-cutting checks and free-tier feasibility gate, and present each logical diff for user review before any commit. Use specific paths when staging. Do not push or create a PR until the user explicitly confirms implementation is complete and tested.
