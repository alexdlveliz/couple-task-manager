import { Dialog, DialogContent, DialogTitle } from "./components/ui/dialog";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import { Label } from "./components/ui/label";
import { NativeSelect } from "./components/ui/native-select";
import { Textarea } from "./components/ui/textarea";
import {
  useEffect,
  useRef,
  useState,
  type SubmitEvent,
  type ReactNode,
} from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  BUCKET_CATEGORIES,
  isBucketCategory,
  isBucketUrl,
  type BucketCategory,
  type BucketDetails,
  type BucketEntry,
} from "../shared/bucket-list";
import { ApiError, type createApi } from "./api";
import { useBucketSync } from "./bucket-sync";

const categories = Object.keys(BUCKET_CATEGORIES).filter(isBucketCategory);
type Api = ReturnType<typeof createApi>;
type Panel =
  | { kind: "create"; id: string }
  | { kind: "detail" | "edit" | "delete"; entry: BucketEntry };

function IdeaDialog({
  children,
  close,
  busy,
  form,
}: {
  children: ReactNode;
  close: () => void;
  busy: boolean;
  form: boolean;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    const viewport = form ? window.visualViewport : null;
    const fitViewport = () => {
      if (!viewport) return;
      node.style.setProperty(
        "--idea-viewport-height",
        `${String(viewport.height)}px`,
      );
      node.style.setProperty(
        "--idea-viewport-top",
        `${String(viewport.offsetTop)}px`,
      );
    };
    fitViewport();
    viewport?.addEventListener("resize", fitViewport);
    viewport?.addEventListener("scroll", fitViewport);
    return () => {
      viewport?.removeEventListener("resize", fitViewport);
      viewport?.removeEventListener("scroll", fitViewport);
    };
  }, [form]);
  if (!form) {
    return (
      <section
        className="bucket-page mx-auto max-w-[40rem] [&_.bucket-dialog-heading]:mb-6 [&_.bucket-detail]:gap-6"
        aria-labelledby="idea-dialog-title"
      >
        {children}
      </section>
    );
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent
        ref={dialog}
        aria-describedby={undefined}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
        }}
        onPointerDownOutside={(event) => {
          event.preventDefault();
        }}
        onEscapeKeyDown={(event) => {
          if (busy) event.preventDefault();
        }}
        className="bucket-dialog bucket-editor [&_.text-button]:!px-2 !w-[min(40rem,calc(100%-2rem))] !max-h-[90dvh] !p-[clamp(1rem,4vw,2rem)] [overflow-wrap:anywhere] flex flex-col [@media(max-width:600px)]:!translate-x-0 [@media(max-width:600px)]:!translate-y-0 [@media(max-width:600px)]:!box-border [@media(max-width:600px)]:!inset-[var(--idea-viewport-top,0)_0_auto] [@media(max-width:600px)]:!h-[var(--idea-viewport-height,100dvh)] [@media(max-width:600px)]:!max-h-none [@media(max-width:600px)]:!max-w-[100vw] [@media(max-width:600px)]:!w-[100vw] [@media(max-width:600px)]:!m-0 [@media(max-width:600px)]:!rounded-none [@media(max-width:600px)]:!pb-[max(1rem,env(safe-area-inset-bottom))]"
        aria-labelledby="idea-dialog-title"
      >
        <DialogTitle className="sr-only">Formulario de idea</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}

