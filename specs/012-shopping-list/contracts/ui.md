# Compras interaction contract

Follow [Option B](../design.md) and project Tailwind guidelines. Apply partner updates automatically in place, preserving drafts, focus and pending changes. If the open list is finished remotely, return to the overview and explain its removal in Spanish. Keep Compras selected across the overview, detail and Plantillas. Give each overview row one accessible target and both counts. Show loading, empty and retry states separately. Keep long names readable.

Use native checkbox semantics with separate edit controls. Move checked rows below the subordinate Comprados heading. Restore focus to the moved item and announce count changes. Show pending synchronization as plain text and stale data in context. Keep offline checks available on cached lists. Explain unavailable actions in Spanish. If storage fails, explain the failure and avoid promising recovery.

Use Nombre, Cantidad, Medida and Nota with FR-004 choices. Expose the required custom field for Otro. Preserve drafts and show current values on conflict. Require deliberate retry. Provide blank and template creation, independent template management and Guardar como plantilla.

Block finishing while this list has local pending changes. Check the queue again before submitting confirmation. Capture the displayed version at selection. For incomplete lists use the accessible modal in the design. Dismiss stale prompts, refresh and require a new selection. Return to the overview on success. Warn before discarding pending work at sign-out and allow cancellation.
