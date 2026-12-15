# Bucket list

Partners maintain shared ideas, categorize, complete, reopen and delete them.

## Sub-features

- `idea-create`, `idea-edit`, `idea-complete`, `idea-delete`, `idea-filter`.

## How to get to it (user POV)

Choose `Lista de deseos`, then `+ Nueva idea` or an existing idea card.

## Driving it with playwright-cli

Preconditions: signed in to the isolated demo.

- Click `Lista de deseos`, `+ Nueva idea`, fill `Título`, select `Categoría` value `planes`, and click exact `Guardar`. Expect the idea card.
- Open the card, choose `Editar`, fill `Descripción (opcional)` and save. Reopen and verify it persisted.
- Choose `Marcar como completada`, filter `Completados` and `Planes`, and find the idea. Open it and choose `Reabrir`.
- Open the idea, `Editar`, `Eliminar`, then `Cancelar` to prove cancellation. Repeat and choose `Eliminar permanentemente`; verify the card is gone. Capture each state and confirm from partner B.

## Gotchas

- The empty demo has no ideas; create a unique one. Deletion is irreversible, so use disposable demo data only.
- Category and completion filters affect visibility; clear or adjust filters before treating absence as deletion.
