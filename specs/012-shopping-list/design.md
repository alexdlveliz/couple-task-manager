# Shared shopping lists — Option B

Approved direction for [spec 012](spec.md). Both partners enter **Compras** through the existing app navigation. The overview helps them choose a trip by remaining work. Opening a list gives the checklist the full available width.

## Overview

Use the existing bottom navigation on mobile and sidebar on desktop. Keep **Compras** selected in both views. Use the project's [design guidelines](../../DESIGN.md) for typography, colors, spacing, and controls.

```text
Compras                         + Nueva lista

Supermercado mensual                       ›
2 pendientes · 1 comprado

Mudanza                                    ›
8 pendientes · 3 comprados

Plantillas                                 ›
```

Make each list row a single touch target. Show both counts, including zero, and let long names wrap. Use the existing surface and row dividers. On desktop, center the same single-column flow in the content area. When there are no active lists, show **Nueva lista** and keep **Plantillas** accessible.

## Shopping view

```text
‹ Todas las listas
Supermercado mensual
1 de 3 comprados

+ Añadir producto
☐ Leche
   2 litros · Sin lactosa
☐ Arroz · 1 kilogramo

Comprados
☑ Café · 500 gramos

1 cambio pendiente de sincronizar
Finalizar lista
```

Use Georgia for the list title. **Comprados** is a subordinate heading in bold 16 px Trebuchet MS with the muted text color. Show pending items first. Checking or unchecking moves a row between groups and updates the counts. Keep the checkbox and its label easy to tap. Provide a separate accessible edit action and preserve keyboard focus when rows move.

Use a primary green button for **Añadir producto** and a secondary action for **Finalizar lista**. Place finishing after the items. **Todas las listas** returns to the overview for switching.

## Editing and templates

Use the existing form and dialog patterns. Start with **Nombre** and allow optional **Cantidad**, **Medida**, and **Nota**. Use the choices in FR-004. Selecting **Otro** reveals a required custom measure field. Preserve entered values after a failed save.

Offer a blank list or a template under **Nueva lista**. Give **Plantillas** its own management view. Offer **Guardar como plantilla** from the list actions. Copy all item details, including purchased items. New lists start unchecked. Edit templates independently.

## Feedback and finishing

Use plain Spanish text for pending synchronization, with singular and plural counts. Show it only while changes are pending. Omit the **Sin conexión** badge. Explain stale data and unavailable actions in context. Keep existing checkboxes usable offline. Announce synchronization errors and explain when a removed item or finished list prevents a change from applying.

Finish a fully checked list immediately. For an incomplete list, show **La lista está incompleta** with **Volver a la lista** and **Finalizar lista**. Return to the overview after successful removal. Keep the template available.

## Review

Verify the overview and detail flow on mobile and desktop, including long names, empty lists, keyboard navigation, screen reader announcements, and offline changes. Check that **Comprados** remains visually subordinate to the list title.
