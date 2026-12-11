# Research: Task Calendar

## Calendar dates and grouping

- **Decision** — Use the existing Temporal polyfill and the board's current time zone to convert deadline instants to local dates. Use Monday-first weeks, consistent with the board's week grouping.
- **Rationale** — The board already converts deadlines via `Temporal.Instant` and groups from Monday. Calendar months and day keys need the same interpretation across midnight, year boundaries and daylight-saving transitions.
- **Alternatives considered** — UTC string slicing can shift a task to an adjacent day. A separate calendar package introduces its own date and interaction conventions.

## Workspace integration and privacy

- **Decision** — Keep the calendar within Board, share its filter across both views, and derive entries from the authorized snapshot used by the list.
- **Rationale** — Board owns filtering and the clock. App owns authorization lifecycle, snapshots and the save/reconciliation flow. Month changes are local interactions.
- **Alternatives considered** — A separate App area would put the calendar alongside the bucket list. A date-range endpoint would add requests and a parallel cache path.

## Editing and focus

- **Decision** — Call the existing App edit handler from calendar entries. Make focus restoration aware of the originating view and run it after save reconciliation.
- **Rationale** — App renders one TaskForm and currently restores focus using a list task title ID with the board heading as fallback. Calendar entries can disappear after rescheduling, removing a deadline, filtering or partner changes.
- **Alternatives considered** — A separate editor duplicates validation and synchronization. Relying on automatic dialog focus restoration alone fails when the triggering element disappears.

## Responsive interaction

- **Decision** — Use the user-selected **Tareas en el mes** layout. Show titles inside desktop date cells and use a compact month grid with a selected-day task list below it on mobile. Use native controls with explicit accessible labels and state.
- **Rationale** — Selecting a date on mobile keeps task titles readable when multiple deadlines share a day. Native controls provide keyboard activation through standard browser behavior.
- **Alternatives considered** — Full titles in each narrow day cell reduce readability. A separate agenda layout departs from the confirmed month view.
