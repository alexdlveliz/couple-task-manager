import { useRef, useState, type KeyboardEvent } from "react";
import { ChevronLeft } from "lucide-react";
import { ShoppingChecklist } from "./ShoppingChecklist";
import { Dialog, DialogContent, DialogTitle } from "./components/ui/dialog";
import type {
  ShoppingCollection,
  ShoppingDetails,
  ShoppingItem,
} from "../shared/shopping";
import { ApiError } from "./api";
import {
  shoppingItemDetails,
  ShoppingItemForm,
  ShoppingNameForm,
} from "./ShoppingForms";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "./components/ui/alert-dialog";
import { Button } from "./components/ui/button";
import type { createShoppingApi } from "./shopping-api";

type Editor =
  | { kind: "create" }
  | { kind: "add" }
  | { kind: "edit"; item: ShoppingItem }
  | null;
type ConfirmDelete = {
  id: string;
  name: string;
  version: number;
  itemCount: number;
};
type RunAction = (
  work: () => Promise<{ revision: number }>,
  options?: { expected?: "create" | "add"; onSuccess?: () => void },
) => Promise<void>;

export function ShoppingTemplates({
  api,
  templates,
  online,
  run,
  retryAfterConflict,
  clearConflict,
  refresh,
  onBack,
}: {
  api: ReturnType<typeof createShoppingApi>;
  templates: ShoppingCollection[];
  online: boolean;
  run: RunAction;
  retryAfterConflict: boolean;
  clearConflict: () => void;
  refresh: (revision?: number) => Promise<void>;
  onBack: () => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [editor, setEditor] = useState<Editor>(null);
  const [confirmDelete, setConfirmDelete] = useState<ConfirmDelete | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDivElement>(null);
  const template = templates.find((c) => c.id === selected);
  function closeEditor() {
    setEditor(null);
    setError("");
  }
  function trapFocus(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab") return;
    const buttons =
      dialog.current?.querySelectorAll<HTMLButtonElement>("button");
    if (!buttons || buttons.length !== 2) return;
    const first = buttons.item(0);
    const last = buttons.item(1);
    event.preventDefault();
    const next = event.shiftKey
      ? document.activeElement === first
        ? last
        : first
      : document.activeElement === last
        ? first
        : last;
    queueMicrotask(() => {
      next.focus();
    });
  }
  return (
    <div aria-labelledby="shopping-templates-title">
      <div className="my-5 flex flex-wrap items-center gap-2">
        <Button
          className="text-button inline-flex items-center gap-1 !px-0"
          type="button"
          onClick={onBack}
        >
          <ChevronLeft size={18} aria-hidden="true" /> Volver a las listas
        </Button>
        {!selected && (
          <Button
            type="button"
            disabled={!online}
            onClick={() => {
              clearConflict();
              setError("");
              setEditor({ kind: "create" });
            }}
          >
            Nueva plantilla
          </Button>
        )}
      </div>
      <h3 id="shopping-templates-title" className="text-xl font-semibold">
        Plantillas
      </h3>
      {!online && (
        <p role="status" className="mt-3">
          Las plantillas necesitan conexión para crearse, editarse o eliminarse.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3">
          {error}
        </p>
      )}
      <p className="mt-2 text-sm text-slate-600">
        Las plantillas no tienen productos comprados; al copiarlas a una lista,
        todos los productos quedan sin marcar.
      </p>
      {!selected && (
        <>
          {editor?.kind === "create" && (
            <div className="my-4">
              <ShoppingNameForm
                cancel={closeEditor}
                submit={(name) =>
                  run(() => api.createTemplate(name), {
                    expected: "create",
                    onSuccess: closeEditor,
                  })
                }
              />
            </div>
          )}
          {!templates.length && (
            <p className="mt-4">Aún no hay plantillas guardadas.</p>
          )}
          <ul className="mt-4 grid gap-3">
            {templates.map((c) => (
              <li key={c.id}>
                <button
                  className="secondary w-full rounded-lg border p-4 text-left"
                  onClick={() => {
                    setSelected(c.id);
                    setEditor(null);
                    setError("");
                  }}
                >
                  <span className="block break-words font-semibold">
                    {c.name}
                  </span>
                  <span className="mt-1 block text-sm font-normal text-[#506b61]">
                    {c.items.length}{" "}
                    {c.items.length === 1 ? "producto" : "productos"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {selected && !template && (
        <p className="mt-4">
          Esta plantilla ya no está disponible.{" "}
          <Button
            className="secondary"
            type="button"
            onClick={() => {
              setSelected(null);
              setError("");
            }}
          >
            Todas las plantillas
          </Button>
        </p>
      )}
      {template && (
        <>
          <Button
            className="text-button mt-4 inline-flex items-center gap-1 !px-0"
            type="button"
            onClick={() => {
              setSelected(null);
              setEditor(null);
              setError("");
            }}
          >
            <ChevronLeft size={18} aria-hidden="true" /> Todas las plantillas
          </Button>
          <h4 className="mt-3 break-words font-[Georgia] text-xl font-semibold">
            {template.name}
          </h4>
          <div className="my-5">
            <Button
              id="template-add-item"
              type="button"
              disabled={!online}
              onClick={() => {
                clearConflict();
                setError("");
                setEditor({ kind: "add" });
              }}
            >
              Añadir producto
            </Button>
          </div>
          {(editor?.kind === "add" || editor?.kind === "edit") && (
            <Dialog
              open
              onOpenChange={(open) => {
                if (!open) closeEditor();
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
                    .getElementById(
                      editor.kind === "edit"
                        ? `shopping-edit-${editor.item.id}`
                        : "template-add-item",
                    )
                    ?.focus();
                }}
              >
                <DialogTitle className="mb-4 font-[Georgia] text-xl font-semibold">
                  {editor.kind === "edit"
                    ? "Editar producto"
                    : "Añadir producto"}
                </DialogTitle>
                {editor.kind === "edit" &&
                  (retryAfterConflict ||
                    template.items.find((i) => i.id === editor.item.id)
                      ?.detailVersion !== editor.item.detailVersion) && (
                    <p className="mb-4 rounded border p-3" role="status">
                      Valores guardados:{" "}
                      {(() => {
                        const saved = template.items.find(
                          (i) => i.id === editor.item.id,
                        );
                        return saved
                          ? [saved.name, shoppingItemDetails(saved)]
                              .filter(Boolean)
                              .join(" · ")
                          : "El producto ya no existe.";
                      })()}
                    </p>
                  )}
                <ShoppingItemForm
                  item={editor.kind === "edit" ? editor.item : undefined}
                  cancel={closeEditor}
                  submit={(details: ShoppingDetails) =>
                    editor.kind === "add"
                      ? run(() => api.addTemplateItem(template.id, details), {
                          expected: "add",
                          onSuccess: closeEditor,
                        })
                      : run(
                          () =>
                            api.editTemplateItem(
                              template.id,
                              editor.item.id,
                              details,
                              retryAfterConflict
                                ? (template.items.find(
                                    (i) => i.id === editor.item.id,
                                  )?.detailVersion ?? editor.item.detailVersion)
                                : editor.item.detailVersion,
                            ),
                          { onSuccess: closeEditor },
                        )
                  }
                />
              </DialogContent>
            </Dialog>
          )}
          {!template.items.length && (
            <p className="mt-4">Añade productos para comenzar tu plantilla.</p>
          )}
          <div className="mt-4">
            <ShoppingChecklist
              template
              items={template.items}
              online={online}
              pendingIds={new Set()}
              onCheck={() => {}}
              onEdit={(item) => {
                clearConflict();
                setError("");
                setEditor({ kind: "edit", item });
              }}
              onRemove={(item) => {
                void run(() =>
                  api.deleteTemplateItem(
                    template.id,
                    item.id,
                    item.detailVersion,
                  ),
                ).catch((e: unknown) => {
                  setError(
                    e instanceof Error ? e.message : "No se pudo eliminar.",
                  );
                });
              }}
            />
          </div>
          <Button
            type="button"
            className="secondary mt-6"
            disabled={!online}
            onClick={() => {
              clearConflict();
              setError("");
              setConfirmDelete({
                id: template.id,
                name: template.name,
                version: template.version,
                itemCount: template.items.length,
              });
            }}
          >
            Eliminar plantilla
          </Button>
        </>
      )}
      {confirmDelete && (
        <AlertDialog
          open
          onOpenChange={(open) => {
            if (!open) setConfirmDelete(null);
          }}
        >
          <AlertDialogContent
            ref={dialog}
            aria-labelledby="shopping-template-delete-title"
            onKeyDown={trapFocus}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
            }}
          >
            <AlertDialogTitle asChild>
              <h3 id="shopping-template-delete-title">Eliminar plantilla</h3>
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <p>
                ¿Eliminar «{confirmDelete.name}»? Contiene{" "}
                {confirmDelete.itemCount}{" "}
                {confirmDelete.itemCount === 1 ? "producto" : "productos"} que
                se eliminarán. Las listas creadas desde esta plantilla no se
                verán afectadas.
              </p>
            </AlertDialogDescription>
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <AlertDialogCancel asChild>
                <Button type="button" className="secondary">
                  Volver a la plantilla
                </Button>
              </AlertDialogCancel>
              <Button
                type="button"
                disabled={deleting}
                onClick={() => {
                  const target = confirmDelete;
                  setDeleting(true);
                  void run(
                    () =>
                      api.deleteTemplate(
                        target.id,
                        retryAfterConflict
                          ? (templates.find((t) => t.id === target.id)
                              ?.version ?? target.version)
                          : target.version,
                      ),
                    {
                      onSuccess: () => {
                        setConfirmDelete(null);
                        setSelected(null);
                        setEditor(null);
                        setError("");
                      },
                    },
                  )
                    .catch(async (e: unknown) => {
                      if (e instanceof ApiError && e.status === 404) {
                        setConfirmDelete(null);
                        setSelected(null);
                        setError("La plantilla ya no existe.");
                        await refresh();
                      }
                    })
                    .finally(() => {
                      setDeleting(false);
                    });
                }}
              >
                Eliminar plantilla
              </Button>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
