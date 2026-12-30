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

## Scope and remaining validation

Phase 3 implements online lists and checks. Persistent offline check queues, templates, finishing lists and release-wide capacity and accessibility validation remain in phases 4–7. The browser checks use emulated profiles; physical-device and screen-reader checks have not been performed. The local two-account tests do not establish the 40-update latency target or production free-tier headroom.
