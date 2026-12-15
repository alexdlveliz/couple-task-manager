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
  const dialog = useRef<HTMLDialogElement>(null);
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
    node.showModal();
    return () => {
      viewport?.removeEventListener("resize", fitViewport);
      viewport?.removeEventListener("scroll", fitViewport);
      node.close();
    };
  }, [form]);
  if (!form) {
    return (
      <section className="bucket-page" aria-labelledby="idea-dialog-title">
        {children}
      </section>
    );
  }
  return (
    <dialog
      ref={dialog}
      className="bucket-dialog bucket-editor"
      aria-labelledby="idea-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) close();
      }}
    >
      {children}
    </dialog>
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
    <form className="bucket-form" noValidate onSubmit={submit}>
      <div className="bucket-fields">
        <div className="bucket-identity">
          <label>
            Título
            <input
              required
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
              }}
            />
          </label>
          <div>
            <label htmlFor="idea-category">Categoría</label>
            <select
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
            </select>
          </div>
        </div>
        <label>
          Descripción (opcional)
          <textarea
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
            }}
          />
        </label>
        <label>
          Presupuesto (opcional)
          <input
            value={budget}
            onChange={(event) => {
              setBudget(event.target.value);
            }}
          />
        </label>
        <fieldset className="bucket-links-editor">
          <legend>Enlaces (opcional)</legend>
          {links.map((link, index) => (
            <fieldset className="bucket-link-fields" key={link.key}>
              <legend>Enlace {index + 1}</legend>
              <label>
                Dirección
                <input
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
              </label>
              <label>
                Etiqueta (opcional)
                <input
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
              </label>
              <button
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
              </button>
            </fieldset>
          ))}
          <button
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
          </button>
        </fieldset>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="bucket-actions bucket-footer">
        {remove && (
          <button
            type="button"
            className="text-button bucket-danger"
            disabled={disabled}
            onClick={remove}
          >
            Eliminar
          </button>
        )}
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={close}
        >
          Cancelar
        </button>
        <button type="submit" disabled={disabled}>
          Guardar
        </button>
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
    <section className="bucket-list" aria-labelledby="bucket-title">
      <div hidden={!!panel}>
        <header className="bucket-heading">
          <h2 id="bucket-title">Lista de deseos</h2>
          <div
            className="bucket-switch"
            role="group"
            aria-label="Estado de las ideas"
          >
            <button
              type="button"
              className="secondary"
              aria-pressed={!completed}
              onClick={() => {
                setCompleted(false);
              }}
            >
              Pendientes
            </button>
            <button
              type="button"
              className="secondary"
              aria-pressed={completed}
              onClick={() => {
                setCompleted(true);
              }}
            >
              Completados
            </button>
          </div>
        </header>
        {!completed && (
          <div className="bucket-filters" role="group" aria-label="Categorías">
            <button
              type="button"
              className="secondary"
              aria-pressed={filter === "all"}
              onClick={() => {
                setFilter("all");
              }}
            >
              Todas
            </button>
            {categories.map((key) => (
              <button
                type="button"
                className="secondary"
                key={key}
                aria-pressed={filter === key}
                onClick={() => {
                  setFilter(key);
                }}
              >
                {BUCKET_CATEGORIES[key]}
              </button>
            ))}
          </div>
        )}
        <div className="bucket-sync">
          <span role="status">{status}</span>
          {state === "stale" && online && (
            <button
              type="button"
              className="text-button"
              onClick={() => void refresh()}
            >
              Actualizar lista
            </button>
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
            <ul className="bucket-rows">
              {visible.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="bucket-row"
                    onClick={(event) => {
                      open(
                        { kind: "detail", entry: item },
                        event.currentTarget,
                      );
                    }}
                  >
                    <span className="bucket-row-meta">
                      {BUCKET_CATEGORIES[item.category]}
                    </span>
                    <strong>{item.title}</strong>
                    {item.description && (
                      <span className="bucket-preview">{item.description}</span>
                    )}
                    {item.budget && (
                      <span className="bucket-card-budget">{item.budget}</span>
                    )}
                    <ChevronRight
                      className="bucket-chevron"
                      aria-hidden="true"
                    />
                  </button>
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
        <button
          ref={newIdea}
          className="bucket-new"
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
        </button>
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
            <button
              type="button"
              className="text-button bucket-back"
              aria-label="‹ Lista de deseos"
              disabled={busy}
              onClick={() => {
                open(null);
              }}
            >
              <ChevronLeft size={18} aria-hidden="true" /> Lista de deseos
            </button>
          )}
          <header className="bucket-dialog-heading">
            <div>
              <h3 id="idea-dialog-title">
                {panel.kind === "create"
                  ? "Nueva idea"
                  : panel.kind === "edit"
                    ? "Editar idea"
                    : panel.kind === "delete"
                      ? "Eliminar idea"
                      : (entry?.title ?? "Detalle de la idea")}
              </h3>
              {panel.kind === "detail" && entry && (
                <p className="bucket-row-meta">
                  {BUCKET_CATEGORIES[entry.category]}
                </p>
              )}
            </div>
            {panel.kind === "detail" && entry && (
              <div className="bucket-header-actions">
                <button
                  type="button"
                  className="text-button"
                  disabled={disabled}
                  onClick={() => {
                    open({ kind: "edit", entry });
                  }}
                >
                  Editar
                </button>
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
            <button
              type="button"
              className="secondary"
              onClick={() => {
                open(null);
              }}
            >
              Cerrar
            </button>
          )}
          {panel.kind === "detail" && entry && (
            <>
              <div className="bucket-detail">
                {entry.description && (
                  <p className="bucket-description">{entry.description}</p>
                )}
                {entry.budget && (
                  <dl className="bucket-budget">
                    <dt>Presupuesto</dt>
                    <dd>{entry.budget}</dd>
                  </dl>
                )}
                {!!entry.links.length && (
                  <section
                    className="bucket-detail-links"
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
              <div className="bucket-actions bucket-footer">
                <button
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
                </button>
              </div>
            </>
          )}
          {panel.kind === "delete" && displayed && (
            <>
              <p>¿Quieres eliminar «{displayed.title}» permanentemente?</p>
              <div className="bucket-actions bucket-footer">
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    open({ kind: "detail", entry: displayed });
                  }}
                >
                  Cancelar
                </button>
                <button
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
                </button>
              </div>
            </>
          )}
        </IdeaDialog>
      )}
    </section>
  );
}
