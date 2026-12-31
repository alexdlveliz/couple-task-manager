import { useEffect, useRef, useState } from "react";
import { ChevronLeft } from "lucide-react";
import type { ShoppingDetails, ShoppingItem } from "../shared/shopping";
import { ApiError, type createApi } from "./api";
import { ShoppingChecklist } from "./ShoppingChecklist";
import { ShoppingItemForm, ShoppingNameForm } from "./ShoppingForms";
import { ShoppingTemplates } from "./ShoppingTemplates";
import { Button } from "./components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "./components/ui/dialog";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
} from "./components/ui/alert-dialog";
import { NativeSelect } from "./components/ui/native-select";
import { useShoppingSync } from "./shopping-sync";

type Editor =
  { kind: "create" | "add" } | { kind: "edit"; item: ShoppingItem } | null;
type RunAction = (
  work: () => Promise<{ revision: number }>,
  options?: { expected?: "create" | "add"; onSuccess?: () => void },
) => Promise<void>;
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
  const [view, setView] = useState<"templates" | null>(null);
  const [editor, setEditor] = useState<Editor>(null);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [templateChoice, setTemplateChoice] = useState("");
  const [error, setError] = useState("");
  const [finishSelection, setFinishSelection] = useState<{
    id: string;
    version: number;
  } | null>(null);
  const [retryAfterConflict, setRetryAfterConflict] = useState(false);
  const ambiguousCreate = useRef(false);
  const list = sync.snapshot?.collections.find(
    (c) => c.kind === "list" && c.id === selected,
  );
  const lists =
    sync.snapshot?.collections.filter((c) => c.kind === "list") ?? [];
  const templates =
    sync.snapshot?.collections.filter((c) => c.kind === "template") ?? [];
  const run: RunAction = async (work, options) => {
    if (!online || !navigator.onLine)
      throw new Error("Necesitas conexión para modificar las listas.");
    if (ambiguousCreate.current && options?.expected) {
      await sync.api.read();
      await sync.refresh();
      ambiguousCreate.current = false;
      throw new Error(
        "Revisa la lista actualizada y vuelve a guardar si el elemento no aparece.",
      );
    }
    try {
      const result = await work();
      options?.onSuccess?.();
      setRetryAfterConflict(false);
      setError("");
      await sync.refresh(result.revision);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        await sync.refresh();
        setRetryAfterConflict(true);
        setError(
          "Los datos cambiaron. Revisa los valores antes de volver a guardar.",
        );
      }
      if (
        e instanceof ApiError &&
        (e.status === 0 || e.status >= 500) &&
        options?.expected
      ) {
        ambiguousCreate.current = true;
        await sync.refresh();
        throw new Error(
          "No se confirmó si se guardó. Revisa la lista antes de intentar de nuevo.",
        );
      }
      throw e;
    }
  };
  async function action(
    work: () => Promise<{ revision: number }>,
    expected?: "create" | "add" | "edit",
  ) {
    await run(work, {
      expected:
        expected === "create" || expected === "add" ? expected : undefined,
      onSuccess: () => {
        if (expected)
          setEditor((current) => (current?.kind === expected ? null : current));
      },
    });
  }
  const items = list?.items ?? [];
  const pendingIds = new Set(
    sync.pending.filter((p) => p.listId === list?.id).map((p) => p.itemId),
  );
  const finishCurrent = async (
    choice: { id: string; version: number },
    confirmed: boolean,
  ) => {
    setFinishSelection(null);
    try {
      if (!online || !navigator.onLine)
        throw new Error("Necesitas conexión para finalizar la lista.");
      if (await sync.hasPending(choice.id))
        throw new Error(
          "Hay cambios pendientes de sincronizar. Espera y vuelve a seleccionar Finalizar lista.",
        );
      const result = await sync.api.finishList(
        choice.id,
        choice.version,
        confirmed,
      );
      if (result.kind !== "finished") {
        await sync.refresh();
        setError(
          result.kind === "missing"
            ? "Esta lista ya no está disponible."
            : "La lista cambió. Revisa la versión actualizada y vuelve a seleccionar Finalizar lista.",
        );
        return;
      }
      setSelected(null);
      setEditor(null);
      setError("");
      await sync.refresh(result.revision);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 409 || e.status === 404)) {
        await sync.refresh();
        setError(
          e.status === 404
            ? "Esta lista ya no está disponible."
            : "La lista cambió. Revisa la versión actualizada y vuelve a seleccionar Finalizar lista.",
        );
      } else
        setError(
          e instanceof Error ? e.message : "No se pudo finalizar la lista.",
        );
    }
  };
  const promptValid =
    finishSelection &&
    list?.id === finishSelection.id &&
    list.version === finishSelection.version &&
    !pendingIds.size &&
    online;
  useEffect(() => {
    if (finishSelection && !promptValid) {
      const timer = setTimeout(() => {
        setFinishSelection(null);
        setError(
          "La lista cambió o tiene cambios pendientes. Revísala y vuelve a seleccionar Finalizar lista.",
        );
      }, 0);
      return () => {
        clearTimeout(timer);
      };
    }
  }, [finishSelection, promptValid]);
  return (
    <section
      className="mx-auto max-w-3xl p-5 pb-28"
      aria-labelledby="shopping-title"
    >
      <h2 id="shopping-title" className="text-2xl font-bold">
        Compras
      </h2>
      <AlertDialog
        open={!!promptValid}
        onOpenChange={(open) => {
          if (!open) setFinishSelection(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogTitle>La lista está incompleta</AlertDialogTitle>
          <AlertDialogDescription>
            Hay productos sin marcar. Si finalizas, se eliminará la lista.
          </AlertDialogDescription>
          <div className="mt-4 flex gap-2">
            <AlertDialogCancel asChild>
              <Button className="secondary" type="button">
                Volver a la lista
              </Button>
            </AlertDialogCancel>
            <Button
              type="button"
              onClick={() => {
                if (finishSelection) void finishCurrent(finishSelection, true);
              }}
            >
              Finalizar lista
            </Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
      {finishSelection && !promptValid && (
        <p role="status">
          La lista cambió o tiene cambios pendientes. Vuelve a seleccionar
          Finalizar lista.
        </p>
      )}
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
            <Button
              className="secondary"
              type="button"
              onClick={() => void sync.retryChecks()}
            >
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
            className="secondary"
            type="button"
            onClick={() => {
              setSelected(null);
            }}
          >
            Todas las listas
          </Button>
        </p>
      )}
      {view === "templates" && (
        <ShoppingTemplates
          api={sync.api}
          templates={templates}
          online={online}
          run={run}
          retryAfterConflict={retryAfterConflict}
          clearConflict={() => {
            setRetryAfterConflict(false);
            setError("");
          }}
          refresh={sync.refresh}
          onBack={() => {
            setView(null);
            setError("");
          }}
        />
      )}
      {!view && (!selected || (!list && !!sync.snapshot)) && (
        <>
          <div className="my-5 flex items-center justify-between">
            <h3 className="text-xl font-semibold">Todas las listas</h3>
            <Button
              type="button"
              disabled={!online}
              onClick={() => {
                setRetryAfterConflict(false);
                setError("");
                setTemplateChoice("");
                setEditor({ kind: "create" });
              }}
            >
              Nueva lista
            </Button>
          </div>
          {editor?.kind === "create" && (
            <div className="my-4 grid gap-4">
              {!!templates.length && (
                <label>
                  Plantilla
                  <NativeSelect
                    className="block w-full rounded border p-2"
                    value={templateChoice}
                    onChange={(e) => {
                      setTemplateChoice(e.target.value);
                    }}
                  >
                    <option value="">Lista en blanco</option>
                    {templates.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </NativeSelect>
                </label>
              )}
              <ShoppingNameForm
                cancel={() => {
                  setEditor(null);
                  setTemplateChoice("");
                }}
                submit={(name) => {
                  const source = templates.find((c) => c.id === templateChoice);
                  return run(
                    () =>
                      source
                        ? sync.api.createListFromTemplate(
                            name,
                            source.id,
                            source.version,
                          )
                        : sync.api.createList(name),
                    {
                      expected: "create",
                      onSuccess: () => {
                        setEditor(null);
                        setTemplateChoice("");
                      },
                    },
                  );
                }}
              />
            </div>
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
                    className="secondary w-full rounded-lg border p-4 text-left"
                    onClick={() => {
                      setSelected(c.id);
                      setEditor(null);
                    }}
                  >
                    <span className="block break-words font-semibold">
                      {c.name}
                    </span>
                    <span className="mt-1 block text-sm font-normal text-[#506b61]">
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
          <div className="mt-8 flex flex-wrap items-center gap-x-3 border-t border-[#e2d9cc] pt-3">
            <button
              className="text-button !px-0 text-left"
              onClick={() => {
                setView("templates");
                setEditor(null);
              }}
            >
              Plantillas
            </button>
            <span className="text-sm text-[#506b61]">
              {templates.length}{" "}
              {templates.length === 1 ? "plantilla" : "plantillas"}
            </span>
          </div>
        </>
      )}
      {!view && list && (
        <>
          <div className="mt-4">
            <Button
              className="text-button inline-flex items-center gap-1 !px-0"
              type="button"
              onClick={() => {
                setSelected(null);
                setEditor(null);
                setSavingTemplate(false);
              }}
            >
              <ChevronLeft size={18} aria-hidden="true" />
              Todas las listas
            </Button>
          </div>
          <h3 className="mt-3 break-words font-[Georgia] text-xl font-semibold">
            {list.name}
          </h3>
          <div className="mt-1 flex flex-wrap gap-x-4">
            <Button
              className="text-button !px-0"
              type="button"
              disabled={!online}
              onClick={() => {
                setRetryAfterConflict(false);
                setError("");
                setSavingTemplate(true);
              }}
            >
              Guardar como plantilla
            </Button>
          </div>
          <div className="mt-5 mb-5">
            <Button
              id="shopping-add-item"
              type="button"
              disabled={!online}
              onClick={() => {
                setEditor({ kind: "add" });
              }}
            >
              Añadir producto
            </Button>
          </div>
          {savingTemplate && (
            <div className="my-4">
              <ShoppingNameForm
                cancel={() => {
                  setSavingTemplate(false);
                }}
                submit={(name) =>
                  run(
                    () =>
                      sync.api.createTemplateFromList(
                        name,
                        list.id,
                        list.version,
                      ),
                    {
                      expected: "create",
                      onSuccess: () => {
                        setSavingTemplate(false);
                      },
                    },
                  )
                }
              />
            </div>
          )}
          {editor?.kind === "add" && (
            <Dialog
              open
              onOpenChange={(open) => {
                if (!open) setEditor(null);
              }}
            >
              <DialogContent
                aria-describedby={undefined}
                onPointerDownOutside={(event) => {
                  event.preventDefault();
                }}
                onCloseAutoFocus={(event) => {
                  event.preventDefault();
                  document.getElementById("shopping-add-item")?.focus();
                }}
              >
                <DialogTitle className="mb-4 font-[Georgia] text-xl font-semibold">
                  Añadir producto
                </DialogTitle>
                <ShoppingItemForm
                  cancel={() => {
                    setEditor(null);
                  }}
                  submit={(details: ShoppingDetails) =>
                    action(() => sync.api.addItem(list.id, details), "add")
                  }
                />
              </DialogContent>
            </Dialog>
          )}{" "}
          {editor?.kind === "edit" && (
            <Dialog
              open
              onOpenChange={(open) => {
                if (!open) setEditor(null);
              }}
            >
              <DialogContent
                aria-describedby={undefined}
                onPointerDownOutside={(event) => {
                  event.preventDefault();
                }}
                onCloseAutoFocus={(event) => {
                  event.preventDefault();
                  document
                    .getElementById(`shopping-edit-${editor.item.id}`)
                    ?.focus();
                }}
              >
                <DialogTitle className="mb-4 font-[Georgia] text-xl font-semibold">
                  Editar producto
                </DialogTitle>
                {(retryAfterConflict ||
                  list.items.find((i) => i.id === editor.item.id)
                    ?.detailVersion !== editor.item.detailVersion) && (
                  <p className="mb-4 rounded border p-3" role="status">
                    Valores guardados:{" "}
                    {(() => {
                      const saved = list.items.find(
                        (i) => i.id === editor.item.id,
                      );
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
                )}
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
              </DialogContent>
            </Dialog>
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
          <Button
            className="secondary mt-6"
            type="button"
            disabled={!online}
            onClick={() => {
              const choice = { id: list.id, version: list.version };
              setError("");
              void (async () => {
                try {
                  if (await sync.hasPending(list.id)) {
                    setError(
                      "Hay cambios pendientes de sincronizar. Espera y vuelve a seleccionar Finalizar lista.",
                    );
                    return;
                  }
                  if (list.items.some((item) => !item.checked))
                    setFinishSelection(choice);
                  else await finishCurrent(choice, false);
                } catch {
                  setError("No se pudo comprobar los cambios pendientes.");
                }
              })();
            }}
          >
            Finalizar lista
          </Button>
        </>
      )}
    </section>
  );
}
