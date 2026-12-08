---
description: "Implementation checklist for the shared bucket list"
---

# Tasks for Lista de deseos

**Input**: [Specification](spec.md), [implementation plan](plan.md), [data model](data-model.md), [research](research.md), [API and UI contracts](contracts/bucket-list.md), [UI design](ui-design.md), and [quickstart](quickstart.md).

**Checklist**: `[P]` marks tasks with independent prerequisites and separate files. `[US1]`, `[US2]`, and `[US3]` identify the story served. The checklist covers the full design. Reconcile existing work against each task and verify it before checking it off.

## Phase 1 · Setup

- [X] T001 Prepare the local environment using `README.md`, `Makefile`, and `scripts/README.md`. Use the existing demo Firebase project, two fixture accounts in separate browser contexts, and a local D1 database with board data for the migration check.

## Phase 2 · Foundational prerequisites

- [X] T002 [P] Define the entry, details, link, category, and snapshot shapes in `src/shared/bucket-list.ts`. Apply the data model constraints “a client-generated UUID, required trimmed title and fixed category, optional trimmed description and budget note, ordered links, and server-assigned creation time” and “an absolute HTTP or HTTPS URL and an optional trimmed display label.” Make the URL the fallback display label. Use category values `viajes`, `comida`, `lugares`, `planes`, and `compras`; allow zero links and use a nullable `completedAt`.
- [X] T003 [P] Implement the additive schema in `migrations/0006_bucket_list.sql` with dedicated D1 entry, retired-ID, and shared revision storage. Store ordered links as JSON, make creation time server-assigned and completion time nullable, and preserve existing board and notification data. Use the existing migration workflow in `README.md` to verify the upgrade against seeded local D1.

## Phase 3 · User Story 1 · Save an idea together (P1, MVP)

**Goal**: Both partners can create and browse the same online list from the signed-in app.

**Independent test**: Sign in as both partners in separate contexts. Open **Lista de deseos** from **Tablero**, create one valid idea each in under a minute without assistance, and verify both ideas and their details in both accounts. Verify creation order, category filters, rejected invalid input and unauthorized access, and the board on return.

### Tests

- [X] T004 [P] [US1] Cover GET and POST in `tests/integration/routes.test.ts`, including unauthenticated and unauthorized requests, both authorized partners, Spanish validation and the 64 KiB limit, revision and ETag changes, an unchanged conditional GET, and live-ID retries without overwriting or duplicating entries.
- [X] T005 [P] [US1] Cover initial **Tablero** navigation, **Pendientes → Todas**, cross-account creation and refresh, creation ordering, links with and without labels, category filtering, Spanish empty and validation states, and return to the board in `tests/browser/bucket-list.spec.ts`.

### Implementation

- [X] T006 [US1] Implement GET and POST in `src/worker/bucket-list.ts` with atomic entry and revision writes and a consistent revision/entries read. Sort pending entries by creation time and completed entries by completion time, “both descending with descending ID as the tie-breaker.” Return `{ revision, entries }` with the `"bucket-r<revision>"` ETag, 304 on a match, and `{ revision }` on create. Validate the entire payload, enforce 64 KiB, and return 201 for a new ID, 200 for a live ID without replacement, and 404 for a retired ID.
- [X] T007 [US1] Wire GET and POST in `src/worker/index.ts` through existing Firebase bearer authentication and two-partner authorization. Use the existing Spanish error envelope and non-cacheable response policy across bucket-list routes.
- [X] T008 [US1] Add authenticated GET and POST client calls in `src/client/api.ts`. Handle conditional GET and 304, and use the same client-generated UUID throughout retries of a single creation attempt. Treat the mutation response as a revision only.
- [X] T009 [US1] Implement the online refresh lifecycle in `src/client/bucket-sync.ts` and wire it in `src/client/App.tsx`. Refresh on entry, reconnect, focus, visibility, after a mutation, and every 15 seconds while the list is visible. Use the ETag of the last complete result, ignore obsolete account or request results, and preserve authorized data with Spanish stale feedback and disabled mutations after a failed read.
- [X] T010 [US1] Build the list, details, and create form in `src/client/BucketList.tsx` with responsive layout in `src/client/styles.css`. Include wrapping category controls, Spanish list and filter empty states, mobile-safe **+ Nueva idea**, ordered fields, editable link rows, labeled or URL link text, and retained form input with actionable Spanish errors. Use the UI design’s touch targets, dialog focus management, selected states, and live announcements.
- [X] T011 [US1] Connect the signed-in **Tablero** and **Lista de deseos** navigation and component actions in `src/client/App.tsx` and `src/client/BucketList.tsx`. Keep **Tablero** as the launch view. Show pending ideas in **Todas** on first entry and show a successful new idea at the top of that view. Verify board workflows still work after switching.