function IdeaForm({
  entry,
  disabled,
  busy,
  close,
  save,
  remove,
}: {
  entry?: BucketEntry;
  disabled: boolean;
  busy: boolean;
  close: () => void;
  save: (details: BucketDetails) => void;
  remove?: () => void;
}) {
  const [title, setTitle] = useState(entry?.title ?? "");
  const [category, setCategory] = useState<BucketCategory | "">(
    entry?.category ?? "",
  );
  const [description, setDescription] = useState(entry?.description ?? "");
  const [budget, setBudget] = useState(entry?.budget ?? "");
  const [links, setLinks] = useState(() =>
    (entry?.links ?? []).map((link) => ({
      key: crypto.randomUUID(),
      url: link.url,
      label: link.label ?? "",
    })),
  );
  const [error, setError] = useState("");
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    if (!title.trim()) {
      setError("Escribe un título.");
      return;
    }
    if (!category) {
      setError("Selecciona una categoría.");
      return;
    }
    if (links.some(({ url }) => !isBucketUrl(url.trim()))) {
      setError("Escribe una dirección HTTP o HTTPS para cada enlace.");
      return;
    }
    setError("");
    save({
      title,
      category,
      description,
      budget,
      links: links.map(({ url, label }) => ({ url, label })),
    });
  }
  return (
    <form
      className="bucket-form !flex min-h-0 !max-w-none flex-col !gap-3 [&>p]:!m-0"
      noValidate
      onSubmit={submit}
    >
      <div className="bucket-fields grid min-w-0 gap-4 overflow-auto p-1 [&_label]:!m-0 [&_label]:!block [&_input]:!mt-1 [&_input]:block [&_input]:!font-normal [&_select]:!mt-1 [&_select]:block [&_select]:!font-normal [&_textarea]:!mt-1 [&_textarea]:block [&_textarea]:!font-normal">
        <div className="bucket-identity grid min-w-0 gap-4 min-[520px]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Label>
            Título
            <Input
              required
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
              }}
            />
          </Label>
          <div>
            <Label htmlFor="idea-category">Categoría</Label>
            <NativeSelect
              id="idea-category"
              required
              value={category}
              onChange={(event) => {
                const next = event.target.value;
                setCategory(isBucketCategory(next) ? next : "");
              }}
            >
              <option value="">Selecciona una categoría</option>
              {categories.map((key) => (
                <option key={key} value={key}>
                  {BUCKET_CATEGORIES[key]}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
        <Label>
          Descripción (opcional)
          <Textarea
            className="!w-full !min-h-[6.5rem] resize-y !rounded-lg !border !border-solid !border-[#9ab4a5] !bg-white !p-2 !text-[#203a35]"
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
            }}
          />
        </Label>
        <Label>
          Presupuesto (opcional)
          <Input
            value={budget}
            onChange={(event) => {
              setBudget(event.target.value);
            }}
          />
        </Label>
        <fieldset className="bucket-links-editor grid min-w-0 gap-4 m-0 border-0 p-0 [&_button]:!justify-self-start [&_legend]:p-0 [&_legend]:font-bold">
          <legend>Enlaces (opcional)</legend>
          {links.map((link, index) => (
            <fieldset
              className="bucket-link-fields grid min-w-0 gap-2 m-0 rounded-[0.65rem] border border-[#ded6ca] px-3.5 py-2.5 [&>legend]:px-1 [&>legend]:[font-size:0.875rem] [&>legend]:text-[#62554c]"
              key={link.key}
            >
              <legend>Enlace {index + 1}</legend>
              <Label>
                Dirección
                <Input
                  type="url"
                  value={link.url}
                  onChange={(event) => {
                    const url = event.target.value;
                    setLinks((current) =>
                      current.map((item) =>
                        item.key === link.key ? { ...item, url } : item,
                      ),
                    );
                  }}
                />
              </Label>
              <Label>
                Etiqueta (opcional)
                <Input
                  value={link.label}
                  onChange={(event) => {
                    const label = event.target.value;
                    setLinks((current) =>
                      current.map((item) =>
                        item.key === link.key ? { ...item, label } : item,
                      ),
                    );
                  }}
                />
              </Label>
              <Button
                type="button"
                className="text-button"
                aria-label={`Quitar enlace ${String(index + 1)}`}
                onClick={() => {
                  setLinks((current) =>
                    current.filter((item) => item.key !== link.key),
                  );
                }}
              >
                Quitar enlace
              </Button>
            </fieldset>
          ))}
          <Button
            type="button"
            className="text-button"
            onClick={() => {
              setLinks([
                ...links,
                { key: crypto.randomUUID(), url: "", label: "" },
              ]);
            }}
          >
            Añadir enlace
          </Button>
        </fieldset>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="bucket-actions bucket-footer flex flex-wrap items-center justify-end gap-2 border-t border-[#ded6ca] pt-3.5 mt-0 shrink-0">
        {remove && (
          <Button
            type="button"
            className="text-button bucket-danger !me-auto !text-[#853b32]"
            disabled={disabled}
            onClick={remove}
          >
            Eliminar
          </Button>
        )}
        <Button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={close}
        >
          Cancelar
        </Button>
        <Button type="submit" disabled={disabled}>
          Guardar
        </Button>
      </div>
    </form>
  );
}

