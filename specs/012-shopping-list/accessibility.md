# Shopping accessibility validation

Status: **incomplete**. The existing browser scenarios cover mobile emulation, Spanish labels and feedback, long list names, focus restoration after a checked row moves, and focus and cancellation in the finish confirmation. These automated checks are useful evidence but do not establish completion of the full keyboard or assistive-technology walkthrough.

A complete keyboard-only walkthrough, heading hierarchy review, screen-reader walkthrough, and physical-device check remain to be performed against [design.md](design.md). Record the platform, scenarios, results, and any gaps before claiming SC-006 is met.

## Local keyboard checks, 2026-12-30

The browser boundary test passed in Chromium and mobile Chrome emulation using Tab, Enter, and Space to navigate Compras, create and open a list, add a product, and check it. It verified the Compras, list, and Comprados heading levels. The same flow passed in WebKit and mobile Safari emulation using Option-Tab, which reaches buttons under the local WebKit keyboard-navigation settings; plain Tab reached form controls only. Existing finish tests cover focus on the return action in the confirmation. This is an automated keyboard scenario, not a complete manual keyboard or screen-reader audit; physical devices remain untested.
