# Offline board

A previously authorized partner can view a cached board without a connection and refresh it after reconnecting.

## Sub-features

- `offline-cache`, `offline-readonly`, `offline-reconnect`.

## How to get to it (user POV)

Sign in online and load the board, then lose connectivity and reopen the app; reconnect to synchronize.

## Driving it with playwright-cli

Preconditions: isolated demo, signed in online, a task created through the UI, and a complete authorized board loaded. Use the browser's network offline control; do not stop another process.

- Capture the online task and synchronization status. Use Playwright via `playwright-cli -s=verify-couple run-code "async page => await page.context().setOffline(true)"`; reload and verify the saved task is visible and `Nueva tarea` and task edit controls are disabled.
- Restore network with `playwright-cli -s=verify-couple run-code "async page => await page.context().setOffline(false)"`; choose `Actualizar` if needed and confirm the board synchronizes. Capture both states and the actions.

## Gotchas

- A first visit without a complete cached board is a different journey; do not count it as cached-board proof.
- Service worker registration and complete synchronization must finish before going offline. Preserve the same browser context throughout.
