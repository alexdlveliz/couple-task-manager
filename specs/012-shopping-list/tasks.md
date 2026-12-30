# Tasks: Shared Shopping Lists

**Input** — [Spec](spec.md), [plan](plan.md), [design](design.md), [research](research.md), [model](data-model.md), [API](contracts/api.md), [UI](contracts/ui.md), [quickstart](quickstart.md).

## Format and paths

Paths are repository-relative. [P] marks independent work within a group. Run each story’s contract tests before its implementation and rerun them at the checkpoint. Inspect callers and tests before changing functions. Use disposable local data and clean up even after failures.

## Phase 1: Setup (Shared Infrastructure)

- [X] T001 Verify local prerequisites and free ports using README.md and scripts/README.md. Establish a disposable emulator and D1 baseline with the quickstart and record results in specs/012-shopping-list/validation.md.
- [X] T002 [P] Prepare isolated two-partner Worker fixtures in tests/integration/shopping-fixtures.ts using tests/integration/setup.ts with cleanup for collections, streams and revision state.
- [X] T003 [P] Prepare two independent signed-in browser contexts and guaranteed teardown in tests/browser/shopping-fixtures.ts using tests/browser/fixtures.ts. Isolate shopping data per run.

## Phase 2: Foundational (Blocking Prerequisites)

- [X] T004 [P] Define shared snapshot, mutation and error types and validators in src/shared/shopping.ts. Apply “Reject blank names after trimming. Normalize empty optional strings to null. Quantity is free text. Measure is null or a FR-004 choice. Require a trimmed customMeasure only for Otro and clear it otherwise.” Use all eight Spanish choices in FR-004.
- [X] T005 [P] Create migrations/0012_shopping.sql with shopping_revision “Singleton integer initially zero.” Define shopping_collections “UUID id, kind (list or template), trimmed nonblank name, nameVersion and version initially 1.” Define shopping_items “UUID id, collectionId foreign key with cascading delete, name, quantity, measure, customMeasure, note, checked and detailVersion initially 1.” Enforce “Lists start false. Templates use null for checked.” Index kind/id and collectionId/checked. Allow duplicate names and omit source links and archives.
- [X] T006 [P] Define shopping_streams in migrations/0013_shopping_streams.sql with “Partner UID and random device stream ID as composite key, lastSequence initially zero and lastOutcome (applied or missing).” Retain cursors across deletion and sign-out without item content.
- [X] T007 [P] Verify migrations on a populated local database, constraints, cascade isolation and shared input normalization in tests/integration/shopping-schema.test.ts and tests/unit/shopping-validation.test.ts.
- [X] T008 [P] Implement authorized GET /api/shopping in src/worker/shopping.ts and src/worker/index.ts. Reuse Firebase and partner guards for every method. Return private no-store snapshots in stable ID order or revision-only 304. Read changed snapshots atomically. Reject unknown fields and use Spanish errors without logging contents.
- [X] T009 [P] Extend src/client/snapshot-store.ts with optional project and UID shopping snapshots. Treat legacy records as unloaded. Guard writes by generation and monotonic revision, preserve other areas and invalidate on account changes.
- [X] T010 [P] Add authenticated JSON and conditional read helpers in src/client/shopping-api.ts using src/client/api.ts. Distinguish 304, authorization, validation, missing, conflict and transient errors. Never replace a complete snapshot with a mutation result.
- [X] T011 Implement src/client/shopping-sync.ts with single-flight refresh on entry, focus, reconnect, successful writes and every two seconds while Compras is visible. Back off on failure, stop hidden polling, cancel stale sessions and preserve drafts and pending intent (FR-016).
- [X] T012 Verify conditional reads, access denial and snapshot consistency in tests/integration/shopping-read.test.ts and timer, visibility, backoff and stale response behavior in tests/unit/shopping-sync.test.ts.

**Checkpoint** — Both accounts can read the same authorized snapshot. Unchanged reads return 304 and older responses cannot overwrite newer state.

## Phase 3: User Story 1 — Organize shared purchases (P1)

**Goal** — Give both partners an online checklist with automatic updates.

**Independent test** — Each partner creates a list and adds three items in under two minutes. Edit, remove, check and uncheck across two visible profiles. Verify counts and group changes without interaction, isolated lists and denied unauthorized access.

### Tests

- [X] T013 [P] [US1] Specify list and item API behavior in tests/integration/shopping-lists.test.ts including invalid fields, wrong parents, stale edits, checked-state independence, revisions, cursor retries and access denial.
- [X] T014 [P] [US1] Specify Option B flows in tests/browser/shopping-lists.spec.ts including empty states, long names, optional measures, Otro, draft recovery, focus after movement and automatic partner updates without navigation or reload.

### Implementation

