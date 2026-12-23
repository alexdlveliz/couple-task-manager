# Agent Guide

## Project

This repository contains a private, Spanish-language task board for exactly two partners. The browser app uses React and TypeScript; a Cloudflare Worker serves the app and API; D1 is the authoritative task store; Firebase Authentication provides separate email-and-password accounts. The client keeps a UID-scoped copy of the last authorized board for offline viewing. Saving requires a connection.

Read [README.md](README.md) for current setup and production guidance. The feature specifications in `specs/` describe requirements and planned extensions; check implementation and [specs/001-shared-task-board/validation.md](specs/001-shared-task-board/validation.md) before claiming a requirement is implemented or validated. The notification and scheduled-reminder specs are separate extensions; do not assume they are implemented merely because their specs exist. Consult `.specify/memory/constitution.md` for project principles.

## Architecture and invariants

- `src/client` contains the Spanish UI, authentication, synchronization, and offline behavior; `src/worker` contains API routing, authentication checks, and D1 access; `src/shared` holds types and shared contracts.
- Tailwind CSS is the primary framework for client styling. Use Tailwind utilities and variants for new and changed styles.
- `migrations/` contains versioned D1 schema changes. `tests/unit`, `tests/integration`, and `tests/browser` cover progressively broader behavior. `scripts/` contains local development helpers; see `scripts/README.md` for fixture account details.
- The server must authenticate and authorize each request against the two provisioned partner identities. Both partners have equal rights to every task. Never trust client-side authorization.
- Saved server data is authoritative. Preserve revision and synchronization behavior; a partial mutation response is not a complete offline snapshot. Offline mode is read-only and must communicate stale data and synchronization failures.
- Keep user-facing board, authentication, validation, and error content in Spanish. Preserve mobile, keyboard, and assistive-technology accessibility.
- Do not log credentials, tokens, or task contents. Keep local environment files and secrets out of version control. Production uses real Firebase configuration and D1; the local Worker and auth emulator are for local development only.
- Respect feature boundaries: task deletion, public registration, extra members, offline editing, notifications, and reminders are not part of the base shared-board specification. Check the relevant spec before extending these boundaries.

## Local development and checks

Use Node.js 22.12+ and pnpm 12.16.1. Follow the README's local setup: install from the frozen lockfile, copy the example environment files, start the Firebase Auth emulator for `demo-shared-task-board`, apply local D1 migrations, seed local fixtures, then run the dev server. Do not point local seeding or automated tests at production services.

Available checks are `pnpm run typecheck`, `pnpm run test:unit`, `pnpm run test:integration`, `pnpm run build`, and `pnpm run preview:worker`. Run browser tests with `pnpm run test:browser` against the Worker preview on port 8787 while the auth emulator is running; stop the dev Worker first if it occupies that port. Use the README and feature quickstart for prerequisites and scenario details. Report only checks actually run and their results.

## Change workflow

- Before changing a function, find and inspect its callers and relevant tests.
- Read the applicable spec, API contract, data model, and validation notes before changing behavior. Keep implementation and documentation aligned; flag unclear or contradictory requirements before coding.
- Make focused changes and stage specific paths only; never use `git add .`. Use Conventional Commit messages and incremental commits for completed logical units. Do not commit until the user has reviewed the diff.
- Do not modify this `AGENTS.md` unless the user explicitly asks. Do not push directly to `main` or `master`.
- Create a pull request only after the user explicitly confirms implementation is complete and tested. At that point, push the working branch and create the PR using the GitHub MCP when available, otherwise `gh`; use `.github/pull_request_template.md` if present.

## Test data
- When creating test data to verify an implementation, or part of an implementation, make sure the test data is temporary. All related test data MUST be deleted after verification

## Implementation continuity

- When asked to implement a feature or complete specified phases, continue until the requested scope is implemented and validated.
- A passing test, completed task, phase checkpoint, or progress update is not a reason to stop. Proceed to the next authorized task.
- Do not end the turn with a partial implementation unless a required decision, failed check, permission boundary, or external limitation prevents further progress. Complete all independent work before stopping.
- If blocked, state the exact blocker, what remains, and the action needed to continue. Do not present a partial implementation as complete.
- Continue to follow the existing requirements for diff review before commits and explicit confirmation before creating a PR.

## Useful references

- `specs/001-shared-task-board/spec.md`: base product requirements.
- `specs/001-shared-task-board/plan.md`, `data-model.md`, `contracts/`, and `quickstart.md`: architecture, data, API/UI contracts, and acceptance scenarios.
- `specs/001-shared-task-board/validation.md`: recorded checks and outstanding validation.
- `specs/002-task-change-notifications/spec.md` and `specs/003-scheduled-reminders/spec.md`: separately specified extensions.
- `scripts/README.md`: local test identities and helper details.

## Opencode Delegation

- Codex should only delegate a task to opencode when the user explicitly says so.
- Codex may delegate a task to opencode only when the task has clear aceptance criteria in an approved spec, contract or tasks list.
- Keep each delegation bounded to one task or a small, explicitly named set of files. Include relevant specs, contracts, tests, and project instructions.
- Opencode MUST inspect callers and relevant tests before changing a function.
- It MUST preserve the constitution, security, synchronization, spanish UI, and accessibility requirements.
- Opencode MUST report files changed, checks run and their results, and any unresolved ambiguity.
- Opencode MUST NOT make product or architecture decisions where requirements are unclear. It MUST surface the ambiguity to Codex before coding.
- Opencode MUST NOT commit, push, create pull requests, accss production services, or handle secrets.
- Codex reviews delegated changes against the spec and project instructions, handles integration and validation, and presents the diff for user review. Commits remain subject to user review; pull requests require the user's explicit confirmation under the rules above.
