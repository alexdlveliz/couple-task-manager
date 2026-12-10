# Quickstart: Validate the Simplified Task Board

## Local prerequisites

Follow the [README](../../README.md) and [fixture account guide](../../scripts/README.md). Install the repository-supported Node.js version and pnpm 12.16.1, Java, OpenSSL and Playwright browsers. Prepare the example environment files and use the `demo-shared-task-board` Firebase emulator and local D1.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install
make test
```

For interactive checks use `make serve`. For a targeted browser run, use the built Worker preview at port 8787 with the Auth emulator already running. Leave the dev Worker stopped while using preview.

```sh
pnpm run test:unit -- tests/unit/board-view.test.ts
pnpm run test:integration -- tests/integration/tasks.test.ts
pnpm run test:browser -- tests/browser/board.spec.ts tests/browser/accessibility.spec.ts
```

## Acceptance checks after implementation

1. **Filter and counts**. Freeze the board clock midweek. Create the seven pending deadline fixtures and one completed fixture from story 1. Verify active/today/week/future/overdue counts of 7/2/4/1/3 and section counts of 1/4/2/1. Add private fixtures for each partner and compare all three dropdown modes from both accounts. Repeat at midnight and Monday’s boundary in the displayed time zone.
2. **Edit and complete**. Tap titles on pending and completed rows to open the existing editor. Repeat by Tab and Enter or Space, confirming visible focus. Change a title and deadline, save, and check grouping. Complete via the circular control and verify one move, focus and announcement, then reopen using the same circular control and verify the task returns to its pending group. Save an edit from the second partner before quick completion from a stale first view. Verify the newer title, assignee and deadline survive.
3. **Delete**. Swipe left and verify vertical scrolling stays usable. Reveal the same action by keyboard and pointer. Cancel by button and Escape, then confirm. Check focus, count changes and removal after reload for both authorized accounts. Delete from pending and completed groups. Verify the other account cannot delete a private row and a stale edit or completion cannot restore a deleted row.
4. **Offline and recovery**. Load a board, go offline and reload from its authorized snapshot. Verify the stale indication and read-only behavior. Simulate a failed write and verify the error and resync path. Reconnect and switch accounts on the same browser to confirm the private cache boundary.
5. **Upgrade and notifications**. In a disposable migration fixture, seed all four legacy states, both visibilities, a private-only changed case, and deadline and dedup rows. Upgrade and compare IDs, timestamps, ownership, deadline cycles, revised conditional responses and old cached snapshots. Verify a fresh schema also rejects retired statuses. Confirm shared and creator-only completion events, no duplicate event on retries, and no future overdue notification for deleted rows.
6. **Accessibility and visual layout**. On a narrow touch screen and with keyboard and a screen reader, verify the dropdown, card order, row labels, completed and overdue states, and dialog choices. Check focus after edit, completion, cancellation and deletion.

Compare outcomes with the [board contract](contracts/board-ui.md), [API contract](contracts/task-api.md) and [data model](data-model.md). Record each command run and distinguish manual checks from automated results.

## Final controls, status terms, and rollout

- **Visibility filter**: **Todas / Compartidas / Privadas** dropdown (`Todas` default).
- **Summary & groups**: Active total (**tareas activas**) with **Hoy**, **Esta semana**, **Más adelante**, **Vencidas** metrics, above **Vencidas**, **Esta semana**, **Más adelante**, and **Hechas** cards.
- **Canonical statuses**: `todo` (**Pendiente**) and `completed` (**Completada**); `0007_simplify_task_status.sql` maps legacy `in_progress` and `blocked` to `todo` in place and must roll out together with the compatible Worker and client.
- **Row & dialog actions**: Circular status button (`Completar tarea` / `Marcar como pendiente`), title button (`Editar tarea`), **Acciones** / left-swipe **Eliminar** reveal, and confirmation dialog (**Eliminar tarea** with **Cancelar** and **Eliminar**).

## Recorded validation (2026-12-10)

- **Code quality (`make lint` after `make format`)**: Passed (`eslint . --max-warnings 0`, `prettier --check .`, `tsc --noEmit`).
- **Unit tests (`pnpm run test:unit`)**: Passed — 20/20 files, 172/172 tests (including `board-view.test.ts`, `validation.test.ts`, `api.test.ts`, `snapshot-store.test.ts`, `private-tasks-migration.test.ts`).
- **Integration tests (`pnpm run test:integration`)**: Passed — 15/15 files, 72/72 tests (including `schema.test.ts`, `routes.test.ts`, `tasks.test.ts`, `task-notifications.test.ts`, `overdue-notifications.test.ts`, `snapshot-race.test.ts`).
- **Full workflow (`make test`)**: `typecheck`, `test:unit`, `test:integration`, `build`, local D1 migrations (`0001`–`0007`), and `seed:local` passed. In `test:browser` (11 specs × 5 projects), `chromium` and `firefox` passed all specs; `mobile-chrome`, `webkit`, and `mobile-safari` hit timeouts/failures (4 `board.spec.ts` cases on mobile/WebKit projects plus `bucket-list.spec.ts`, `cache-isolation.spec.ts`, and `notifications.spec.ts` cases).
- **Viewport inspection (Playwright Chromium at `390x844` mobile and `1280x800` desktop)**: Verified zero horizontal overflow, 2×2 mobile metric grid and 1-row desktop metric grid, first group heading (`Vencidas`) and first row visible in the mobile first viewport, `+ Nueva tarea` clear of the mobile bottom navigation, and single-column desktop card layout.
- **Manual assistive-technology check (screen reader)**: Not run in this automated environment; remains an outstanding manual check.

