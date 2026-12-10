---
description: "Implementation tasks for the simplified task board"
---

# Tasks: Simplify Task Board

**Input** [Spec](spec.md), [plan](plan.md), [approved UI brief](ui-brief.md), [research](research.md), [data model](data-model.md), [board contract](contracts/board-ui.md), [API contract](contracts/task-api.md), and [quickstart](quickstart.md).

**Format** `[ID] [P?] [Story?] Description`. Paths are relative to the repository root. `[P]` identifies work that can run alongside other tasks after its named prerequisites. Inspect current callers and tests before altering a function. Stage explicit paths and commit logical units only after the user reviews their diffs.

## Phase 1 — Setup

- [X] T001 Prepare the existing local D1 and Firebase demo environment from `README.md` and `scripts/README.md`. Confirm the feature pointer in `.specify/feature.json`, the checkout target, and the next migration slot under `migrations/`. Record the baseline and use local fixture accounts only.

**Local baseline** `feature/simplified-tasks` at `8e96d52`, feature pointer set to `specs/009-simplify-task-board`, with migrations through `0006_bucket_list.sql`. Typecheck and local demo startup passed on Node 24.20.0 and pnpm 12.16.1 using local D1 and the demo Firebase project.

## Phase 2 — Foundational status and compatibility

- [X] T002 [P] Add `migrations/0007_simplify_task_status.sql` to map `in_progress` and `blocked` to `todo` atomically in place and enforce the canonical statuses on future inserts and status updates. Advance the global revision once for a changed board and each affected slot once, with overflow rollback. Preserve identity, title, timestamps, assignee, visibility, creator, deadline, ownership triggers and indexes, notification cycles, dedup rows and historical events. Queue no migration notices.
- [X] T003 [P] Implement the shared status and form contract in `src/shared/contracts.ts`, `src/shared/validation.ts`, `src/worker/tasks.ts` (creation default only), and `src/client/TaskForm.tsx`. Apply the data-model rules “`todo` means pending. `completed` means complete. A new task starts `todo`”, “Existing optional instant”, “Shared tasks have one assignee and both partners can manage them. Private tasks are assigned to their creator”, and “Visibility and creator stay fixed after creation.” Preserve “Existing identity, title validation and creation/edit timestamps.” Keep the old board compiling until US1 replaces it by narrowing affected status maps and defaults in `src/client/Board.tsx` and `src/client/board-view.ts`.
- [X] T004 After T003, normalize valid legacy snapshots on read in `src/client/snapshot-store.ts` while retaining project, UID, schema version and generation checks and the existing missing-visibility fallback. Reject unknown statuses and keep canonical server-response validation in `src/client/api.ts`. Persist only complete authorized snapshots.
- [X] T005 After T002–T004, extend the upgrade and legacy-cache regression checks in `tests/unit/private-tasks-migration.test.ts`, `tests/unit/snapshot-store.test.ts`, and `tests/integration/schema.test.ts`. Exercise fresh and upgraded schemas, private-only ETag effects, overflow rollback, deadline/dedup preservation, retired-status rejection and offline reads with a legacy snapshot. Update canonical status fixtures where the narrowed contract makes existing assertions invalid.

**Checkpoint** The two-state contract works on new and upgraded databases, and previously authorized offline data still opens.

## Phase 3 — US1: See what needs attention (P1)

**Independent test** Run the spec’s midweek fixture from both accounts. With all eight tasks visible, expect summary counts of 7 active, 2 today, 4 this week, 1 future, 3 overdue, and group counts of 1/4/2/1. Repeat with each filter, empty results and at Monday rollover.

