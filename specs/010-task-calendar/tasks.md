---
description: "Implementation tasks for Task Calendar"
---

# Tasks: Task Calendar

**Input**: [Specification](spec.md), [plan](plan.md), [research](research.md), [data model](data-model.md), [UI contract](contracts/calendar-ui.md), and [quickstart](quickstart.md).

**Format**: `[ID] [P?] [Story?] Description with file path`. [P] marks independent work on separate files.

## Phase 1: Setup

- [X] T001 Prepare the local emulator, D1 fixtures and board using `README.md` and `scripts/README.md`. Confirm the existing list supports the three visibility modes, opens the editor, and displays the stale-data notice offline.

## Phase 2: Foundational

- [X] T002 Trace the Board caller, board clock, visibility filter and editor focus lifecycle in `src/client/App.tsx`, `src/client/Board.tsx`, `src/client/board-view.ts`, and their coverage in `tests/browser/board.spec.ts` and `tests/unit/board-view.test.ts`. Confirm task input comes from the current account’s authorized snapshot.
- [X] T003 Establish one mounted board shell for both views in `src/client/Board.tsx`. Keep the shared visibility filter and board clock above conditional content and scope list gestures, announcements and focus effects to the list.

## Phase 3: User Story 1 — See upcoming tasks (P1, MVP)

**Independent check**: With both fixture accounts, switch from Lista to Calendario, locate a known deadline, navigate months, verify all three filters, and confirm completed, overdue and undated behavior. On a narrow touch viewport, tap a date and inspect its tasks.

- [X] T004 [US1] Implement the month and date projection in `src/client/calendar-view.ts` from existing task ID, title, “nullable deadline instant”, “status (`todo` or `completed`)”, “visibility (`shared` or `private`)” and ownership. Apply the shared filter, derive local dates with the board zone, group matching dated tasks into the displayed month, and order same-day entries deterministically by deadline and ID.
- [X] T005 [P] [US1] Add responsive styling for **Tareas en el mes** in `src/client/styles.css` using the month grid, desktop inline entries, mobile task counts, and the selected-day list below the grid. Preserve readable titles, visible keyboard focus and usable tap targets.
- [X] T006 [US1] Build the Monday-first month view in `src/client/BoardCalendar.tsx` with Spanish previous/next and Hoy controls, accessible selected-day and completion states, desktop task titles and crowded-date access, mobile day selection, and empty month and day messages. Clear the selected day when it falls outside the displayed month.
- [X] T007 [US1] Wire the Lista / Calendario switch and shared filter in `src/client/Board.tsx`. Default to Lista and open the current month on first calendar entry. Use the authorized snapshot for both views and reset board state on account changes in `src/client/App.tsx`.

## Phase 4: User Story 2 — Edit a task from its date (P2)

**Independent check**: Starting from the month view, open an entry, save a changed deadline, clear a deadline, and cancel another edit. Verify the displayed month, updated placement, and keyboard focus. Repeat after loading the board offline to verify read-only browsing.

- [X] T008 [US2] Wire selectable entries and the shared edit callback across `src/client/BoardCalendar.tsx`, `src/client/Board.tsx`, and `src/client/App.tsx`. Open the existing TaskForm with the chosen task and reuse validation, save, cancellation and reconciliation. Keep the displayed month and derive the new placement from the updated snapshot.
- [X] T009 [US2] Restore focus after dialog close and reconciliation in `src/client/App.tsx` and `src/client/BoardCalendar.tsx`. Return to the originating entry when present, with a selected-day or month-control fallback if it moves or disappears. Preserve list focus restoration and existing save-error recovery.
- [X] T010 [US2] Keep month and day navigation available offline in `src/client/BoardCalendar.tsx` and `src/client/Board.tsx`. Make cached entries readable with editing disabled, and use the existing App stale-data notice and account-scoped snapshot.

## Phase 5: Polish and cross-cutting validation

- [X] T011 [P] Run the existing quality gates from `Makefile` and regression coverage for board projection, task editing, offline access, cache isolation, and notifications under `tests/unit/board-view.test.ts`, `tests/browser/board.spec.ts`, `tests/browser/offline.spec.ts`, `tests/browser/cache-isolation.spec.ts`, and `tests/browser/notifications.spec.ts`.
- [ ] T012 [P] Execute and record the walkthrough in `specs/010-task-calendar/quickstart.md`. Check local midnight, year rollover and leap day, crowded dates, two-account synchronization, offline account switching, and desktop and mobile interaction with touch, keyboard and a screen reader. Record any outstanding verification separately from completed checks.

## Dependencies and parallel execution

- Setup → foundation → US1 → US2 → cross-cutting validation. US2 depends on the US1 calendar entry surface and can be validated from a populated month.
- US1 example: T004 projection and T005 styling can proceed together after T003. T006 integrates the projection and styling.
- US2 example: The wiring, focus and offline tasks share the same components, so implement them in order. After T010, automated regression checks and the manual walkthrough can run in parallel using separate local fixtures or sessions.

## Implementation strategy

Demo US1 first as a browsing milestone. Add US2 before considering the requested feature complete. Present each completed logical diff for review before committing. Push and PR creation follow explicit confirmation that the implementation is complete and tested.
