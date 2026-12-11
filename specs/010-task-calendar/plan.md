# Implementation Plan: Task Calendar

**Branch**: `feature/calendar-view` | **Date**: 2026-12-11 | **Spec**: [Task Calendar](spec.md)

**Input**: Feature specification from `specs/010-task-calendar/spec.md`

## Summary

Add a month calendar inside Tablero. Keep the view switch and one visibility filter at the board level. Derive calendar entries from the current authorized task snapshot and route selection through the existing App-owned task editor.

## Technical Context

- **Language/Version** — TypeScript and React on Node.js 22.12+ with pnpm 12.16.1.
- **Primary Dependencies** — Existing Temporal polyfill for date arithmetic and time-zone conversion, React for UI and state, and the current Firebase Auth and Cloudflare Worker integration.
- **Storage** — Existing D1 task records and UID-scoped snapshots.
- **Testing** — Vitest projection and regression checks, Playwright browser flows, manual keyboard, touch and screen-reader checks.
- **Target Platform** — Desktop and mobile browsers and the installed PWA.
- **Project Type** — Task workspace within the existing web app.
- **Performance Goals** — Users can locate an upcoming task within 30 seconds in the acceptance scenario. Month navigation uses the loaded task snapshot.
- **Constraints** — Spanish UI, shared-task parity, creator-only private tasks, read-only offline access, existing task save and reconciliation behavior.
- **Scale/Scope** — Two authorized partners and one month at a time. Calendar projection processes the authorized tasks in one pass per relevant change.

## Constitution Check

The proposed design passes the pre-research and post-design checks.

| Principle | Design and verification |
| --- | --- |
| Shared access and equal agency | Both partners can edit shared entries through the existing modal. Verify with two accounts. |
| Consistent and available task information | Project the current authorized snapshot. Verify saved edits, failed saves, partner refresh and offline reload. |
| Dependable reminders | Use the existing task save path and its configured notification behavior. Run notification regression coverage. Delivery still depends on permissions and service availability. |
| Privacy and restricted access | Project only the account's authorized snapshot. Verify private isolation online, offline and on account switch. |
| Spanish and accessible mobile use | Verify Spanish labels, touch day selection, keyboard operation, status cues and focus restoration with assistive technology. |
| Simple free-tier operation | Reuse existing requests, storage and dependencies. Calendar navigation requires no additional service requests. |

## Project Structure

```text
specs/010-task-calendar/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
└── contracts/calendar-ui.md

src/client/
├── App.tsx
├── Board.tsx
├── BoardCalendar.tsx        # proposed
├── calendar-view.ts        # proposed
└── styles.css

tests/unit/                 # calendar projection and board regression coverage
tests/browser/              # calendar flow and workspace regression coverage
```

### Implementation sequence

1. Inspect Board and App callers and existing focus assertions. Keep switch, filter and calendar state above the conditional view within the signed-in board. Use the board clock and time zone for month and deadline calculations. Keep list-only gestures and actions scoped to the list.
2. Build and validate the month projection, including month and year boundaries, leap days, local midnight, completed tasks and visibility modes.
3. Implement **Tareas en el mes** from the [interactive concepts](calendar-concepts.html). Show task titles inline on desktop with a way to reveal any overflow, and use a compact grid with task counts and a selected-day list below it on mobile. Add Spanish calendar controls and selectable entries. Use semantic controls, expose selected day and completion state, and keep the mobile month legible with a day task list.
4. Connect both views to the same edit handler. Restore focus after close and reconciliation when the originating entry still exists, with a view-specific fallback when it moves or disappears.
5. Validate against the [UI contract](contracts/calendar-ui.md) and [quickstart](quickstart.md). Review existing list actions, editor behavior and notification coverage alongside calendar scenarios.
