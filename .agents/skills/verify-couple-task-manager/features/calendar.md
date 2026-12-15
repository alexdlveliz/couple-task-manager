# Calendar

The calendar displays dated tasks and lets partners navigate months and edit tasks.

## Sub-features

- `calendar-view`, `calendar-navigate`, `calendar-edit`.

## How to get to it (user POV)

In `Tablero`, choose `Calendario`; select a day or a task, and use `Mes anterior`, `Mes siguiente`, or `Hoy`.

## Driving it with playwright-cli

Preconditions: sign in and create a shared task with `Fecha límite` in the visible month using the task recipe.

- Click `Calendario`; find the task on its day (on mobile select the day to see its list). Capture the view.
- Click `Mes anterior`, `Mes siguiente`, and `Hoy`; confirm the displayed month changes and returns.
- Open `Editar tarea: <title>`, change `Fecha límite`, and click exact `Guardar`. Confirm the task moves to the new day and persists after refresh.

## Gotchas

- Fresh fixtures have no dated tasks. Create one through the UI; if this fails, report the missing prerequisite.
- Mobile day lists and desktop inline entries have different entry points; cover each relevant layout separately.