- [X] T006 [US1] Implement a one-pass filtered projection in `src/client/board-view.ts` using the existing Temporal and display-zone logic in `src/client/deadline.ts`. Group by Monday-through-Sunday local dates, compare instants for overdue, and keep each matching task in exactly one group. Cover the fixture above, instant and week boundaries, offset shifts and undated tasks in `tests/unit/board-view.test.ts`.
- [X] T007 [P] [US1] Implement the approved warm cream and forest-green layout in `src/client/styles.css`. Keep the workspace navigation and typography, place the active total above a two-by-two mobile metric grid, use a single metric row when space permits, and keep full-width groups in a readable desktop column. Keep **Nueva tarea** clear of mobile navigation and the final row scrollable above both.
- [X] T008 [US1] After T006 and T007, render the labeled **Todas / Compartidas / Privadas** dropdown, active summary, and **Vencidas / Esta semana / Más adelante / Hechas** cards in `src/client/Board.tsx`. Reuse the clock refresh and authorized task input. Show section counts, assignee names and deadline text, explicit overdue/completed cues, group empty states and first-use creation. Leave enough first-viewport space for the first group and first row on a typical populated phone without sync alerts. Keep existing edit, status, and delete entry points reachable during this increment. Remove the Kanban toggle, obsolete assignee filter and orphaned `src/client/Kanban.tsx`.
- [X] T009 [US1] Update `tests/browser/board.spec.ts` and `tests/browser/deadline.spec.ts` for the new grouping and visibility controls. Verify both accounts, empty states, and the summary/card order at narrow and wide viewports using the approved `specs/009-simplify-task-board/ui-brief.md`.

## Phase 4 — US2: Complete a task in one action (P1)

**Independent test** Activate the circular control once on a pending task. Verify its move, count changes and persisted state from both authorized accounts. Reopen it in the editor. Complete a stale row after the other partner saves title, assignment and deadline changes and verify all three survive.

- [X] T010 [P] [US2] Extend `tests/integration/routes.test.ts`, `tests/integration/tasks.test.ts` and `tests/integration/task-notifications.test.ts` with the status-only PATCH contract, including bad payloads, shared access independent of assignment, private isolation, a stale-client/concurrent edit, duplicate requests, deleted IDs, scoped revisions, recipient rules and unchanged deadline cycles.
- [X] T011 [P] [US2] Add a PATCH payload validator in `src/shared/validation.ts` accepting exactly `{ "status": "completed" }`. Add `complete(id)` to `src/client/api.ts` using the current authenticated request, cancellation and save-result checks. Update `tests/unit/validation.test.ts` and `tests/unit/api.test.ts` for the two client-side contract boundaries.
- [X] T012 [US2] After T010 and T011, implement the authenticated item PATCH and Allow header in `src/worker/index.ts`. In `src/worker/tasks.ts` and `src/worker/task-notification-events.ts`, classify against the current authorized row and atomically update only status, edit timestamp, revisions and events. Preserve other row fields and deadline cycles. An already-completed row returns its current save result without a new write or event. A deleted or invisible row returns the existing missing-task response.
- [X] T013 [US2] After T008 and T012, replace the interim row status control with the leading labeled circular completion button in `src/client/Board.tsx` and `src/client/styles.css`. Wire quick completion through `src/client/App.tsx` to `api.complete` and the existing coordinator in `src/client/sync.ts`. Block duplicate submissions, announce confirmed moves, restore focus to the moved title or board control, and refresh after unconfirmed errors. Keep editor reopening through PUT. Verify the row move, reload and reopen using `tests/browser/board.spec.ts`.

## Phase 5 — US3: Delete a task with confirmation (P2)

**Independent test** On pending and completed rows, reveal **Eliminar** by swipe and by the visible row-actions button. Cancel, dismiss with Escape, then confirm and reload. Verify both authorized views, unauthorized private deletion, focus recovery and future overdue cancellation.

