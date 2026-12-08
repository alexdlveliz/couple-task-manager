# Validate Lista de deseos

Follow the [README](../../README.md) for Node, pnpm, Java, Playwright, and local environment files. Run `make lint` and `make test`. For a manual walkthrough use `make serve` and the two fixture accounts in [scripts/README.md](../../scripts/README.md). Use separate browser contexts.

1. Sign in as each partner. Verify **Tablero** initially and create one idea each in **Lista de deseos** in under one minute without assistance. Enter a description, free-form budget, and labeled and unlabeled HTTPS links. Reject a blank title, missing category, and unsupported link.
2. Verify both accounts see matching entries. Check **Todas**, each category, and creation ordering. Edit the other partner's idea and links. Complete and reopen ideas and check completion ordering and category retention. Cancel a deletion, then confirm it and verify it disappears for both partners.
3. Load pending and completed entries, disconnect, and verify stale feedback and read-only details. Reconnect after the other partner changes the list. Sign out and switch accounts on the device. Verify the signed-out snapshot cannot be restored. Repeat with a second tab open and with an account that has never loaded the list.
4. Check 320 px, 390 px, and desktop widths. Check long titles and URLs, wrapped filters, the software keyboard, the last row above the create button, keyboard focus, and screen-reader announcements.
5. Verify the task board remains usable after switching back. Check that all bucket mutations leave notification events and reminders untouched. Test the migration on a local database with existing board data before an authorized rollout.

Apply the migration to the selected target before deployment. Repeat the two-account walkthrough on that target after publishing.
