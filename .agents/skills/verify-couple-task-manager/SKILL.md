---
name: verify-couple-task-manager
description: Verify the Couple Task Manager Spanish web UI using an isolated local demo and playwright-cli; use when proving user-facing behavior or reviewing UI changes.
---

# Verify Couple Task Manager

Read `features/README.md` and the relevant feature recipe before driving. The primary surface is the browser; the Worker API and D1 are supporting surfaces. Never use production accounts or data.

## Launch

From the project root, with Node 22.12+ (or supported newer version), pnpm 12.16.1, Java, make, ps, OpenSSL, installed dependencies and Playwright browser dependencies, create a fresh disposable copy. Ports 9099, 4000, 8787 and 5173 must be free; do not drive or stop an existing instance. This fixed-port workflow cannot run two copies concurrently. The copy intentionally excludes local credentials and D1 data. Use a unique scratch directory; evidence is outside it.

```sh
VERIFY_SOURCE="$PWD"
VERIFY_RUN="$(mktemp -d /private/tmp/couple-verify.XXXXXX)"
VERIFY_EVIDENCE="$(mktemp -d /private/tmp/couple-proof.XXXXXX)"
rsync -a --exclude='.git' --exclude='.agents' --exclude='.wrangler' --exclude='node_modules' --exclude='.env*' --exclude='.dev.vars*' --exclude='dist' --exclude='test-results' "$VERIFY_SOURCE/" "$VERIFY_RUN/"
ln -s "$VERIFY_SOURCE/node_modules" "$VERIFY_RUN/node_modules"
cp "$VERIFY_RUN/.env.example" "$VERIFY_RUN/.env.local"
cp "$VERIFY_RUN/.dev.vars.example" "$VERIFY_RUN/.dev.vars.local"
cd "$VERIFY_RUN"
make serve
```

Keep `make serve` in its own terminal. It starts the demo Firebase Auth emulator, applies all local D1 migrations, seeds fixture accounts and launches the Worker and Vite. Wait for `Application ready at http://127.0.0.1:5173`. Do not use a process merely answering on the port as readiness. The launcher checks ports and process prerequisites; process inspection may require sandbox permission. Record the scratch and evidence paths for other terminals. Copying the current checkout includes uncommitted changes, so record `git status --short` and `git rev-parse HEAD` from the source as evidence. Never include secrets.

## Doctor

Confirm the launcher's terminal still shows readiness and is alive, then open the URL in a new named, nonpersistent browser and sign in as described in [Authentication](features/authentication.md). The heading `Nuestro día`, enabled `Nueva tarea`, and `Actualizado` status prove this demo account can load its authorized board. If absent, stop and diagnose; do not attach to some other server. The fresh copy identifies the build under test; check its source revision and changes before launch. Re-run this check when anything looks wrong.

## Drive

Use `playwright-cli -s=verify-couple open http://127.0.0.1:5173`, then the feature recipes. Names in commands are accessible labels or button names; `snapshot` supplies current refs when needed. Use local fixture credentials only (see `scripts/README.md`). `playwright-cli` may need permission to write its browser cache. Use distinct session names for distinct partners. Never reuse an existing browser session without confirming ownership.

## Evidence

Save screenshots, snapshots, action transcript and checks under the separate `$VERIFY_EVIDENCE` directory. Capture the action and resulting state, not just the final screen. Exercise real user paths, not internal setters or test-only endpoints; for mutations reload or use the second partner to verify persistence and any externally observable side effects. Mocks are allowed only at already-isolated production boundaries and must be disclosed. If using dry-run/test mode, observe what it actually skips (files, network and refs as applicable), rather than assuming from its name. Record feature ID, entry point, source revision, results, failures and skips; don't capture secrets or real task contents.

## Cleanup

Close only sessions created by this run: `playwright-cli -s=verify-couple close` (and any separately named partner session). Send Ctrl-C to the terminal running this run's `make serve`; its supervisor stops its own services. Confirm the four ports are no longer owned by this run. Remove the disposable `$VERIFY_RUN` only after confirming its path, keeping `$VERIFY_EVIDENCE` intact. Never kill by process name or delete another run's data. Confirm the evidence files still exist after cleanup.

## Helpers

No custom helper scripts. Recipes use the installed `playwright-cli` and the repository's `make serve`.