## Phase 4 · User Story 2 · Maintain the list and see completed ideas (P2)

**Goal**: Either partner can edit, complete, reopen, or permanently delete ideas from either account.

**Independent test**: Create ideas with both accounts, then use the other account to edit details and links, complete two ideas, reopen one, cancel deletion, and confirm deletion of active and completed ideas. Verify synchronized results, completion order, preserved categories, and zero task notification or reminder effects.

### Tests

- [ ] T012 [P] [US2] Cover both authorized partners and unauthorized requests for both PUT routes and DELETE in `tests/integration/routes.test.ts`. Assert validation and missing-entry behavior, repeat completion and reopening without revision drift, edit preservation of completion time, retired-ID create rejection, and zero effects on task data, notification events, or reminders for all bucket mutations.
- [ ] T013 [P] [US2] Cover cross-account editing and link changes, completion ordering, reopening with category retention, and canceling and confirming deletion in both views in `tests/browser/bucket-list.spec.ts`. Verify the active filter is preserved when returning to **Pendientes** and failed saves preserve user input.

### Implementation

- [ ] T014 [US2] Implement details updates, completion, reopening, and deletion in `src/worker/bucket-list.ts`. Apply “Completion sets that time once, reopening clears it, and edits preserve it” and “Deletion removes entry content, retaining only the retired UUID to reject replayed creates.” Advance the shared revision in the entry write transaction for actual changes. Preserve creation time and leave task, notification, and reminder storage untouched.
- [ ] T015 [US2] Wire `PUT /api/bucket-list/:id`, `PUT /api/bucket-list/:id/completion`, and `DELETE /api/bucket-list/:id` in `src/worker/index.ts` through the same authorization, error, and cache policy as GET and POST. Return `{ revision }` on success and handle invalid payloads and missing entries per the contract.
- [ ] T016 [US2] Add client mutation calls in `src/client/api.ts` and connect them to the post-mutation refresh in `src/client/App.tsx`. Keep server snapshots authoritative and expose failed saves for retry.
- [ ] T017 [US2] Extend `src/client/BucketList.tsx` and `src/client/styles.css` with **Completado**, its distinct empty state, detail editing, completion and reopen actions, and a separate accessible deletion confirmation that names the idea. Show completed ideas with their category, restore the active filter on return, and announce outcomes in Spanish. Disable actions when the list cannot be updated.

## Phase 5 · User Story 3 · Review saved ideas offline (P3)

**Goal**: Each partner can read their last authorized list offline and recover current data after reconnecting.

**Independent test**: Load active and completed ideas, disconnect, and verify read-only access with stale feedback. Change an idea from the other account, reconnect, and verify the list refreshes and the notice clears. Verify the initial-connection message for an account without a snapshot and verify sign-out and account switching with another tab open.

### Tests

- [ ] T018 [P] [US3] Cover separate board and bucket revisions, pre-existing board-only records, project and UID scoping, joint invalidation, and rejection of a delayed write after generation advance in `tests/unit/snapshot-store.test.ts`.
- [ ] T019 [P] [US3] Cover offline active and completed reads, no local snapshot, disabled mutations, failed sync and reconnect, sign-out and cross-account access, and a second open tab in `tests/browser/bucket-list.spec.ts`.

