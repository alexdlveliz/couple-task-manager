# Tasks

Partners create and edit tasks, change responsibility and complete them on the shared board.

## Sub-features

- `task-create`, `task-edit`, `task-complete`, `task-sync`.

## How to get to it (user POV)

Sign in, choose `Tablero`, then `Nueva tarea` or an existing task's `Editar tarea: <title>` or `Completar tarea: <title>` button.

## Driving it with playwright-cli

Preconditions: signed in to the isolated demo; use a unique title.

- Click `Nueva tarea`, fill `Título`, select a `Responsable` from the snapshot, and click exact `Guardar`. Expect the title on the board.
- Click `Editar tarea: <title>`, modify the title or `Estado`, and save. Verify the new value in the board; complete the task and check the `Hechas` region.
- Sign in as partner B in a separate named browser, click `Actualizar`, and verify the shared task and its changed state. Record each action and resulting snapshots.

## Gotchas

- A fresh seed has no tasks; create one first. Private tasks do not synchronize to the other partner. Select the shared visibility for the cross-partner journey.
- A save message alone is not persistence proof; use refresh or the second partner.