- [X] T015 [US1] Implement guarded collection and item writes in src/worker/shopping.ts for POST and PATCH /lists, item POST/PATCH and DELETE with quoted detailVersion. Enforce “Name edits advance both. Any child mutation advances version only.” and “Details advance detailVersion. Checks only affect checked and enclosing revisions.” Validate parent membership and increment shopping_revision once per committed visible mutation.
- [X] T016 [US1] Implement checked PUT in src/worker/shopping.ts with boolean, UUID streamId and positive safe integer sequence. Apply server commit order atomically with cursor advancement. Enforce “Only the next sequence can advance the cursor. Consume missing targets atomically without incrementing shopping revision.” Return the prior outcome on identical retry and 409 for gaps or older sequences.
- [X] T017 [P] [US1] Add list, item and check calls in src/client/shopping-api.ts with version guards, stable stream identity and sequence, explicit conflict handling and refresh after writes. Reconcile ambiguous creates before retry.
- [X] T018 [P] [US1] Build reusable Spanish name and item forms in src/client/ShoppingForms.tsx with shared validation, conditional custom measure, preserved drafts and side-by-side saved values on stale edits. Require explicit retry.
- [X] T019 [P] [US1] Build accessible checklist rows in src/client/ShoppingChecklist.tsx with native checkboxes, separate edit actions, pending-first groups, subordinate Comprados, focus restoration and announced counts per design.md.
- [X] T020 [US1] Compose the overview and detail flow in src/client/Shopping.tsx. Show both counts including zero, Nueva lista, Todas las listas, Añadir producto, rename and remove actions. Use Tailwind, Spanish empty/loading/error states and the existing controls. Wire online checks through src/client/shopping-sync.ts with a serialized per-session sender, one stream per tab and stable retry sequences.
- [X] T021 [US1] Integrate Compras in src/client/App.tsx for desktop and mobile navigation. Keep selection across views, isolate sessions and run T013–T014 against both accounts (FR-001–005, FR-012, FR-014, FR-016).

**Checkpoint** — SC-001 and the list portion of SC-002 pass with both partners.

## Phase 4: User Story 3 — Check items while offline (P1)

**Goal** — Recover ordered check changes across reloads without overwriting newer edits.

**Independent test** — Load a list, disconnect, toggle multiple items, reload and reconnect. Verify final states, preserved partner edits, missing-target explanations and account isolation.

### Tests

- [X] T022 [P] [US3] Specify legacy record recovery, atomic sequence allocation, concurrent tabs, generation invalidation, storage failures and late acknowledgments in tests/unit/shopping-queue.test.ts.
- [X] T023 [P] [US3] Specify offline reload, blocked edits, lost responses, partner races, missing targets, retry and sign-out cancellation in tests/browser/shopping-offline.spec.ts. Use a removed item for missing-target coverage before US4.

### Implementation

- [X] T024 [US3] Extend src/client/snapshot-store.ts with persistent stream ID, next sequence, queue and acknowledgment overlay. “Allocate sequence and append {sequence, listId, itemId, checked} atomically.” Preserve stream across refreshes and reset after invalidation. Persist acknowledgment and remove only the matching head.
- [X] T025 [US3] Implement projection and ordered replay in src/client/shopping-queue.ts and src/client/shopping-sync.ts. Replace the online-only sender with one persistent sender per account across tabs. Retry the same sequence after transport failure, report missing targets and continue. Keep acknowledged state until a snapshot reaches the acknowledged revision. Resume after reload and reconnect.
- [X] T026 [US3] Update src/client/Shopping.tsx and src/client/ShoppingChecklist.tsx to derive counts from projected state, mark pending items and show singular/plural pending text. Explain stale data, unavailable actions and storage errors in Spanish. Allow only cached check changes offline.
- [X] T027 [US3] Guard sign-out in src/client/App.tsx and src/client/session-invalidation.ts. Inspect the persisted queue even outside Compras, offer cancellation, invalidate confirmed sessions and prevent late writes or replay under another account. Run T022–T023 (FR-009–014).

**Checkpoint** — SC-003 passes for both partners. A lost response followed by a newer partner check cannot reverse that check on retry.

## Phase 5: User Story 2 — Reuse a shopping list (P2)

**Goal** — Manage reusable templates and copy all details independently in either direction.

**Independent test** — Save a mixed-status list as a template, create two lists from it and change each independently. Verify unchecked copies, stale-edit protection and template deletion isolation.

### Tests

- [ ] T028 [P] [US2] Specify template CRUD, independent concurrent edits, guarded copy rollback, stale sources and authorization in tests/integration/shopping-templates.test.ts.
- [ ] T029 [P] [US2] Specify direct template creation, both copy directions, independent edits, deletion and automatic partner visibility in tests/browser/shopping-templates.spec.ts.

### Implementation

