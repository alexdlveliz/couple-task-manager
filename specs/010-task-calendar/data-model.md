# Data Model: Task Calendar

| Entity | Fields and relationships |
| --- | --- |
| Task | Existing task ID, title, nullable deadline instant, status (`todo` or `completed`), visibility (`shared` or `private`) and ownership. The current authorized board snapshot supplies the records. |
| Calendar entry | Task reference and local date derived from the deadline and the board time zone. Completion derives from task status. Each eligible task has one entry. |
| Board view state | List or calendar, shared visibility filter, displayed year and month, optional selected day, and temporary editor focus target. Scoped to the current signed-in board. |

Only dated tasks matching the filter contribute entries. Group by the local date and include entries in the displayed month. Use a deterministic order for multiple entries on a day, such as deadline instant followed by task ID. Date navigation constrains the selected day to the displayed month by clearing an out-of-month selection. Entering the calendar initially selects the current month, and Hoy returns there. Saving uses the existing validated task mutation. Recompute entries from the reconciled snapshot and keep the displayed month on save or cancel. Offline rendering uses the last available authorized snapshot. Persisted task records and API payloads already contain the required fields.
