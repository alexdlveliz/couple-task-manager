# UI Brief: Simplified Task Board

**Mode** Operate  
**Target** Default Tareas view within the existing workspace  
**Status** Approved by the user on 2026-12-10

- **Job and first screen.** On a phone, either partner should be able to scan the current workload and locate the next task without switching views. Follow the reference’s stacked composition using the app’s warm cream surfaces, forest-green actions, restrained borders, and existing typography. The visibility dropdown leads into the active summary. Leave space for the first group heading and its first row on a typical phone when the board is populated and there are no sync alerts.
- **Hierarchy.** Give the active total the strongest type in the summary, with four clearly labeled figures below it in a two-by-two layout on narrow screens. Stack full-width cards in the order **Vencidas**, **Esta semana**, **Más adelante**, and **Hechas**, each with a heading and row count. On wider screens, lay out the summary metrics in one row when they fit and keep all task cards in a single readable column alongside the existing workspace sidebar. Keep **Nueva tarea** reachable above the mobile navigation, with enough bottom spacing to scroll the final row clear of both.
- **Rows and interaction.** Place the 20-by-20-pixel circular status button on the leading edge of each row; completed rows use it to return to pending. Give the title the remaining flexible width and put the existing assignee and deadline under it. The title opens the existing editor by tap, click, Enter or Space. Preserve visible focus and return it to the title after editing when available. A missed deadline has a text cue and completed rows show an explicit completed state while keeping the title readable and editable. Long titles and names wrap. Use a visible, labeled row-actions button for the keyboard and pointer path. Left swipe reveals the same **Eliminar** action without interfering with vertical scroll. The confirmation dialog names the task, starts on **Cancelar**, and returns focus to the row action on cancel or failure and to the next available row or group heading on success.
- **States and boundaries.** Keep the summary and group structure when a filter yields zero tasks. Use short group-specific empty messages and give a genuine first-use empty board a route to **Nueva tarea**. Preserve the existing loading, offline and sync feedback in Spanish and announce saved completion when the row moves to **Hechas**. Keep the current workspace navigation, task editor, assignee rules and privacy boundary. Use names as assignee identifiers and let the existing status and group rules drive the summary.

```text
Tareas                                     Todas ▾

7 tareas activas
2 Hoy                     4 Esta semana
1 Más adelante            3 Vencidas

Vencidas · 1 tarea
○  Cotizar la mudanza                    ⋯
   Ana · Vencida

Esta semana · 4 tareas
Más adelante · 2 tareas
Hechas · 1 tarea

                              + Nueva tarea
Tareas                        Lista de deseos
```

The example uses the fixture counts in the [feature spec](spec.md). The **Vencidas** summary figure includes any pending task whose deadline has passed. Its list card counts only pending tasks due before the current week. The [board interaction contract](contracts/board-ui.md) defines the date boundaries and accessible behavior.