- [ ] T030 [US2] Extend src/worker/shopping.ts with template and item routes, quoted collection version on template deletion and nameVersion/detailVersion conflicts scoped to the changed name or item. Preserve independent edits and enforce online authorization.
- [ ] T031 [US2] Implement opposite-kind sourceId/sourceVersion copies in src/worker/shopping.ts with guarded parent creation and set-based item insertion in one D1 batch. “Use fresh IDs for copies, preserving all details and resetting versions and checked state. Reject stale source versions before any copy.” Prevent partial copies on zero-row guards.
- [ ] T032 [P] [US2] Add template CRUD and copy requests in src/client/shopping-api.ts with stale-source refresh and draft preservation.
- [ ] T033 [P] [US2] Build Plantillas management in src/client/ShoppingTemplates.tsx using shared forms, Spanish empty/error states, explicit conflict review and online-only controls.
- [ ] T034 [US2] Wire Plantillas, blank or template creation under Nueva lista and Guardar como plantilla in src/client/Shopping.tsx. Run T028–T029 and verify both partners complete the copy flow in under two minutes (FR-006–007, FR-012, FR-016).

**Checkpoint** — SC-005 and template synchronization in SC-002 pass independently of finishing.

## Phase 6: User Story 4 — Finish a shopping list (P2)

**Goal** — Remove a list safely without history or changes to templates.

**Independent test** — Finish empty and complete lists immediately. Cancel and confirm incomplete lists. Race a partner edit against selection and confirmation, then retry after refresh. Verify pending changes block finishing.

### Tests

- [ ] T035 [P] [US4] Specify guarded deletion, stale versions, unchecked predicates, missing lists, cascade scope and authorization in tests/integration/shopping-finish.test.ts.
- [ ] T036 [P] [US4] Specify modal focus, cancellation, stale prompts, queued checks, remote removal and replay against finished lists in tests/browser/shopping-finish.spec.ts.

### Implementation

- [ ] T037 [P] [US4] Implement POST /lists/{id}/finish in src/worker/shopping.ts with version and confirmIncomplete. Check stale before incomplete, guard the delete itself and atomically cascade items and advance revision. Return distinct 409 outcomes and leave templates untouched.
- [ ] T038 [P] [US4] Add finish requests and typed stale, incomplete and missing outcomes in src/client/shopping-api.ts.
- [ ] T039 [US4] Integrate Finalizar lista in src/client/Shopping.tsx with the existing alert dialog. Capture the displayed version, recheck local pending work before submission and confirmation, block offline use and require fresh selection after synchronization or stale refresh. Close outdated prompts, explain remote removal and return to overview. Run T035–T036 (FR-008).

**Checkpoint** — SC-004 passes. No finished list reappears and a missing target never blocks subsequent replay.

## Phase 7: Polish & Cross-Cutting Concerns

- [ ] T040 [P] Verify all route permissions, absence of shopping notifications or reminders and unchanged task offline behavior in tests/integration/shopping-boundaries.test.ts and tests/browser/shopping-boundaries.spec.ts (FR-002, FR-015).
- [ ] T041 [P] Run the two-account latency and capacity scenarios in specs/012-shopping-list/quickstart.md and research.md. Record local feedback against 150 ms, at least 38 of 40 partner updates within three seconds, convergence, D1 rows, Worker requests, bytes and combined free-tier headroom in specs/012-shopping-list/capacity.md.
- [ ] T042 [P] Verify keyboard, screen reader, mobile, long names, Spanish feedback and heading hierarchy against specs/012-shopping-list/design.md. Record results and gaps in specs/012-shopping-list/accessibility.md (SC-006).
- [ ] T043 Run make lint and make test using README.md prerequisites. Verify cleanup of all test data, review SC-001–006 and record actual results, release blockers and outstanding checks in specs/012-shopping-list/validation.md.

## Dependencies & Execution Order

Setup → foundation → US1 → US3 → US2 → US4 → polish is the recommended sequence. US2 and US3 each depend on US1. US4 requires US1 and US3 for queue safety. US2 supplies the template preservation scenario. Keep shared files serial even when stories can otherwise progress independently.

Within each story, write contract tests first, implement server and client behavior, then integrate and rerun the independent scenario. Complete T004–T006 before T007–T010, and T008–T010 before T011. Complete each phase before starting its dependents.

### Parallel opportunities

- US1 — T013 and T014 cover different test surfaces. After T016, T017–T019 can proceed together.
- US3 — T022 and T023 can proceed together before storage changes.
- US2 — T028 and T029 can proceed together. After T031, T032 and T033 use separate files.
- US4 — T035 and T036 can proceed together, followed by independent T037 and T038.
- Polish — Use isolated environments for T040–T042 to avoid shared fixtures and port conflicts.

## Implementation Strategy

Start with US1 as the online MVP. Add US3 before field use where connectivity is unreliable. Deliver templates and safe finishing next. Treat the full quickstart and capacity checks as release gates.

Present focused diffs for review before incremental Conventional Commits. Stage specific paths only. Wait for explicit completion and testing confirmation before pushing for a PR.
