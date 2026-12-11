# Calendar UI Contract

| Interaction | Expected outcome |
| --- | --- |
| Open Tablero | Lista is selected by default. The Lista / Calendario controls expose the active view. Lista de deseos is a separate workspace area. |
| Switch to Calendario | Show the current month on first entry and apply the same Todas / Compartidas / Privadas selection as Lista. |
| Navigate | Previous and next move one month each. Hoy returns to the current month in the board time zone. Controls and month changes are available to assistive technology. |
| Review a date | Follow **Tareas en el mes**. Desktop cells show task titles as selectable entries with a clear affordance to reveal all tasks on a crowded date. Mobile cells show task counts, and the selected day’s list appears below the month grid. Include overdue and completed tasks. Communicate completion visually and in the accessible entry name or description. On mobile, tapping a day reveals its individual task entries. Use Spanish empty-state copy for an empty month or selected day. |
| Activate an entry online | Open the existing task dialog with the selected task. Use existing validation, save, cancellation and conflict handling. |
| Close the dialog | Keep the calendar month. Restore focus to the entry when still visible, otherwise to a logical calendar control such as the selected day or month heading. A save failure keeps the existing recovery flow. |
| Use the calendar offline | Show the authorized cached tasks and existing stale-data notice. Keep calendar navigation and day inspection available with editing disabled. |
| Change account | Apply the new account's authorized snapshot and reset board view state. |

Calendar interactions use the existing board read and task mutation contracts.
