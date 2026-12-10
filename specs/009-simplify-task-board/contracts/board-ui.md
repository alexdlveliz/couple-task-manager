# Contract: Default task board

## Layout and filtering

The board follows the supplied reference's stacked card layout. Display the **Todas / Compartidas / Privadas** dropdown, active summary, then **Vencidas**, **Esta semana**, **Más adelante**, and **Hechas**. Default to **Todas** when opening the board. Each section shows its count and a Spanish empty state when it has zero rows. Rows show the title and existing assignee, with deadline and visibility information available as in the current board.

## Dates, counts and groups

Use the same local time zone as the deadline display. The week starts Monday at local midnight. The next Monday is the exclusive upper bound.

| Pending deadline | Section | Summary contributions besides active |
| --- | --- | --- |
| Before this week | Vencidas | Overdue |
| This week | Esta semana | This week. Also Today if on the current date and Overdue if the deadline has arrived. |
| Next Monday or later | Más adelante | Future |
| None | Más adelante | None |

Completed rows appear in **Hechas** and contribute to its section count only. Across all groups, row counts add up to the number of matching tasks. The summary may have overlapping metrics and section counts may differ from corresponding deadline counts. Recompute at relevant clock changes and when returning focus to the board.

## Row actions

| Action | Interaction and feedback |
| --- | --- |
| Edit | The task title is a native button with a visible focus indicator and a Spanish accessible label identifying the task. Tap, click, Enter or Space opens the existing editor for pending and completed rows. Retain the editor’s save and cancel behavior and allow reopening there. Return focus to the originating title or the board heading if the row is unavailable. |
| Complete | The separate circular button on a pending row marks that task complete with one activation. After confirmation, announce the move to **Hechas** and focus the moved row title or a logical board control. Completed state is communicated through text or accessible semantics in addition to styling. |
| Reveal deletion | Left swipe reveals **Eliminar** while preserving ordinary vertical scrolling. Swipe never confirms deletion or opens the editor. Keyboard and pointer users have a separately reachable row action with the same result. |
| Confirm deletion | The dialog identifies the task and offers **Cancelar** and **Eliminar**. Start focus on the safe cancel action, keep keyboard focus in the dialog, and support Escape. On dismiss or failure return focus to an available row action. After success move focus to the next logical control. |

Visible indicators and accessible text communicate overdue state. Offline views retain their stale-data indicator and task navigation and show why saved changes require a connection. Disable mutation actions while they are unavailable or the confirmed board is being reconciled.
