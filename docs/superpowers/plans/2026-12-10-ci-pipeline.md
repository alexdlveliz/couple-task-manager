# GitHub Actions CI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Run the repository's quality checks and full test suite on pull requests targeting `develop` and pushes to `develop`.

**Architecture:** One Ubuntu job calls the same Make targets contributors use locally. The existing test runner manages five isolated browser stacks and writes per-project diagnostics.

**Tech Stack:** GitHub Actions, Ubuntu, Node.js, pnpm, Java, OpenSSL, Playwright, Firebase Auth emulator, Cloudflare Worker preview, and local D1.

**Spec:** The CI stages approved in this conversation. [README.md](../../../README.md) defines the existing commands and local prerequisites.

## Global Constraints

- Use Node.js `22.12+` within the Node 22 release line and pnpm `12.16.1` from the package manifest.
- Install dependencies with `pnpm install --frozen-lockfile`.
- Use the `demo-shared-task-board` Firebase project and local D1.
- Keep deployment and branch protection outside this workflow.
- Obtain the user's diff review before committing. Push the branch and create a PR only after the user explicitly confirms the implementation is complete and tested.

## Review Focus

- A PR targeting `develop` runs CI regardless of the source branch.
- A push runs CI when the pushed branch is `develop`.
- A clean runner can reach all five Playwright projects using the checked-in demo configuration.
- A lint or test failure keeps the check red. Browser diagnostics, when available, remain downloadable.
- The workflow runs with read-only repository access and requires zero production credentials.

### Task 1 — Add and verify the CI workflow

**Files**

- Create `.github/workflows/ci.yml`.
- Verify with the existing Make targets and a GitHub Actions workflow validator.

**Interfaces**

- Consumes `make lint`, `make test`, `.env.example`, `.dev.vars.example`, and `pnpm-lock.yaml`.
- Produces a `CI` workflow with a stable `Checks` job and a `playwright-results` artifact on failure when results exist.

- [x] **Define triggers and permissions.** Use `pull_request` filtered by the base branch `develop` and `push` filtered by the branch `develop`. Set repository contents permission to read. Use one `ubuntu-24.04` job with a 30-minute timeout and cancel superseded runs for the same PR or push ref.
- [x] **Set up dependencies and run quality checks.** Check out the repository, install pnpm from the package manifest, set up Node 22 with a lockfile-keyed pnpm store cache, install from the frozen lockfile, and run `make lint`. Use the runner's Java and OpenSSL and confirm both are on PATH.
- [x] **Prepare and run the browser suite.** Copy `.env.example` to `.env.local` and `.dev.vars.example` to `.dev.vars.local`. Run `pnpm exec playwright install --with-deps`, then `make test` with the default parallel browser mode.
- [x] **Publish test diagnostics on failure.** Upload `test-results/` as `playwright-results` with seven days of retention. Skip empty results without adding a second failure. Preserve the original test exit status.
- [x] **Validate locally.** Run `actionlint .github/workflows/ci.yml`, `make lint`, and `make test` with the demo configuration and local prerequisites. Expect a clean workflow validation and passing checks. Inspect the branch filters, read-only permissions, failure condition, and artifact path. Report any failures and which checks ran.
- [ ] **Request diff review and commit after approval.** Stage only the reviewed paths and use `ci(github): add checks for develop`.
- [ ] **Verify on GitHub after the user authorizes push and PR creation.** Check the PR run targeting `develop`, including the five browser project results. Confirm the push trigger on an authorized push to `develop`. Check artifact availability on a browser failure if one occurs.
