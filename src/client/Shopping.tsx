import { useRef, useState } from "react";
import type { ShoppingDetails, ShoppingItem } from "../shared/shopping";
import { ApiError, type createApi } from "./api";
import { ShoppingChecklist } from "./ShoppingChecklist";
import { ShoppingItemForm, ShoppingNameForm } from "./ShoppingForms";
import { Button } from "./components/ui/button";
import { useShoppingSync } from "./shopping-sync";

type Editor =
  | { kind: "create" | "add" }
  | { kind: "rename"; nameVersion: number }
  | { kind: "edit"; item: ShoppingItem }
  | null;
export function Shopping({
  uid,
  api,
  online,
  active,
}: {
  uid: string;
  api: ReturnType<typeof createApi>;
  online: boolean;
  active: boolean;
}) {
  const sync = useShoppingSync(uid, api, active, online);
  const [selected, setSelected] = useState<string | null>(null);
  const [editor, setEditor] = useState<Editor>(null);
  const [error, setError] = useState("");
  const [retryAfterConflict, setRetryAfterConflict] = useState(false);
  const ambiguousCreate = useRef(false);
  const list = sync.snapshot?.collections.find(
    (c) => c.kind === "list" && c.id === selected,
  );
  const lists =
    sync.snapshot?.collections.filter((c) => c.kind === "list") ?? [];
  async function action(
    work: () => Promise<{ revision: number }>,
    expected?: "create" | "rename" | "add" | "edit",
  ) {
    if (!online || !navigator.onLine)
      throw new Error("Necesitas conexión para modificar las listas.");
    if (
      ambiguousCreate.current &&
      (expected === "create" || expected === "add")
    ) {
      await sync.api.read();
      await sync.refresh();
      ambiguousCreate.current = false;
      throw new Error(
        "Revisa la lista actualizada y vuelve a guardar si el elemento no aparece.",
      );
    }
    try {
      const result = await work();
      if (expected)
        setEditor((current) => (current?.kind === expected ? null : current));
      setRetryAfterConflict(false);
      setError("");
      await sync.refresh(result.revision);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        await sync.refresh();
        setRetryAfterConflict(true);
        setError(
          "Los datos guardados cambiaron. Revisa los valores antes de volver a guardar.",
        );
      }
      if (
        e instanceof ApiError &&
        (e.status === 0 || e.status >= 500) &&
        (expected === "create" || expected === "add")
      ) {
        ambiguousCreate.current = true;
        await sync.refresh();
        throw new Error(
          "No se confirmó si se guardó. Revisa la lista antes de intentar de nuevo.",
        );
      }
      throw e;
    }
  }
  const items = list?.items ?? [];
  const pendingIds = new Set(
    sync.pending.filter((p) => p.listId === list?.id).map((p) => p.itemId),
  );
  return (
    <section
      className="mx-auto max-w-3xl p-5 pb-28"
      aria-labelledby="shopping-title"
    >
      <h2 id="shopping-title" className="text-2xl font-bold">
        Compras
      </h2>
      {sync.state === "loading" && online && <p>Cargando compras…</p>}
      {(sync.state === "stale" || !online) && (
        <p role="status">Los datos pueden estar desactualizados.</p>
      )}
      {sync.storageFailed && (
        <p role="alert">
          No se pudo guardar una copia local de las compras. Los cambios pueden
          no estar disponibles más tarde.
        </p>
      )}
      {!online && (
        <p>
          Puedes marcar o desmarcar productos ya cargados. Las demás acciones
          necesitan conexión.
        </p>
      )}
      {sync.pendingMessage && (
        <p role="status">
          {sync.pendingMessage}{" "}
          {online && (
            <Button type="button" onClick={() => void sync.retryChecks()}>
              Reintentar
            </Button>
          )}
        </p>
      )}
      {(error || sync.checkError) && (
        <p role="alert">{error || sync.checkError}</p>
      )}
      {selected && !list && sync.snapshot && (
        <p>
          Esta lista ya no está disponible.{" "}
          <Button
            type="button"
            onClick={() => {
              setSelected(null);
            }}
          >
            Todas las listas
          </Button>
        </p>
      )}
      {!selected && (
        <>
          <div className="my-5 flex items-center justify-between">
            <h3 className="text-xl font-semibold">Todas las listas</h3>
            <Button
              type="button"
              disabled={!online}
              onClick={() => {
                setEditor({ kind: "create" });
              }}
            >
              Nueva lista
            </Button>
          </div>
          {editor?.kind === "create" && (
            <ShoppingNameForm
              cancel={() => {
                setEditor(null);
              }}
              submit={(name) =>
                action(() => sync.api.createList(name), "create")
              }
            />
          )}{" "}
          {!lists.length && sync.snapshot && (
            <p>Aún no hay listas. Crea una para empezar.</p>
          )}
          {!lists.length && !sync.snapshot && !online && (
            <p>No hay listas guardadas en este dispositivo.</p>
          )}
          <ul className="mt-4 grid gap-3">
            {lists.map((c) => {
              const bought = c.items.filter((i) => i.checked).length;
              return (
                <li key={c.id}>
                  <button
                    className="w-full rounded border p-4 text-left"
                    onClick={() => {
                      setSelected(c.id);
                      setEditor(null);
                    }}
                  >
                    <span className="block break-words font-semibold">
                      {c.name}
                    </span>
                    <span>
                      {c.items.length - bought}{" "}
                      {c.items.length - bought === 1
                        ? "pendiente"
                        : "pendientes"}{" "}
                      · {bought} {bought === 1 ? "comprado" : "comprados"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {list && (
        <>
          <div className="my-5 flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() => {
                setSelected(null);
                setEditor(null);
              }}
            >
              Todas las listas
            </Button>
            <Button
              type="button"
              disabled={!online}
              onClick={() => {
                setRetryAfterConflict(false);
                setEditor({ kind: "rename", nameVersion: list.nameVersion });
              }}
            >
              Renombrar
            </Button>
            <Button
              type="button"
              disabled={!online}
              onClick={() => {
                setEditor({ kind: "add" });
              }}
            >
              Añadir producto
            </Button>
          </div>
          <h3 className="break-words font-[Georgia] text-xl font-semibold">
            {list.name}
          </h3>
          {editor?.kind === "rename" && (
            <div className="my-4 grid gap-4 sm:grid-cols-2">
              <p className="rounded border p-3">Nombre guardado: {list.name}</p>
              <ShoppingNameForm
                initial={list.name}
                cancel={() => {
                  setEditor(null);
                }}
                submit={(name) =>
                  action(
                    () =>
                      sync.api.renameList(
                        list.id,
                        name,
                        retryAfterConflict
                          ? list.nameVersion
                          : editor.nameVersion,
                      ),
                    "rename",
                  )
                }
              />
            </div>
          )}{" "}
          {editor?.kind === "add" && (
            <ShoppingItemForm
              cancel={() => {
                setEditor(null);
              }}
              submit={(details: ShoppingDetails) =>
                action(() => sync.api.addItem(list.id, details), "add")
              }
            />
          )}{" "}
          {editor?.kind === "edit" && (
            <div className="my-4 grid gap-4 sm:grid-cols-2">
              <p className="rounded border p-3">
                Valores guardados:{" "}
                {(() => {
                  const saved = list.items.find((i) => i.id === editor.item.id);
                  return saved
                    ? [
                        saved.name,
                        saved.quantity,
                        saved.measure === "Otro"
                          ? saved.customMeasure
                          : saved.measure,
                        saved.note,
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : "El producto ya no existe.";
                })()}
              </p>
              <ShoppingItemForm
                item={editor.item}
                cancel={() => {
                  setEditor(null);
                }}
                submit={(details) =>
                  action(
                    () =>
                      sync.api.editItem(
                        list.id,
                        editor.item.id,
                        details,
                        retryAfterConflict
                          ? (list.items.find((i) => i.id === editor.item.id)
                              ?.detailVersion ?? editor.item.detailVersion)
                          : editor.item.detailVersion,
                      ),
                    "edit",
                  )
                }
              />
            </div>
          )}{" "}
          {!items.length && <p>Añade productos para comenzar tu lista.</p>}
          <ShoppingChecklist
            items={items}
            online={online}
            pendingIds={pendingIds}
            onCheck={(item, checked) => {
              void sync.check(list.id, item.id, checked);
            }}
            onEdit={(item) => {
              setRetryAfterConflict(false);
              setEditor({ kind: "edit", item });
            }}
            onRemove={(item) => {
              void action(() =>
                sync.api.deleteItem(list.id, item.id, item.detailVersion),
              ).catch((e: unknown) => {
                setError(
                  e instanceof Error ? e.message : "No se pudo eliminar.",
                );
              });
            }}
          />
        </>
      )}
    </section>
  );
}
