# Phase 0 — Shopping list decisions

## Shared state

**Decision** — Follow src/worker/bucket-list.ts and src/client/bucket-sync.ts. Read a complete shopping snapshot with a revision and conditional GET. Refresh on entry, focus, reconnect, successful writes and every 2 seconds while Compras is visible, with backoff on failures and one request in flight per client. Use the existing Firebase verification and partner authorization in src/worker/index.ts.

**Rationale** — Both partners share a small dataset. A single snapshot keeps overview counts, details and templates consistent. A matching revision permits a cheap 304. Keep the revision independent of tasks and events.

**Alternatives considered** — Separate per-list caches complicate offline switching and deletion detection. Push subscriptions add operational overhead and shopping notifications are out of scope.

## Atomic writes

**Decision** — Use guarded D1 batches with database-side revision updates. Copy by INSERT SELECT using fresh identities. Evaluate finish eligibility in the guarded delete itself. Use separate versions for item details, names and collection contents.

**Rationale** — A check can coexist with a detail edit. A finish must detect either change. D1 batches execute in order and roll back on failure. A zero-row conditional write is a normal result, so dependent writes must also be guarded. [D1 batch semantics](https://developers.cloudflare.com/d1/worker-api/d1-database/)

**Alternatives considered** — A single global edit version rejects independent changes. A separate read followed by an unconditional delete loses updates. One statement per copied item risks exceeding [D1 limits](https://developers.cloudflare.com/d1/platform/limits/).

## Offline recovery

**Decision** — Extend src/client/snapshot-store.ts with a durable ordered queue and overlay. Use one sender per account across tabs and a persistent stream ID with increasing sequence numbers. Track the highest processed sequence per stream on the server.

**Rationale** — A lost acknowledgment can otherwise cause a retry to undo a newer partner check. A stream cursor needs no item history. Persist the desired boolean, never a toggle instruction. A fresh snapshot cannot erase pending intent.

**Alternatives considered** — Memory-only queues lose changes on reload. Timestamps depend on device clocks. Replaying full item documents overwrites unrelated details.

## Capacity and verification

**Decision** — Benchmark two partners with 10 lists, 10 templates, 50 items each and 200 daily mutations. These are workload assumptions. Measure D1 rows read and written, response bytes, Worker requests and latency alongside existing features.

**Rationale** — At two hours of combined visible use, 2-second polling gives 3,600 scheduled reads. Use a revision-only query for unchanged reads. At 200 changed reads of roughly 1,021 rows plus 3,400 unchanged reads, the shopping queries would scan about 207,600 rows before index and other costs. Count partner authorization separately. Measure actual costs including refreshes, retries, copies, cascades and authentication. Compare combined usage with [D1 free allowances](https://developers.cloudflare.com/d1/platform/pricing/) and [Worker limits](https://developers.cloudflare.com/workers/platform/limits/).

**Alternatives considered** — Continuous background polling consumes quota while idle. Hard product limits require evidence and approval. If measured usage threatens headroom, evaluate push-based invalidation against the same latency target.
