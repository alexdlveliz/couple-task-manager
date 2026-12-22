# Implementation Plan: Events Calendar

**Branch**: `feature/events` | **Date**: 2026-12-16 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/011-events-calendar/spec.md`

## Summary

Add an independent Spanish-language events calendar for the two authorized partners, supporting one-time and recurring shared/private events, single-occurrence and whole-series management, and per-occurrence reminders. Reuse the project's React/Worker/D1 architecture, Temporal polyfill, authentication, device notification infrastructure, and UID-scoped snapshot patterns. Expand recurring instances only within bounded calendar and scheduler horizons; persist exceptions with stable original identities. The [design proposal](design.md) and [mock](calendar-mock.html) remain unapproved and should be reviewed before UI implementation.

## Technical Context

**Language/Version**: TypeScript 5.9.3; Node.js 22.12+; React 19.3.1.

**Primary Dependencies**: Existing React, `@js-temporal/polyfill` 0.5.1, Firebase Authentication, Cloudflare Workers/D1, existing Web Push implementation; no new recurrence dependency selected.

**Storage**: D1 authoritative event series, exceptions, viewer revisions and event reminder work; UID-scoped complete client snapshot for offline reading.

**Testing**: Vitest unit and integration projects; Playwright browser projects; typecheck, lint and build. Controlled clock and two-account fixtures for recurrence, privacy and delivery.

**Target Platform**: Existing responsive Spanish web/PWA, primarily mobile, with supported desktop browsers; existing Worker deployments.

**Project Type**: React client and Cloudflare Worker API in one repository.

**Performance Goals**: Reminder submission within approximately one minute of each target under normal service availability; test month projection and interaction responsiveness for representative two-partner data. No production performance claim until measured.

**Constraints**: Two authorized partners; private data restricted by server; existing task/bucket behavior unaffected; no offline writes; best-effort notification delivery; Spanish and accessible interaction. Cloudflare Free's documented 10 ms CPU per cron and account-wide D1 quotas are hard feasibility constraints, not validated capacity.

**Scale/Scope**: Two partners, independent events view, unbounded recurrence represented compactly, bounded projection and processing, shared/private access. Normal event counts are not yet measured; benchmark representative and stress fixtures and document the measured supported operating envelope.

## Constitution Check

*Pre-research and post-design assessment; compliance is a design assessment, not a passed implementation test.*

| Principle | Plan and verification |
| --- | --- |
| I. Equal shared access | Server authorization permits either enabled partner to manage shared events; integration tests cover both actors. |
| II. Authoritative synchronization | Per-viewer revisions, complete UID-scoped snapshot, stale response rejection and read-only offline status; tests cover conflict, account switch and reconnect. |
| III. Dependable reminders | Indexed, bounded due queue and deduplication; recipient/timing/retry tests and explicit notification availability guidance. External push receipt is not guaranteed. |
| IV. Privacy | Per-occurrence effective visibility enforced server-side on all routes and delivery; verify requests, snapshots, offline caches and visibility transitions. Previously authorized offline copies cannot be remotely recalled. |
| V. Spanish and accessible mobile | Spanish UI/errors/push; keyboard, screen reader, zoom, mobile touch and focus restoration scenarios. |
| VI. Free-tier operation | Reuse current services and scheduler. **Release gate pending measurement** of combined cron CPU, D1 quotas, subrequests, backlog and actual workloads; do not claim free-tier viability until it passes. |

No intentional constitution violation is proposed. The free-tier/timing combination is a feasibility risk: if measurements fail, stop and revisit the design rather than assume paid infrastructure or weaken requirements.

## Project Structure

### Documentation (this feature)

```text
specs/011-events-calendar/
├── spec.md
├── design.md and calendar-mock.html
├── plan.md
├── research.md
├── data-model.md
├── contracts/events-api.md
├── contracts/events-ui.md
└── quickstart.md
```

### Source Code (repository root)

```text
migrations/                    # versioned event and notification schema
src/shared/                    # event types, validation, bounded recurrence projection
src/worker/                    # authenticated event routes, storage, reminder scheduler
src/client/                    # Events view, form, event API, snapshot and synchronization
src/client/calendar-view.ts    # existing task calendar patterns; preserve task boundaries
tests/unit/                    # recurrence, validation, synchronization, notification logic
tests/integration/             # access, transactional mutations, D1, scheduler and retries
tests/browser/                 # desktop/mobile event calendar and keyboard workflows
```

**Structure Decision**: Keep events as a separate domain alongside existing tasks and bucket list. Share tested date utilities and notification delivery infrastructure where suitable; keep event-specific authorization, revisions, recurrence and reminder state explicit.

## Implementation approach

1. Add a versioned schema and shared event contracts. Define server-side validation, bounded recurrence with stable identities, Monday-anchored weekly rules, skip-invalid month/year anchors, inclusive ending and elapsed-time durations. For recurring series require creator-selected standing handling for nonexistent local times (skip or move forward) and repeated local times (earlier or later instant); explain the choice in Spanish. Initial ambiguous/nonexistent inputs require explicit resolution. Cover historical/future zone changes, range intersection and exceptions moved across ranges.
2. Add authenticated collection and mutation routes with conditional updates, viewer-specific revisions, atomic invalidation of pending reminder work, and 404 privacy. Whole-series edit clears individual changes and cancellations; warn before applying. Treat all exceptions, including individual privacy changes, as effective-visibility data: collection output must neither expose private exception content nor reconstruct a hidden occurrence from its shared template. Mutations are version checked.
3. Implement complete authorized snapshots with UID-scoped local storage and independently tracked event revision. Refresh after mutations; never replace full snapshots with partial writes. Account switching resets in-memory state. Explicitly distinguish a stale offline snapshot from a live authorization check; a remote privacy change cannot erase a copy on a disconnected device.
4. Extend existing scheduled notification processing with indexed bounded projection, per-recipient logical deduplication, invalidation on mutation, current audience check, and device fanout. The existing `notification_events` schema is task-specific, so an event-capable migration or separate outbox is needed. Distinguish a target already elapsed when created/rescheduled (never backfill) from an eligible target delayed by outage (retry per retention policy). Ensure concurrent change and delivery are safely ordered as far as the external push boundary permits.
5. Implement the separate accessible Eventos view after design review, using existing visual components and the documented mobile/desktop hierarchy. Cover forms, recurrence, time-zone choices, single/series edit and delete, reminders, stale offline state, errors, notification permission and focus.
6. Run focused unit, integration, browser and full applicable checks. Run the quota and scheduler feasibility gate with existing notification workload included, then document the outcome and any manual two-device accessibility/push tests.

## Complexity Tracking

No constitution exceptions proposed. Recurrence exceptions, automatic clock-change handling, UID-scoped privacy and a durable reminder outbox are required by the feature; their cost and free-tier fit must be verified.
