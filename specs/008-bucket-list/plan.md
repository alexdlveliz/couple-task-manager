# Implementation plan for Lista de deseos

**Branch** `feature/bucket-list` · **Spec** [008](spec.md)

## Summary

Add a separate shared bucket list to the signed-in app. Follow the [mobile UI design](ui-design.md) and use the existing two partner accounts.

## Technical context

Use React and TypeScript in the existing PWA, the Cloudflare Worker API and D1, Firebase Authentication, and IndexedDB. Extend the Vitest and Playwright suites. Two partners share one list and refresh every 15 seconds while actively viewing it. Conditional requests avoid transferring unchanged lists.

## Constitution check

The design gives both partners equal access through server-side authorization. D1 revisions and UID-scoped copies support consistent reads and read-only offline use. Spanish mobile and accessibility scenarios are part of acceptance. Bucket list writes stay outside the task notification and reminder pipeline. Board delivery continues to depend on existing device permissions, platform services, and free-tier availability. Normal two-person use requires no new service or paid plan. The design meets these gates after Phase 1. See the [quickstart](quickstart.md) for verification.

## Design

- [Research and decisions](research.md)
- [Data model and lifecycle](data-model.md)
- [API and UI contracts](contracts/bucket-list.md)
- [Validation and rollout](quickstart.md)

Add the migration and Worker routes, then connect the client through the existing authenticated API and shared cache invalidation. Complete the mobile UI and validate with both accounts. Apply the additive migration before publishing the Worker and client to an authorized target.
