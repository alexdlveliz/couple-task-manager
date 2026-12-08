# Research decisions

| Decision | Rationale | Alternatives considered |
| --- | --- | --- |
| Store entries in dedicated D1 tables with an independent revision. | A bucket change can synchronize without modifying task data or scheduling. | Modeling ideas as tasks would couple unrelated data lifecycles. |
| Keep ordered links as JSON on each idea. | Links are read and replaced with idea details in one write. | A child table would add queries and multi-row updates for links that have no independent lifecycle. |
| Use revision ETags and refresh while the list is visible. | This follows the board's synchronization cadence and avoids downloading unchanged data. | A realtime channel would introduce infrastructure for two accounts. |
| Store bucket and board snapshots in separate fields of the existing account record. | Each snapshot can advance independently and both share one atomic invalidation and generation check. | A new cache database would add a second cleanup operation. |
| Generate an ID before create and retire deleted IDs. | Retrying a lost response cannot duplicate or restore an idea. | Server-generated IDs would require a separate idempotency key. |
