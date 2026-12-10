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