export function BucketList({
  uid,
  api,
  online,
}: {
  uid: string;
  api: Api;
  online: boolean;
}) {
  const { snapshot, state, storageFailed, refresh } = useBucketSync(uid, api);
  const [completed, setCompleted] = useState(false);
  const [filter, setFilter] = useState<BucketCategory | "all">("all");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [failure, setFailure] = useState("");
  const pending = useRef(false);
  const newIdea = useRef<HTMLButtonElement>(null);
  const panelOpener = useRef<HTMLButtonElement>(null);
  const disabled = !online || state !== "fresh" || busy;
  const entries = snapshot?.entries ?? [];
  const visible = entries
    .filter((entry) =>
      completed
        ? entry.completedAt !== null
        : entry.completedAt === null &&
          (filter === "all" || entry.category === filter),
    )
    .sort((left, right) => {
      const a = left.completedAt ?? left.createdAt;
      const b = right.completedAt ?? right.createdAt;
      return b.localeCompare(a) || right.id.localeCompare(left.id);
    });
  const original = panel && panel.kind !== "create" ? panel.entry : undefined;
  const entry = original && entries.find(({ id }) => id === original.id);
  const displayed = entry ?? original;
  const status =
    !online || state === "stale"
      ? snapshot
        ? "Los datos pueden estar desactualizados."
        : "Conéctate para cargar la lista de deseos."
      : state === "loading"
        ? "Cargando ideas…"
        : "";
  function open(next: Panel | null, opener?: HTMLButtonElement) {
    if (opener) panelOpener.current = opener;
    if (!next) {
      window.requestAnimationFrame(() => {
        const target = panelOpener.current?.isConnected
          ? panelOpener.current
          : newIdea.current;
        target?.focus();
      });
    }
    setFailure("");
    setPanel(next);
  }
  async function mutate(
    action: () => Promise<number>,
    message: string,
    created = false,
  ) {
    if (disabled || pending.current) return;
    pending.current = true;
    setBusy(true);
    setFeedback("");
    setFailure("");
    try {
      const revision = await action();
      await refresh(revision);
      if (created) {
        setCompleted(false);
        setFilter("all");
      }
      open(null);
      setFeedback(message);
    } catch (error) {
      setFailure(
        error instanceof ApiError && error.status > 0
          ? error.message
          : "No se pudo guardar el cambio. Inténtalo de nuevo.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <section
      className="bucket-list relative pt-6 pb-24 [&_button]:min-h-[44px] [&_input]:min-h-[44px] [&_select]:min-h-[44px] [&_a]:min-h-[44px]"
      aria-labelledby="bucket-title"
    >
      <div hidden={!!panel}>
        <header className="bucket-heading flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3">
          <h2
            className="!m-0 !text-[clamp(2rem,4vw,2.4rem)] !tracking-[-0.04em] !text-[#203a35] [overflow-wrap:anywhere]"
            id="bucket-title"
          >
            Lista de deseos
          </h2>
          <div
            className="bucket-switch inline-flex max-w-full gap-1 rounded-[0.85rem] bg-[#e5f1e9] p-1 [&_button]:!flex-1 [&_button]:!border-transparent [&_button]:!bg-transparent [&_button]:!px-[clamp(0.5rem,2vw,1rem)] [&_button]:!text-[#506b61] [&_button:not([aria-pressed=true]):hover:not(:disabled)]:!bg-[#e5f1e9] [&_button[aria-pressed=true]]:!border-[#a9c7b4] [&_button[aria-pressed=true]]:!bg-white [&_button[aria-pressed=true]]:!text-[#285948] [&_button[aria-pressed=true]:hover]:!bg-white"
            role="group"
            aria-label="Estado de las ideas"
          >
            <Button
              type="button"
              className="secondary"
              aria-pressed={!completed}
              onClick={() => {
                setCompleted(false);
              }}
            >
              Pendientes
            </Button>
            <Button
              type="button"
              className="secondary"
              aria-pressed={completed}
              onClick={() => {
                setCompleted(true);
              }}
            >
              Completados
            </Button>
          </div>
        </header>
        {!completed && (
          <div
            className="bucket-filters my-4 flex flex-wrap gap-1.5 [&_button]:!rounded-[2rem] [&_button]:!border-transparent [&_button]:!bg-transparent [&_button]:!px-3 [&_button]:!text-[#506b61] [&_button:not([aria-pressed=true]):hover:not(:disabled)]:!bg-[#e5f1e9] [&_button[aria-pressed=true]]:!border-[#a9c7b4] [&_button[aria-pressed=true]]:!bg-white [&_button[aria-pressed=true]]:!text-[#285948] [&_button[aria-pressed=true]:hover]:!bg-white"
            role="group"
            aria-label="Categorías"
          >
            <Button
              type="button"
              className="secondary"
              aria-pressed={filter === "all"}
              onClick={() => {
                setFilter("all");
              }}
            >
              Todas
            </Button>
            {categories.map((key) => (
              <Button
                type="button"
                className="secondary"
                key={key}
                aria-pressed={filter === key}
                onClick={() => {
                  setFilter(key);
                }}
              >
                {BUCKET_CATEGORIES[key]}
              </Button>
            ))}
          </div>
        )}
        <div className="bucket-sync not-empty:my-3 [&:has(>span:empty):not(:has(button))]:m-0">
          <span role="status">{status}</span>
          {state === "stale" && online && (
            <Button
              type="button"
              className="text-button"
              onClick={() => void refresh()}
            >
              Actualizar lista
            </Button>
          )}
        </div>
        {storageFailed && (
          <p role="alert">
            No se pudo acceder a la copia local. La consulta sin conexión puede
            no estar disponible.
          </p>
        )}
        <div role="status">{feedback}</div>
        {snapshot &&
          (visible.length ? (
            <ul className="bucket-rows mt-4 grid list-none grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-[0.8rem] rounded-[0.85rem] bg-transparent p-0">
              {visible.map((item) => (
                <li key={item.id}>
                  <Button
                    type="button"
                    className="bucket-row !grid !h-full !min-h-[10rem] !w-full !content-start !grid-cols-[minmax(0,1fr)_auto] !gap-x-4 !gap-y-2 !rounded-[0.85rem] !border !border-solid !border-[#dce7df] !bg-white !p-4 !text-left !text-inherit [overflow-wrap:anywhere] hover:!bg-[#edf7ef]"
                    onClick={(event) => {
                      open(
                        { kind: "detail", entry: item },
                        event.currentTarget,
                      );
                    }}
                  >
                    <span className="bucket-row-meta col-start-1 row-start-1 [font-size:0.875rem] font-bold text-[#285948]">
                      {BUCKET_CATEGORIES[item.category]}
                    </span>
                    <strong className="col-start-1 row-start-2 text-[1.15rem] leading-[1.3] font-bold tracking-[-0.035em]">
                      {item.title}
                    </strong>
                    {item.description && (
                      <span className="bucket-preview col-start-1 line-clamp-2 [font-size:0.875rem] font-normal text-[#506b61]">
                        {item.description}
                      </span>
                    )}
                    {item.budget && (
                      <span className="bucket-card-budget col-start-1 [font-size:0.875rem] text-[#414f43]">
                        {item.budget}
                      </span>
                    )}
                    <ChevronRight
                      className="bucket-chevron col-start-2 row-start-2 size-4 self-center text-[#285948]"
                      aria-hidden="true"
                    />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p>
              {completed
                ? "Todavía no hay ideas completadas."
                : filter === "all"
                  ? "Todavía no hay ideas pendientes."
                  : "No hay ideas pendientes en esta categoría."}
            </p>
          ))}
        <Button
          ref={newIdea}
          className="bucket-new !static z-[1] !rounded-[0.65rem] !shadow-none !mt-4 [@media(max-width:759px)]:w-full"
          type="button"
          disabled={disabled}
          onClick={(event) => {
            open(
              { kind: "create", id: crypto.randomUUID() },
              event.currentTarget,
            );
          }}
        >
          + Nueva idea
        </Button>
      </div>
      {panel && (
        <IdeaDialog
          key={panel.kind}
          busy={busy}
          form={panel.kind !== "detail"}
          close={() => {
            open(
              panel.kind !== "create" && panel.kind !== "detail" && original
                ? { kind: "detail", entry: original }
                : null,
            );
          }}
        >
          {panel.kind === "detail" && (
            <Button
              type="button"
              className="text-button bucket-back !-ml-2 !mb-6 !inline-flex !items-center"
              aria-label="‹ Lista de deseos"
              disabled={busy}
              onClick={() => {
                open(null);
              }}
            >
              <ChevronLeft size={18} aria-hidden="true" /> Lista de deseos
            </Button>
          )}
          <header className="bucket-dialog-heading mb-5 flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
            <div className="min-w-0 flex-[1_1_13rem]">
              <h3
                className="!font-[inherit] !text-[clamp(1.65rem,4vw,2.35rem)] !leading-[1.15] !font-bold !tracking-[-0.035em] [overflow-wrap:anywhere]"
                id="idea-dialog-title"
              >
                {panel.kind === "create"
                  ? "Nueva idea"
                  : panel.kind === "edit"
                    ? "Editar idea"
                    : panel.kind === "delete"
                      ? "Eliminar idea"
                      : (entry?.title ?? "Detalle de la idea")}
              </h3>
              {panel.kind === "detail" && entry && (
                <p className="bucket-row-meta col-start-1 !mt-1.5 !mb-0 [font-size:0.875rem] font-normal text-[#506b61]">
                  {BUCKET_CATEGORIES[entry.category]}
                </p>
              )}
            </div>
            {panel.kind === "detail" && entry && (
              <div className="bucket-header-actions flex flex-wrap gap-1">
                <Button
                  type="button"
                  className="text-button"
                  disabled={disabled}
                  onClick={() => {
                    open({ kind: "edit", entry });
                  }}
                >
                  Editar
                </Button>
              </div>
            )}
          </header>
          {!!status && <p role="status">{status}</p>}
          {!entry && original && (
            <p role="status">La idea ya no está en la lista.</p>
          )}
          {failure && <p role="alert">{failure}</p>}
          {busy && <p role="status">Guardando…</p>}
          {(panel.kind === "create" || panel.kind === "edit") && (
            <IdeaForm
              entry={displayed}
              disabled={disabled || (panel.kind === "edit" && !entry)}
              busy={busy}
              close={() => {
                open(entry ? { kind: "detail", entry } : null);
              }}
              remove={
                panel.kind === "edit" && entry
                  ? () => {
                      open({ kind: "delete", entry });
                    }
                  : undefined
              }
              save={(details) => {
                if (panel.kind === "create")
                  void mutate(
                    () => api.createIdea(panel.id, details),
                    "Idea guardada.",
                    true,
                  );
                else if (entry)
                  void mutate(
                    () => api.editIdea(entry.id, details),
                    "Cambios guardados.",
                  );
              }}
            />
          )}
          {panel.kind === "detail" && !entry && (
            <Button
              type="button"
              className="secondary"
              onClick={() => {
                open(null);
              }}
            >
              Cerrar
            </Button>
          )}
          {panel.kind === "detail" && entry && (
            <>
              <div className="bucket-detail grid gap-5">
                {entry.description && (
                  <p className="bucket-description m-0 whitespace-pre-wrap">
                    {entry.description}
                  </p>
                )}
                {entry.budget && (
                  <dl className="bucket-budget m-0 rounded-[0.65rem] bg-[#e5f1e9] px-4 py-3 [&>dt]:[font-size:0.875rem] [&>dt]:font-bold [&>dt]:text-[#414f43] [&>dd]:m-0 [&>dd]:whitespace-pre-wrap">
                    <dt>Presupuesto</dt>
                    <dd>{entry.budget}</dd>
                  </dl>
                )}
                {!!entry.links.length && (
                  <section
                    className="bucket-detail-links [&_h4]:[font-size:0.875rem] [&_h4]:font-bold [&_h4]:text-[#414f43] [&_ul]:m-0 [&_ul]:list-none [&_ul]:p-0 [&_li+li]:border-t [&_li+li]:border-[#ded6ca] [&_a]:inline-flex [&_a]:items-center [&_a]:text-[#285948] [&_a]:underline-offset-[0.2em]"
                    aria-labelledby="idea-links-title"
                  >
                    <h4 id="idea-links-title">Enlaces</h4>
                    <ul>
                      {entry.links.map(({ url, label }, index) => (
                        <li key={index}>
                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {label || url}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
              <div className="bucket-actions bucket-footer mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-[#ded6ca] pt-3.5">
                <Button
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    void mutate(
                      () =>
                        api.completeIdea(entry.id, entry.completedAt === null),
                      entry.completedAt === null
                        ? "Idea completada."
                        : "Idea reabierta.",
                    )
                  }
                >
                  {entry.completedAt === null
                    ? "Marcar como completada"
                    : "Reabrir"}
                </Button>
              </div>
            </>
          )}
          {panel.kind === "delete" && displayed && (
            <>
              <p>¿Quieres eliminar «{displayed.title}» permanentemente?</p>
              <div className="bucket-actions bucket-footer mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-[#ded6ca] pt-3.5">
                <Button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    open({ kind: "detail", entry: displayed });
                  }}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  disabled={disabled || !entry}
                  onClick={() =>
                    void mutate(
                      () => api.deleteIdea(displayed.id),
                      "Idea eliminada.",
                    )
                  }
                >
                  Eliminar permanentemente
                </Button>
              </div>
            </>
          )}
        </IdeaDialog>
      )}
    </section>
  );
}