- [X] T014 [P] [US3] Verify the existing shared and creator-only deletion, revision isolation, no resurrection after delete and overdue cancellation in `tests/integration/tasks.test.ts`, `tests/integration/snapshot-race.test.ts` and `tests/integration/overdue-notifications.test.ts` after T012. Extend these tests where needed and reuse `src/worker/tasks.ts` and `src/client/api.ts` for deletion.
- [X] T015 [US3] After T013 for the shared row files, implement swipe-left reveal and the visible labeled row-actions button in `src/client/Board.tsx` and `src/client/styles.css`. Preserve vertical scrolling and keep swipe, title activation and completion independent. Route both reveal paths to the same **Eliminar** action.
- [X] T016 [US3] After T015, replace the interim confirmation in `src/client/Board.tsx` with an accessible modal that names the task, starts on **Cancelar**, contains focus and supports Escape. Reuse the deletion action in `src/client/App.tsx` with confirmed result feedback. Restore focus to a row action on cancellation or failure and to the next available row or group heading after successful removal.
- [X] T017 [US3] After T016, update `tests/browser/board.spec.ts` and `tests/browser/accessibility.spec.ts` for touch swipe, pointer and keyboard action paths, dialog confirmation and cancellation, failed deletion feedback, preservation of scroll, and focus recovery.

## Phase 6 — US4: Edit a task from its title (P2)

**Independent test** Open a pending task by tapping its title and save a change. Tab to a completed task title and activate it with Enter or Space. Confirm the correct editor opens with visible focus, saving regroups a task when appropriate, and closing returns focus.

- [X] T018 [US4] After T015–T017 for the shared row files, replace the interim edit button with a native title button for pending and completed rows in `src/client/Board.tsx` and `src/client/styles.css`. Provide a Spanish accessible label, visible focus, and wrapping titles and assignee names, with metadata under the title and independent completion and delete controls.
- [X] T019 [US4] After T018, route title activation to the existing editor and preserve save and cancel behavior in `src/client/App.tsx` and `src/client/TaskForm.tsx`. Restore focus to the originating title after the editor closes or to the board heading if the row is unavailable. Verify touch, keyboard, and updated counts after saving in `tests/browser/board.spec.ts` and `tests/browser/accessibility.spec.ts`.

## Phase 7 — Polish and cross-cutting validation

- [ ] T020 [P] Review active guidance in `README.md` and `specs/009-simplify-task-board/quickstart.md` for the final board controls, status terms and coordinated rollout. Preserve historical feature requirements as records of their original scope.
- [ ] T021 After all story checkpoints, run `make test` and the two-account, migration, offline and manual assistive-technology scenarios in `specs/009-simplify-task-board/quickstart.md`. Inspect the rendered first viewport on mobile and desktop, including long titles, the narrow metric grid, and spacing above fixed controls. Record commands, observed results, and any gaps in `specs/009-simplify-task-board/quickstart.md` after T020.
- [ ] T022 After T021, review the final diffs against `specs/009-simplify-task-board/spec.md`, `specs/009-simplify-task-board/ui-brief.md` and `.specify/memory/constitution.md`. Check the task changes against FR-001–FR-012 and SC-001–SC-005. Keep commits, pushes and PR creation subject to `AGENTS.md`.

## Dependencies and execution order

- **Setup → Foundation → US1 board integration → US2 row completion → US3 row deletion → US4 title editing → Final validation.**
- US2’s PATCH contract and Worker implementation can start after the foundation while US1 is underway. US3’s existing server-side delete coverage can proceed after T012 while US2’s row integration is underway.
- The UI integration tasks share `Board.tsx`, `App.tsx`, styles and browser specs. Sequence these edits. Each story checkpoint can be tested with existing paths for actions assigned to later stories.

## Parallel examples

| Story | Disjoint work |
| --- | --- |
| US1 | T006 projection and unit checks alongside T007 styling. Merge before T008. |
| US2 | T010 Worker integration checks alongside T011 shared validator and client API work. |
| US3 | T014 server deletion validation alongside US2 row integration, followed by sequential row and dialog work. |
| US4 | T018 and T019 share editor and row behavior and are sequential. T020 documentation can proceed alongside them once its content is known. |

## Implementation strategy

Use the foundation plus US1 as the first demoable MVP slice. It proves filtering, counts, card grouping and the mobile-first design. Add completion, deletion and title editing as separately verifiable increments. Run final cross-story validation before integration or release.
