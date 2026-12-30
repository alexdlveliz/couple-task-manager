# Shopping capacity and latency validation

Status: **not validated for release**. The workload and targets are defined in [research.md](research.md) and [quickstart.md](quickstart.md).

Local two-account and D1 measurements are recorded below. They establish useful local results but do not directly observe server commit time, reproduce production traffic, or establish combined free-tier headroom.

Before release, complete the two-person walkthrough and measure combined usage including existing features, authorization, retries, copies, and cascades. Compare actual consumption with the applicable free-tier allowances.

## Local characterization, 2026-12-30

A disposable Miniflare D1 integration fixture loaded 10 lists and 10 templates with 50 items each. The three SQL statements used for a changed shopping snapshot reported 1, 20, and 1,000 rows read respectively (1,021 total), excluding authorization and other queries. One serialized JSON snapshot was 166,743 bytes. A conditional read returned 304. Two fixture partners made 200 alternating check requests; the mutation batches reported 2,400 rows read and 1,004 rows written in total, excluding partner authorization and any work outside those batches. Local Worker wall time was 1 ms median, 3 ms p95 and 5 ms maximum as reported by the test environment's coarse clock. These figures are local characterization, not Cloudflare billing measurements. The test discards its data after each run.

A separate two-context Chromium run measured 40 alternating checks on one item. All 40 converged within three seconds after the successful response was observed; the maximum was 2,304 ms. The elapsed time from the Playwright click call to observing the local checkbox state was at most 38 ms. These are local harness measurements: response observation is later than actual server commit, and Playwright adds automation overhead to the local feedback timing. The run covered checks only, used service workers blocked, and does not satisfy the prescribed mixed checks, edits, copies, and removal measurement. Reproduce the check-only trial with `SHOPPING_LATENCY=1 pnpm exec playwright test tests/browser/shopping-latency.spec.ts --project=chromium` against the documented disposable local services.

Complete Worker request and byte totals, authorization costs, retries and copy/cascade costs, combined traffic from other features, and production free-tier headroom remain unmeasured. Complete the manual two-partner walkthrough and account-wide measurement before release.

A second disposable two-context Chromium trial exercised 40 mixed changes: 10 checks, 10 item edits, 10 template-to-list copies, and 10 list finishes/removals. Both fixture accounts submitted changes through the authenticated API while the receiving account kept the relevant shopping view visible. All 40 converged within three seconds after the successful response was observed; the maximum measured delay was 2,323 ms. This uses API-submitted mutations rather than a full manual two-person UI walkthrough, and does not measure actual server commit time directly. Run with `SHOPPING_LATENCY=1 pnpm exec playwright test tests/browser/shopping-mixed-latency.spec.ts --project=chromium` against disposable local services.

## Free-tier comparison

As checked on 2026-12-30, Cloudflare documents daily free allowances of 5 million D1 rows read, 100,000 D1 rows written, and 100,000 Worker requests ([D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)). Under the research assumptions, 200 changed reads at 1,021 rows plus 3,400 unchanged revision reads at one row are approximately 207,600 rows, or 4.15% of the D1 read allowance, before authorization and other queries. The locally observed 1,004 mutation-batch writes for 200 checks are approximately 1.0% of the write allowance, before other mutations and account activity. The assumed 3,600 polling requests plus 200 mutation requests are at least 3.8% of the Worker request allowance, before refreshes, retries, and other features. These are incomplete workload estimates, not measured account-wide headroom or release approval. Production metrics and combined usage still need review.

The local Wrangler session was not signed in when checked. The account owner elected to leave production headroom as an open release gate; no production usage was queried.
