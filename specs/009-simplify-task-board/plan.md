# Implementation Plan: Simplify Task Board

**Branch**: `009-simplify-task-board` (Spec Kit feature identifier, checkout at detached HEAD) | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/009-simplify-task-board/spec.md`

## Summary

Replace the status and Kanban views with a visibility-filtered summary and four date-based list cards. Reuse the task editor and authenticated delete path. Add a status-only completion path and normalize old incomplete statuses while preserving account-scoped offline snapshots and notification history.

## Technical Context

| Area | Repository baseline and design |
| --- | --- |
| Language and tooling | TypeScript, Node.js 22.12+ on the supported lines in `package.json`, pnpm 12.16.1 |
| Runtime | Existing React/Vite PWA, Firebase Authentication and Cloudflare Worker |
| Date math | Existing Temporal polyfill and board display zone |
| Storage | D1 tasks and notification tables, per-partner revisions and UID-scoped IndexedDB snapshots |
| Validation | Vitest unit and Worker integration tests, Playwright browser tests, manual keyboard and screen-reader checks |
| Performance | One pass over the filtered task list for counts and groups. Filtering has no request. Reuse the existing bounded clock refresh and sync cadence |
| Scope | Existing two-partner task board and its supported browsers. Task creation and editor, Bucket List, notification settings and authentication retain their current entry points |

## Constitution Check

| Principle | Pre-design gate and post-design verification |
| --- | --- |
| Shared access and equal agency | Completion, edit and deletion follow existing shared permissions. Verify either partner can act regardless of assignment. |
| Consistent task information | Mutations are authoritative and synchronize via audience revisions. Verify retries, cross-account convergence, stale indication and read-only offline restoration. |
| Dependable reminders | Preserve scheduled eligibility, recipient rules and deadline-cycle deduplication. Test transition events and deletion cleanup. Push delivery remains subject to permission and service availability. |
| Privacy | Worker checks both authorization and row visibility. Verify private rows never affect another partner’s payload, ETag, notices or cache. |
| Spanish and accessible mobile use | Validate Spanish controls, status announcements, touch, focus, keyboard and screen-reader paths. |
| Free-tier operation | No new service or scheduled operation. Confirm the completion batch and client refresh use existing infrastructure for two accounts. |

Both gates pass at design review. The [quickstart](quickstart.md) records the checks to run after implementation.

## Project Structure

### Documentation

- [Research and decisions](research.md)
- [Data model and upgrade](data-model.md)
- [Task API contract](contracts/task-api.md)
- [Board interaction contract](contracts/board-ui.md)
- [Validation quickstart](quickstart.md)

### Source and validation

| Workstream | Existing integration points | Validation |
| --- | --- | --- |
| State and upgrade | `src/shared/contracts.ts`, `src/shared/validation.ts`, next migration under `migrations/`, `src/client/snapshot-store.ts`, `src/client/api.ts` | Migration fixtures, schema, API parsing and offline cache tests |
| Completion | `src/worker/index.ts`, `src/worker/tasks.ts`, `src/worker/task-notification-events.ts`, `src/client/api.ts`, `src/client/App.tsx` | Route, concurrent mutation, task notification and snapshot-race tests |
| Grouping and interactions | `src/client/board-view.ts`, `Board.tsx`, `TaskForm.tsx`, `App.tsx`, `styles.css` in `src/client/`. Remove `Kanban.tsx` once its callers are gone | Board-view unit tests, board/deadline/accessibility browser tests |
| Delete and reconciliation | Existing `deleteTask`, client `remove`, and `RefreshCoordinator` paths | Revision isolation, failed mutation, no resurrection, overdue cancellation and browser confirmation tests |

## Delivery sequence

1. Land the status contract, migration and legacy cache normalization as one compatible slice. Pin old-schema upgrade and fresh-schema behavior in tests.
2. Add and verify authenticated status-only completion, including atomic event generation, duplicate activation and concurrent edits. Keep full editor replacement and deletion contracts.
3. Replace board controls and grouping using the new contract. Route titles to the existing editor. Verify both touch and no-gesture actions, then remove orphaned Kanban code and update old status fixtures.
4. Run the learning and regression checks in the quickstart, including manual accessibility and a two-account local smoke check. Stage explicit paths and use incremental Conventional Commits after user diff review.

## Complexity Tracking

No constitution exceptions. The status-only request keeps a one-field action from writing stale task details. The existing delete and synchronization infrastructure can be reused.
