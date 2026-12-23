# shadcn Component Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task after user review. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Introduce shadcn/ui and migrate the app's applicable interface controls while retaining its current colors and visual styling.

**Architecture:** Add shadcn's Vite configuration and locally owned component source, adapting generated classes to the existing Jardín styling. Migrate one screen or cohesive control group at a time; preserve domain components and data flows, using shadcn primitives inside them where a corresponding primitive exists. Establish before-and-after desktop and mobile visual references and run the affected behavioral tests throughout.

**Tech Stack:** React 19, TypeScript, Vite, Tailwind CSS 4, pnpm, shadcn/ui, Playwright.

**Spec:** User request in this conversation; existing behavior contracts in `specs/001-shared-task-board/contracts/ui.md`, `specs/008-bucket-list/contracts/bucket-list.md`, `specs/009-simplify-task-board/contracts/board-ui.md`, `specs/010-task-calendar/contracts/calendar-ui.md`, and `specs/011-events-calendar/contracts/events-ui.md`; `.specify/memory/constitution.md`.

## Global Constraints

- Preserve existing colors, typography, sizing, spacing, layout, states, and responsive appearance; allow interaction changes inherent to the selected shadcn component as requested, without changing product rules.
- Keep all user-facing content Spanish; preserve keyboard, assistive-technology and mobile support, 44px touch targets, and visible focus.
- Preserve server authorization, privacy, revision handling, synchronization, read-only offline behavior and notification semantics.
- Node `^22.12.0 || ^24.0.0 || >=26.0.0`; pnpm `12.16.1`; use Tailwind for changed styling.
- Before modifying a function inspect its callers and relevant tests, and read the applicable specs and validation notes.
- Review each logical diff with the user before committing; stage specific files. Do not push or create a PR without the required explicit confirmation.
- Delete all temporary test data after verification. Do not target production services.
- shadcn documentation: https://ui.shadcn.com/docs/installation/vite and https://ui.shadcn.com/docs/components; check the relevant component page before each migration. Generated source is owned by this project and may be restyled.

## Review Focus

- Modal closed with Escape or cancel: focus returns to its originating control, including nested dialogs (Tasks 2–5).
- Offline, saving, or synchronization in progress: disabled mutations and stale-data messaging remain intact (Tasks 2–5).
- Private content and account switching: another account never sees prior private data (Tasks 3–5).
- Empty, invalid, or DST-affected date/time values: Spanish errors and correct stored instant remain intact (Task 4).
- Small screens and keyboard-only use: controls remain reachable, readable and visually consistent (all tasks).

## Component mapping and file structure

- `src/client/SignIn.tsx`: Button, Input, Label, Alert/Field.
- `src/client/TaskForm.tsx`: Dialog, Button, Input, Label, Native Select, Radio Group, Date Picker and time input.
- `src/client/Board.tsx`, `src/client/BoardCalendar.tsx`, `src/client/App.tsx`: Button, Native Select, Alert, Alert Dialog; assess Tabs against existing navigation semantics. Calendar grids remain domain-specific compositions when shadcn Calendar cannot represent task content and selected-day behavior.
- `src/client/BucketList.tsx`: Dialog/Alert Dialog, Button, Input, Textarea, Label, Native Select, Card and Alert where applicable; preserve mobile presentation.
- `src/client/EventForm.tsx`, `src/client/DurationPicker.tsx`, `src/client/EventsCalendar.tsx`: Dialog/Alert Dialog, Button, Input, Textarea, Label, Checkbox, Radio Group, Native Select, Date Picker/Calendar and Popover where appropriate. Preserve recurrence and multi-event calendar domain logic.
- `src/client/NotificationSettings.tsx`: Dialog, Button and Alert; retain permission and delivery states.
- `src/client/styles.css`: existing visual source of truth; adapt selectors where generated primitive markup changes, without introducing new colors or overriding the theme globally.
- `components.json`, `tsconfig.json`, `vite.config.ts`, `package.json`, `pnpm-lock.yaml`: shadcn setup and compatible import aliases. `src/client/components/ui/` holds generated, adapted primitives; `src/client/lib/utils.ts` holds the standard `cn` utility.
- Domain layouts and components with no equivalent are retained, not mechanically replaced. For each visible control, record the inspected shadcn alternative and choice in the migration inventory added in Task 1.

