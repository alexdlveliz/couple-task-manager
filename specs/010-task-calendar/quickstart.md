# Quickstart: Validate the Task Calendar

Follow the [local setup](../../README.md) and [fixture account guide](../../scripts/README.md). Use Node.js 22.12+, pnpm 12.16.1, the local Firebase Auth emulator and local D1 fixtures.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install
make lint
make test
```

For interactive checks, start `make serve` and open the local URL in a browser using playwright-cli. Use a fresh fixture account or a disposable local database. For targeted Playwright tests use the Worker preview on port 8787 with the Auth emulator running, and stop the development Worker if it occupies that port.

## Acceptance walkthrough

1. Seed dated shared tasks across the current, adjacent and prior months. Include one completed, one overdue, two on the same day, one near local midnight and one private dated task per account. Include an undated task.
2. On desktop, time how long it takes from opening Tablero to finding a known upcoming task. Verify the board switch, current month, previous and next navigation, Hoy, Spanish empty states and all three visibility modes. Verify that desktop date cells show selectable task titles and that all tasks on a crowded date are reachable. Check dates at December to January rollover and around leap day.
3. Repeat on a narrow touch viewport. Tap a day with multiple tasks and open each task by its title. Check Spanish labels, readable completed state, keyboard navigation and screen-reader announcements.
4. Edit a deadline within the same month and across a month boundary, clear a deadline, cancel an edit, and exercise a save failure. Check month retention, entry placement after reconciliation and focus after each dialog close. Verify list editing and actions still work.
5. Refresh from the other account to verify saved shared edits and private isolation. Go offline after loading data, reload, and verify cached month navigation, read-only behavior and stale-data messaging. Reconnect and change accounts on the same browser to verify isolation.
6. Review existing task notification integration checks and record automated and manual results separately.

Use the [UI contract](contracts/calendar-ui.md) and [data model](data-model.md) for expected behavior.

## Local validation record

### Automated checks

- `make lint` and `make test` passed. Chromium, Firefox, WebKit, mobile Chrome, and mobile Safari reported 274 passed and 6 skipped across their full browser suites. Each project passed all three new calendar tests, including read-only access after an offline reload.

### Calendar projection

- The unit tests cover Monday-first weeks, leap day, December-to-January navigation, and deadline placement on either side of local midnight in `America/Guatemala`. They also cover same-day ordering, visibility, and dated completed tasks.

### Browser walkthrough

- Desktop Chromium and a 360 px touch-emulated Chromium session showed the month layout without horizontal overflow. Keyboard activation opened Calendario. Previous and next month navigation and Hoy used the same board-local month. A crowded date exposed all three tasks, including the completed task marked Hecha. The visibility filter persisted between list and calendar.
- Both fixture accounts viewed the same shared tasks. The second account saw its own dated private task on a date that also held a private task for the first account. The first account’s task did not appear in the second account’s calendar.
- Keyboard navigation crossed December into January and reached February 29, 2028. An empty month and an empty selected day showed Spanish messages. A task with a 23:55 local deadline appeared on its local due date.
- In the local D1 demo, a shared task moved within its month and then into the next month. The calendar retained its displayed month after both saves. The second partner refreshed and saw the new due date, then opened and closed the editor using touch. Cancel restored focus to the originating entry. Clearing the deadline kept the task in Lista and restored focus to the selected-day heading.
- A simulated 503 during save preserved the draft in the editor and the last saved placement in the calendar. On the same mobile browser, offline month and day navigation remained available with editing disabled. After reconnecting and signing in as the other fixture account, the board defaulted to Lista. Going offline again showed only that account’s authorized data.

### Outstanding verification

- Repeat the touch walkthrough on a physical device and verify the calendar announcements and editor focus with a screen reader. The browser walkthrough used keyboard controls, touch emulation, and accessible labels.
