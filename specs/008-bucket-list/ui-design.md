# Lista de deseos · mobile-first design

Give both partners a single-column list they can scan on a phone, with useful previews and a persistent **+ Nueva idea** button. Use the app’s warm paper surfaces, serif headings, fine row dividers, and deep green primary action.

```text
 Tablero    [Lista de deseos]

 Lista de deseos
 [Pendientes]  [Completado]

 [Todas]  Viajes   Comida   Lugares
  Planes  Compras

 Desayunar en Antigua                         ›
 Comida · Q150 por persona
 Buscar un lugar con terraza…

 Pasar un fin de semana en Atitlán            ›
 Viajes
 Ir en temporada seca…

                              [+ Nueva idea]
```

## Browse and manage ideas

- Put **Tablero** and **Lista de deseos** in the shared signed-in navigation. Open the app on **Tablero**. First entry into **Lista de deseos** shows **Pendientes → Todas**, newest created first.
- Let category chips wrap so every filter is reachable without sideways scrolling. **Completado** shows all completed ideas, newest completion first, with the category still visible. Preserve the active category selection when returning to **Pendientes**.
- Give each idea one large tap target. Let its title wrap, then show the category, budget when present, and a one-line description preview when present. In the entry detail, show the title and category together, then the description, a labeled budget note, and a group of links. Show each optional section only when it has content. Put **Editar** and **Cerrar** in the header and **Marcar como completada** or **Reabrir** in the footer. Put **Eliminar** in the editor and confirm permanent deletion in a separate dialog that names the idea.

## Capture and feedback

- Keep the labeled FAB at the lower right, above the phone’s safe area. Reserve scroll space so it never covers the final row. On desktop, align it with the list’s right edge and keep the same reading order.
- Open a full-height dialog on phones and a centered dialog on larger screens. Show every field in one scrollable form without requiring a disclosure. Order fields **Título**, **Categoría**, **Descripción**, **Presupuesto**, and **Enlaces**. Mark optional fields, provide **Añadir enlace**, and keep **Guardar** and **Cancelar** reachable while scrolling or using the keyboard.
- After a successful create, show the new entry at the top of **Pendientes → Todas**. Announce saves and state changes in Spanish. Preserve all input and show actionable feedback when validation or saving fails.
- Use distinct Spanish messages for a first empty list, an empty category, and an empty completed view. Show saved ideas with a visible stale-data notice while offline or after a sync failure. Keep details readable and editing controls unavailable until changes can be saved. Explain when an initial connection is needed.

## Acceptance checks

- At 320 and 390 px, verify wrapped filters, long titles and URLs, the form with the software keyboard open, and the final row above the FAB. Check the layout on desktop as well.
- Verify 44 px touch targets, visible keyboard focus, dialog focus restoration, accessible selected states, and announced errors and save results.
- Have each partner independently switch from the board and save a valid idea in under one minute. Verify that previews and full details match across accounts after sync and that filtering, completion, reopening, deletion confirmation, and read-only offline browsing follow spec 008.