### Task 1: Establish the baseline and install shadcn with sign-in controls

**Files:** Modify `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `vite.config.ts`, `src/client/styles.css`, `src/client/SignIn.tsx`; create `components.json`, `src/client/lib/utils.ts`, `src/client/components/ui/button.tsx`, `input.tsx`, `label.tsx`, and `docs/superpowers/plans/shadcn-component-inventory.md`; verify `tests/browser/auth.spec.ts` and `tests/browser/accessibility.spec.ts`.

**Interfaces:** Generated `Button`, `Input`, and `Label` retain standard HTML props and `className`; `cn(...inputs: ClassValue[]): string` merges classes. Later tasks reuse these components.

- [ ] Record every screen/control in the inventory above, its matching shadcn component URL, implementation decision, and status. Capture comparable desktop and mobile screenshots of sign-in, board, task form, bucket list, event form/calendar and notification settings with temporary local fixtures; record viewport, browser, state and storage location. Follow the local README and use `playwright-cli` for interactive checks.
- [ ] Run `pnpm run test:browser -- tests/browser/auth.spec.ts tests/browser/accessibility.spec.ts` against the configured local preview and auth emulator; record baseline failures.
- [ ] Configure the existing Vite project following the current shadcn Vite instructions, using an `@/*` alias to `src/client/*` consistently in TypeScript and Vite. Generate Button, Input and Label with the pnpm CLI; inspect all generated changes and remove any default theme or font changes that alter the existing appearance.
- [ ] Adapt the generated primitives and migrate sign-in, retaining accessible names, input types, autocomplete, busy/error states and existing styling. Add a browser assertion that invalid sign-in still exposes its Spanish alert and the submit button is disabled while pending if the existing suite does not already cover it.
- [ ] Run `pnpm run typecheck`, `pnpm run build`, and `pnpm run test:browser -- tests/browser/auth.spec.ts tests/browser/accessibility.spec.ts`; compare sign-in screenshots at both viewport sizes and document any discrepancy for correction.
- [ ] Present this task's diff for review, then commit the reviewed files as `feat(ui): initialize shadcn and migrate sign-in`.

### Task 2: Board, navigation and notification controls

**Files:** Modify `src/client/App.tsx`, `src/client/Board.tsx`, `src/client/BoardCalendar.tsx`, `src/client/NotificationSettings.tsx`, `src/client/styles.css`, inventory; add needed generated files under `src/client/components/ui/`. Verify `tests/browser/board.spec.ts`, `calendar.spec.ts`, `notifications.spec.ts`, `offline.spec.ts`, and `accessibility.spec.ts`.

**Interfaces:** Use Task 1 primitives; expose shadcn Native Select, Alert Dialog and Dialog with their standard component APIs. Preserve existing exported screen component props.

- [ ] Inspect callers and current tests; check the matching shadcn pages and update inventory choices, including whether navigation is semantically Tabs or ordinary navigation.
- [ ] Add or extend browser coverage for confirmation cancel and Escape restoring focus, offline mutation controls being disabled, and notification permission/error messaging; assert existing Spanish accessible names.
- [ ] Generate and adapt the needed primitives, then migrate controls in the named screens. Keep calendar event/task composition and all existing classes and layout as visually equivalent as possible.
- [ ] Run `pnpm run typecheck` and `pnpm run test:browser -- tests/browser/board.spec.ts tests/browser/calendar.spec.ts tests/browser/notifications.spec.ts tests/browser/offline.spec.ts tests/browser/accessibility.spec.ts`; compare desktop/mobile baseline screenshots including open dialogs.
- [ ] Present the diff for review, then commit reviewed files as `refactor(ui): migrate board and notification controls`.

### Task 3: Bucket list controls

**Files:** Modify `src/client/BucketList.tsx`, `src/client/styles.css`, inventory; add required generated primitives in `src/client/components/ui/`. Verify `tests/browser/bucket-list.spec.ts`, `offline.spec.ts`, and `cache-isolation.spec.ts`.

**Interfaces:** Reuse Tasks 1–2 primitives; preserve exported `BucketList` props and existing form data shapes.

- [ ] Inspect callers, bucket-list spec, contract and tests; look up each matching shadcn component and record the mapping.
- [ ] Add or extend browser coverage for form validation, cancel/Escape focus restoration, offline editing disabled, and account isolation where existing tests do not exercise the migrated controls.
- [ ] Migrate form fields, buttons, cards and dialogs using adapted shadcn primitives. Keep item links, category choices, mutation behavior and responsive layout intact.
- [ ] Run `pnpm run typecheck` and `pnpm run test:browser -- tests/browser/bucket-list.spec.ts tests/browser/offline.spec.ts tests/browser/cache-isolation.spec.ts`; compare desktop/mobile screenshots including editing and confirmation states.
- [ ] Present the diff for review, then commit reviewed files as `refactor(ui): migrate bucket list controls`.

### Task 4: Task and event forms, dates and duration

**Files:** Modify `src/client/TaskForm.tsx`, `src/client/EventForm.tsx`, `src/client/DurationPicker.tsx`, `src/client/styles.css`, inventory; add needed generated primitives in `src/client/components/ui/`. Verify `tests/browser/deadline.spec.ts`, `private-task-form.spec.ts`, `events.spec.ts`, `event-recurrence.spec.ts`, `event-accessibility.spec.ts`.

**Interfaces:** Preserve `TaskForm`, `EventForm`, and `DurationPicker` exported props; preserve existing string date/time values, `convertDeadline` and event recurrence validation contracts. Compose shadcn Date Picker from Popover and Calendar and use the appropriate time input; map local calendar dates without UTC day shifts.

- [ ] Inspect all callers, relevant specs, contracts, validation notes and existing tests; document shadcn alternatives for date/time, duration, radio, checkbox, select and text controls in the inventory.
- [ ] Add focused browser assertions for empty and partially filled dates, an invalid or DST-transition local time, recurrence controls, keyboard date selection, dialog focus restoration and offline/busy disabled state; retain the existing validation and persisted instant assertions.
- [ ] Migrate task and event fields, dialogs and duration controls to adapted shadcn primitives. Preserve the existing visual appearance and Spanish labels while allowing the date picker interaction to follow the selected shadcn composition.
- [ ] Run `pnpm run typecheck`, `pnpm run test:unit`, and `pnpm run test:browser -- tests/browser/deadline.spec.ts tests/browser/private-task-form.spec.ts tests/browser/events.spec.ts tests/browser/event-recurrence.spec.ts tests/browser/event-accessibility.spec.ts`; compare both viewport sizes, including open date picker and invalid states.
- [ ] Present the diff for review, then commit reviewed files as `refactor(ui): migrate task and event forms`.

### Task 5: Events calendar and full regression

**Files:** Modify `src/client/EventsCalendar.tsx`, `src/client/styles.css`, inventory; add any necessary generated primitives in `src/client/components/ui/`. Verify `tests/browser/event-management.spec.ts`, `event-privacy-offline.spec.ts`, `event-accessibility.spec.ts`, `event-sync-race.spec.ts`, and `events.spec.ts`.

**Interfaces:** Reuse prior primitives; preserve `EventsCalendar` props, event projection, occurrence/series management and focus-target behavior. Use a domain calendar composition if shadcn Calendar cannot meet the existing multi-event grid and agenda contracts; document the specific mismatch.

- [ ] Inspect callers, events spec, UI contract and tests; complete the inventory for every remaining visible control and document any retained domain component and the shadcn alternative considered.
- [ ] Add or extend browser assertions for occurrence/series confirmation, cancel/Escape returning focus, private events hidden from the other account, offline read-only state and synchronization errors.
- [ ] Migrate calendar buttons, choices, alerts and dialogs, retaining visual design and existing domain behavior.
- [ ] Run `pnpm run typecheck`, `pnpm run test:unit`, `pnpm run test:integration`, `pnpm run build`, and the full `pnpm run test:browser` under the documented local prerequisites. Compare all baseline screenshots at both viewport sizes, including open dialogs, focus and disabled states; fix discrepancies and repeat affected checks.
- [ ] Remove temporary fixtures, update inventory with actual outcomes and outstanding manual device/screen-reader checks, and present the complete diff for review. After review, commit the final logical unit as `refactor(ui): migrate event calendar controls`.
