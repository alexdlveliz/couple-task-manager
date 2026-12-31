# Local validation after implementation

Use a disposable checkout with local D1 only. Follow the [setup guide](../../README.md) and [fixture instructions](../../scripts/README.md). Use Node 22.12+ and pnpm 12.16.1. In a fresh checkout only, run

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install
cp .env.example .env.local
cp .dev.vars.example .dev.vars.local
pnpm exec firebase emulators:start --only auth --project demo-shared-task-board
```

Keep the emulator running. In another terminal run

```sh
pnpm exec wrangler d1 migrations apply shared-task-board --local --env local
pnpm run seed:local
pnpm run dev
```

Open the local app in separate browser profiles for the two fixture partners. Use [UI](contracts/ui.md) and [API](contracts/api.md) expectations. Record elapsed times and outcomes.

1. Each partner creates a list and adds three products in under two minutes. Include free text quantity, a measure without quantity, Otro and a note. Reject blank names and blank custom measures without losing input. Verify separate lists and counts on both accounts. Keep both profiles visible side by side. Across 40 changes in both directions, measure time from server commit to the other screen updating without interaction. Include checks, edits, copies and removal. Expect at least 38 updates within 3 seconds and all to converge.
2. Check an item. Save the mixed list as a template and create a new list in under two minutes per partner. Verify all details and unchecked copies. Edit and delete the template. Verify both lists remain independent.
3. Open the same item for editing in both profiles. Save a quantity in one and a note in the other. Verify rejection, preserved draft and review before retry. Repeat for template items and names. Verify independent template edits succeed.
4. Disconnect one profile after loading the list. Toggle twice, check another item and reload offline. Verify final local state, pending text and blocked detail edits. Edit the same item online in the other profile. Reconnect and verify the latest details survive and the last server check wins.
5. Delay replay with network interception. Attempt finishing and verify the pending warning. Release replay and verify a fresh selection is required. Repeat with a removed item and a finished list. Verify explanations, no resurrection and continued replay. Drop a successful check response, apply a partner check, then retry the original request. Verify the partner change survives.
6. Finish an empty and a fully checked list without prompts. Cancel an incomplete finish. Reopen the modal and change the list from the other profile before confirming. Verify refresh and explicit retry. Repeat with a stale complete view. Verify removal for both partners and no history.
7. Queue a check and cancel sign-out. Verify recovery. Confirm sign-out and switch users. Verify no prior cached contents or replay. Test missing credentials, a nonpartner and wrong parent IDs against every route. Verify denial and no data changes.
8. Repeat core flows with keyboard, mobile viewport and screen reader. Check focus after row movement, Spanish announcements, long names and heading hierarchy. Verify no shopping notifications or reminders.
9. Run the [capacity scenario](research.md) and record combined usage and latency. Verify unchanged refreshes return 304. Exercise two tabs, storage failure, interrupted copies and retries. Record unresolved checks.

Remove test lists and templates, clear disposable browser data and discard the isolated local database. Stop local processes before running the automated suite with free ports as documented in README.

```sh
make lint
make test
```

Expect type, unit, integration, build and five browser profiles to pass. Verify temporary test data is removed.
