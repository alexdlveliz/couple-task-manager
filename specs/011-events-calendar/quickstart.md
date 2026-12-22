# Quickstart and Validation: Events Calendar

The calendar supports one-time and recurring events, individual or series management, and best-effort reminders. See [validation.md](validation.md) for checks actually run and outstanding validation. Use only local/emulator services and test accounts. See [README](../../README.md) and [fixture instructions](../../scripts/README.md) for full environment prerequisites and credentials.

## Setup

Use the repository's required Node and pnpm versions, install from the lockfile, and prepare the local environment files as documented. In separate terminals:

```sh
pnpm exec firebase emulators:start --only auth --project demo-shared-task-board
pnpm exec wrangler d1 migrations apply shared-task-board --local --env local
pnpm run seed:local
pnpm run dev
```

Use only local D1 and the demo authentication project. For browser tests, stop the development Worker on port 8787, build and start the local Worker preview, and leave the auth emulator running:

```sh
pnpm run build
pnpm run preview:worker
```

In another terminal run `pnpm run test:browser`. Consult README for preview prerequisites and environment configuration.

Apply all pending local migrations before seeding, including `0008_events.sql`, `0009_event_reminders.sql`, and `0010_event_mutation_tokens.sql`. Remote migrations are a separate operation: follow the README's backup and target-verification instructions. The approved layout uses a month grid with entries on desktop and a compact month with the selected-day agenda on mobile; see [design.md](design.md).

The local Worker does not invoke its minute schedule automatically. Event reminders use the existing notification configuration and eligible device registrations. They are best effort: a submission does not prove receipt, retries can repeat a submission, and reminders more than 24 hours late are excluded from recovery. On supported iPhones, web push can require installation to the Home Screen. A previously authorized offline snapshot can remain on a disconnected device after an event becomes private, until it reconnects and refreshes.

## Automated validation

```sh
pnpm run typecheck
pnpm run lint
pnpm run test:unit
pnpm run test:integration
pnpm run build
pnpm run test:browser
```

Add targeted tests before running the suite: recurrence (all intervals and endings, invalid monthly/yearly dates, daylight-saving gap/overlap choices, duration, moves, range intersections, far-future counts), access and privacy for two accounts, revision conflicts and online/offline UID caches, series override cleanup, and scheduler targets/dedup/invalidation/retry/late recovery. Confirm no tasks or bucket-list items appear in Eventos or vice versa.

## Manual acceptance

1. Sign in as each fixture partner on desktop and phone. Create shared and private one-time events; verify only eligible users can find and manage each, and that multi-day events appear on overlapping dates.
2. Create each recurrence mode, weekly weekdays, no end/end date/count. Verify dates and 24-hour advance and start targets, including viewers in fixed-offset and clock-changing time zones and automatic input resolution.
3. Edit and cancel one occurrence; verify others are intact. Edit the whole series; verify the confirmation explains that individual changes and cancellations are replaced and that the resulting calendar agrees.
4. With supported, enabled notification devices for both fixture accounts, verify recipient rules and Spanish messages for shared/private reminders. Test denied/unsupported states without blocking saves. Push submission is not proof of delivery; record actual device results separately.
5. Disconnect after a successful snapshot; verify stale read-only data and disabled editing, reconnect and verify revision refresh. Switch accounts; check no previous partner's private events or snapshots appear. Verify shared-to-private changes after reconnection, and document that an already disconnected client can retain its previous authorized snapshot.
6. Navigate dates, dialogs, recurrence choices, errors, and focus restoration using keyboard and a screen reader; check mobile touch targets, long titles, overflow, zoom, and empty/error states.
7. With local controlled-clock fixtures, run the combined scheduler under representative and burst workloads, including task notifications and a recovery backlog. Record Worker CPU, request/subrequest counts, D1 rows read/written including indexes, storage, and target-to-submission latency; compare account-wide daily totals across environments against current free-tier limits. Do not claim the release gate has passed without measured evidence.

The existing reminder integration tests check functional behavior; they do not measure production Worker CPU, account-wide use, or device receipt. Record fixture sizes, scheduler passes and timing, the measurement environment, and the source of each quota metric. Start the account-wide request estimate with 1,440 scheduled invocations per day for each minute-triggered environment, then add other Worker traffic. Include table and index writes and other Workers and databases sharing the account. If production-representative metrics or a physical-device or screen-reader check are unavailable, record them as unverified rather than estimating a pass.

For the reproducible local characterization, run:

```sh
pnpm exec vitest run --project integration tests/integration/event-capacity.test.ts --reporter=verbose --disableConsoleIntercept
```

The recorded local burst needed five simulated passes, with the last stub submission four minutes after its target. This exceeds the approximately one-minute goal for that fixture and requires throughput review. It uses a stub transport and local wall time; it does not measure Cloudflare CPU or account-wide usage. The user will review server metrics; the free-tier release gate remains unpassed. The [validation report](validation.md) records measured results and links to the published quotas; recheck those quotas when performing the server review.

Record commands, environments, results, and untested physical-device or accessibility scenarios in a feature validation report. No production database, credentials, or notification subscriptions belong in test fixtures.
