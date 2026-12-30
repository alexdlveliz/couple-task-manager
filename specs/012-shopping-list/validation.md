# Shopping list validation

## Phase 1–3 local baseline

On 2026-12-30, Node 24.20.0 and pnpm 12.16.1 were available. The documented development ports were free before setup. A disposable Firebase Auth emulator and local D1 database were created for `demo-shared-task-board`, seeded with both local partners and an outsider, and removed after the checks.

The Worker integration tests apply the shopping migrations to a populated board and check constraints, cascading isolation, snapshot ordering, conditional reads, authorization, item versions, checked-state ordering, cursor retries, missing targets and invalid requests. Unit tests cover validation, account-scoped storage, revision and generation guards, single-flight polling, backoff, visibility and late responses.

Two independent browser contexts exercise both partner identities, automatic changes in both directions, list creation, item details and removal, the custom measure, preserved drafts, stale edits, retry and focus after a checked item moves. The generated shopping data and stream cursors were deleted; an explicit post-test query against the disposable database reported zero shopping collections, items and streams.

## Checks run

- `pnpm run quality` passed: lint, formatting and typecheck.
- `make test` passed with the unit and integration suites, builds, and all five browser profiles. Across the browser profiles, 404 tests passed and six were skipped by the existing suite. This run preceded moving the online check sender into the synchronization module.
- After that move, the four shopping scenarios passed across all five browser profiles (20 passes), and an additional removed-item race passed in Chromium. The latest code was rebuilt for the race check.
- A separate populated local D1 migration test and an in-memory SQLite migration check preserved an existing task. The temporary databases and emulator were removed.

## Phase 4 local validation

On 2026-12-30, Phase 4 (`T022`–`T027`) added the persistent per-account check queue in the UID-scoped IndexedDB record, ordered cross-tab replay, acknowledgment overlay projection, offline UI states and guarded sign-out.

Unit coverage (`tests/unit/shopping-queue.test.ts`, `tests/unit/shopping-sign-out.test.ts`) exercises legacy record recovery, atomic sequence allocation under concurrent writers, stream persistence across refreshes, generation invalidation and late acknowledgment guards, matching-head-only removal, storage failures, projection ordering and pending-count formatting, plus sign-out cancellation and confirmation outside Compras.

Browser coverage (`tests/browser/shopping-offline.spec.ts`) uses `serviceWorkers: "allow"` so the Workbox PWA service worker serves the shell on offline reload. Two independent partner contexts verify offline toggles surviving reload and syncing on reconnect, disabled non-check controls offline, preserved partner detail edits, missing-target explanations after item removal, lost-response retry after a newer partner check, two tabs on one account sharing one ordered stream without sequence conflicts, and sign-out cancellation/confirmation outside Compras with account isolation.

Checks run:

- `pnpm run quality` passed after Prettier formatting (lint, format check, typecheck).
- `pnpm exec vitest run --project unit` passed after Prettier formatting (31 files, 247 tests).
- `pnpm run test:integration` passed (26 files, 103 tests) and `pnpm run build` succeeded before the formatting-only pass.
- Against the local Worker preview on port 8787 with the local Auth emulator and local D1, `shopping-lists.spec.ts` and `shopping-offline.spec.ts` passed 10/10 on Chromium, and `shopping-offline.spec.ts` passed 5/5 on `mobile-chrome`. These browser runs preceded the formatting-only pass, after which `quality` and unit tests were re-run.
- `pnpm run test:unit` (`unit-workflows` project) did not pass while the Firebase Auth emulator occupied port 9099: `tests/unit/make-serve.test.ts` and `tests/unit/make-test.test.ts` failed with `Port 9099 is unavailable`. The port-free `unit` project passed.
- Fixture cleanup deleted all UUID-named test lists and observed stream cursors. A before/after `shopping_streams` comparison around additional test runs confirmed no test stream rows remained. Pre-existing local D1 rows (the `Testing` list and six earlier stream cursors) were left untouched. The Worker preview and Auth emulator processes were stopped after verification.

## Phase 5 local validation

On 2026-12-30, Phase 5 (`T028`–`T034`) added reusable templates (`Plantillas`), list-to-template (`Guardar como plantilla`) and template-to-list (`Nueva lista`) atomic copies, independent `nameVersion`/`detailVersion` conflict handling, quoted `If-Match` template deletion, and online-only template controls.

Integration coverage (`tests/integration/shopping-templates.test.ts`) exercises template CRUD, independent concurrent name vs. item edits, mixed-status list-to-template and template-to-list copies with fresh UUIDs and reset versions/checked states, template deletion isolation, stale/missing/cross-kind copy rejections, and partner authorization.

Browser coverage (`tests/browser/shopping-templates.spec.ts`) exercises both partner accounts sharing templates, saving a mixed-status list as a template, creating a new list from a template with unchecked items, independent template edits, deletion confirmation and partner visibility, concurrent item and rename stale conflicts with draft preservation and explicit retry, and offline disabled template controls.

Checks run:

- `pnpm exec playwright test tests/browser/shopping-templates.spec.ts --project=chromium --project=mobile-chrome` passed 6/6 against the local Worker preview on port 8787 with the local Auth emulator (`demo-shared-task-board`) and local D1.
- `pnpm run quality` (lint, format check, typecheck), `pnpm exec vitest run --project unit`, and `pnpm run test:integration` (27 files, 106 tests) passed after the final edits.
- The local Worker preview and Auth emulator processes were stopped after verification, and disposable test lists/templates were cleaned up by the browser fixture teardown.

## Scope and remaining validation

Phases 1–5 implement online lists, offline-capable checks, and reusable templates. Finishing lists (`T035`–`T039`) and release-wide boundary, capacity, and accessibility validation (`T040`–`T043`) remain in phases 6–7. The browser checks use emulated profiles; physical-device and screen-reader checks have not been performed. The local two-account tests do not establish the 40-update latency target or production free-tier headroom.
