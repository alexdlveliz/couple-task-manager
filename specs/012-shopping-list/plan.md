# Implementation Plan: Shared Shopping Lists

**Branch**: feature/shopping-list | **Date**: 2026-12-30 | **Spec**: [012](spec.md)

## Summary

Add Compras to the existing app using [Option B](design.md). Share temporary lists and reusable templates. Persist check changes offline and reconcile them in server order. Require review when saved details change and a fresh finish decision when the list changes.

## Technical Context

- **Language/Version** — TypeScript 5.9.3, Node 22.12+, pnpm 12.16.1.
- **Primary Dependencies** — React 19.3.1, Firebase 13.1.0, Tailwind 4.3.5, Cloudflare Workers.
- **Storage** — D1 authority and account-scoped IndexedDB snapshots and queues.
- **Testing** — Vitest unit and Worker integration tests, Playwright browser profiles and manual accessibility checks.
- **Target Platform** — Mobile and desktop browsers with the existing PWA.
- **Project Type** — Single web app with Worker API.
- **Performance Goals** — Meet SC-001 and SC-005. Target local check feedback within 150 ms and partner visibility within 3 seconds of server commit for 95% of changes while Compras is visible under normal connectivity. Measure rather than assume.
- **Constraints** — Two authorized accounts, Spanish UI, free-tier operation, offline checks only. Preserve task behavior.
- **Scale/Scope** — One household. See [workload estimates](research.md) for planning assumptions.

## Constitution Check

Pre-research and post-design gates pass. Verification remains part of implementation.

| Principle | Design and verification |
|---|---|
| I. Equal agency | Shared permissions. Repeat each flow with both accounts. |
| II. Consistency | Authoritative revisions with durable local intent. Test replay, stale views and recovery. |
| III. Reminders | FR-015 excludes shopping delivery. Verify no scheduler or notification side effects. Existing delivery depends on permissions, platform and quota. |
| IV. Privacy | Authorize each request, isolate cached data and exclude contents from logs. Test denied access and account switching. |
| V. Accessibility | Spanish Tailwind views using existing controls. Verify mobile, keyboard and screen reader flows. |
| VI. Free tier | Reuse existing services. Measure combined quota use before release and document failures and recovery. |

## Project Structure

### Documentation

- [Research](research.md)
- [Data model](data-model.md)
- [API contract](contracts/api.md) and [UI contract](contracts/ui.md)
- [Quickstart](quickstart.md)

### Source Code

Use the existing project layout. Proposed implementation order

1. Add the next numbered migration under migrations/ and shared types and validators in src/shared/shopping.ts. Verify migration and validation.
2. Add src/worker/shopping.ts and route through src/worker/index.ts. Test guarded writes, independent copies, replay and authorization in tests/integration.
3. Extend src/client/snapshot-store.ts and session invalidation. Add src/client/shopping-api.ts and shopping-sync.ts. Test queue ordering, generation guards and recovery in tests/unit.
4. Integrate src/client/Shopping.tsx through App.tsx and existing navigation. Reuse components/ui. Exercise all four stories in tests/browser and run the quickstart.

Review each logical diff before incremental commits. Record measured outcomes and remaining release checks.