### Implementation

- [ ] T020 [US3] Extend `src/client/snapshot-store.ts` to hold “at most one complete bucket snapshot per Firebase project and UID, with a revision and an ordered collection of entries for display.” Keep the feature snapshots in separate fields of the existing account record, read board-only records, and enforce “Account invalidation removes both local feature snapshots and advances the write generation so delayed responses cannot restore them.”
- [ ] T021 [US3] Integrate cached reads and generation-checked writes in `src/client/bucket-sync.ts` and connect them in `src/client/App.tsx` to the existing sign-out, account-switch, and cross-tab invalidation lifecycle. Persist only complete authorized GET snapshots. Clear in-memory bucket data on account invalidation and refresh on reconnect.
- [ ] T022 [US3] Complete the offline states in `src/client/BucketList.tsx` and `src/client/styles.css`. Present readable active and completed details from the last authorized snapshot, visibly mark stale data on offline or failed reads, disable saves and other mutations, explain when an initial connection is needed, and clear stale feedback after a successful refresh.

## Phase 6 · Polish and cross-cutting validation

- [ ] T023 Run `make lint` and `make test` using `Makefile` and the local prerequisites in `README.md`. Record actual results and remaining checks in `specs/008-bucket-list/quickstart.md`.
- [ ] T024 Perform the manual scenarios in `specs/008-bucket-list/quickstart.md` and `specs/008-bucket-list/ui-design.md`. Check 320 px, 390 px, and desktop widths, long titles and URLs, filters, the software keyboard, the final row above the create button, 44 px targets, keyboard focus and restoration, and screen-reader announcements. Record both partners’ create times, board regression and notification isolation results, and any pending checks in `specs/008-bucket-list/quickstart.md`.
- [ ] T025 During an authorized rollout, follow `README.md` and `specs/008-bucket-list/quickstart.md` to apply the additive D1 migration before publishing the Worker and client. Repeat the two-account walkthrough on the selected target and record the result in `specs/008-bucket-list/quickstart.md`.

## Dependencies and execution order

`Setup → Foundation → US1 → US2 → US3 → Local validation → Authorized rollout`

- **Setup and foundation**. T001 precedes T002 and T003. The shared contract and migration can be developed in parallel from the design and must be ready before US1 implementation.
- **US1**. After foundation, write the contract and browser checks, then implement the read and create slice. T006 precedes T007. T008 precedes T009. T011 integrates the Worker path, online refresh, and UI after T007, T009, and T010. Validate this slice before extending the same files for US2.
- **US2**. Build on the shared entry lifecycle and online sync from US1. T014 precedes T015, and T016 supplies the mutation actions for T017. Verify both views and both accounts before the offline walkthrough.
- **US3**. Build on the authorized GET and account lifecycle from US1. The full offline scenario uses US2 to prepare completed ideas. T020 precedes T021, and T022 consumes the integrated sync state.
- **Validation**. Run T023 and T024 after the three stories. T025 follows local validation and target authorization.

## Parallel examples

| Story | Tasks that can run together |
| --- | --- |
| US1 | T004 covers GET and POST in the Worker suite while T005 covers navigation, creation, and filtering in the browser suite. |
| US2 | T012 covers mutation, revision, and isolation contracts while T013 covers the cross-account lifecycle in the browser suite. |
| US3 | T018 covers snapshot persistence and invalidation while T019 covers the offline and account-switch walkthrough. |

## Implementation strategy

1. Deliver **US1** as the MVP after setup and foundation. Demonstrate signed-in navigation, idea creation and browsing, and synchronized online access for both partners.
2. Add **US2** and verify the lifecycle across both accounts, including completion sorting and confirmation for permanent deletion.
3. Add **US3** and verify read-only offline access, successful reconnect, and sign-out isolation.
4. Review diffs with the user before each incremental commit. Run the local validation before preparing an authorized rollout.
