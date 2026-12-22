import { useEffect, useRef, useState, type ReactNode } from "react";
import { Temporal } from "@js-temporal/polyfill";
import type { EventOccurrence, EventSnapshot } from "../shared/events";
import { EventForm, type EventCreateInput } from "./EventForm";
import { eventsForDay } from "./events-calendar-view";

function EventDialog({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const current = dialog.current;
    current?.showModal();
    current
      ?.querySelector<HTMLElement>("input:not([type=radio]), button")
      ?.focus();
    return () => {
      if (current?.open) current.close();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      {children}
    </dialog>
  );
}

export function EventsCalendar({
  snapshot,
  state,
  online,
  onCreate,
  onMutate,
  onRetry,
  onNotifications,
}: {
  snapshot: EventSnapshot | null;
  state: "loading" | "fresh" | "stale";
  online: boolean;
  onCreate: (value: EventCreateInput) => Promise<void>;
  onMutate: (
    id: string,
    version: number,
    fields?: EventCreateInput,
    originalStart?: string,
  ) => Promise<void>;
  onRetry: () => void;
  onNotifications: () => void;
}) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = Temporal.Now.plainDateISO(zone);
  const [month, setMonth] = useState(() => today.toPlainYearMonth());
  const [selected, setSelected] = useState(() => today);
  const [form, setForm] = useState(false);
  const [detail, setDetail] = useState<EventOccurrence | null>(null);
  const [action, setAction] = useState<"edit" | "delete" | null>(null);
  const [scope, setScope] = useState<"occurrence" | "series" | "">("");
  const [editing, setEditing] = useState(false);
  const [mutationError, setMutationError] = useState("");
  const [busy, setBusy] = useState(false);
  const trigger = useRef<HTMLElement | null>(null);
  const restoreFocus = useRef(false);
  useEffect(() => {
    if (form || detail || !restoreFocus.current) return;
    restoreFocus.current = false;
    if (trigger.current?.isConnected) trigger.current.focus();
    else
      document
        .querySelector<HTMLElement>(".events-date[aria-pressed='true']")
        ?.focus();
  }, [form, detail]);
  const close = () => {
    restoreFocus.current = true;
    setForm(false);
    setDetail(null);
    setAction(null);
    setScope("");
    setEditing(false);
    setMutationError("");
  };
  const first = month.toPlainDate({ day: 1 });
  const offset = first.dayOfWeek - 1;
  const count = Math.ceil((offset + month.daysInMonth) / 7) * 7;
  const events: EventSnapshot = snapshot ?? {
    revision: 0,
    series: [],
    exceptions: [],
    sharedOccurrences: [],
  };
  const monthHasEvents = Array.from({ length: month.daysInMonth }, (_, i) =>
    first.add({ days: i }),
  ).some((day) => eventsForDay(events, day, zone).length > 0);
  const label = (date: Temporal.PlainDate) =>
    new Intl.DateTimeFormat("es", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(date.year, date.month - 1, date.day)));
  const time = (event: EventOccurrence) =>
    new Intl.DateTimeFormat("es", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: zone,
    }).format(new Date(event.startInstant));
  const endTime = (event: EventOccurrence) =>
    new Intl.DateTimeFormat("es", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: zone,
    }).format(
      new Date(
        Temporal.Instant.from(event.startInstant).epochMilliseconds +
          event.durationMs,
      ),
    );
  const dateTime = (instant: number) =>
    new Intl.DateTimeFormat("es", {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: zone,
    }).format(new Date(instant));
  const continuation = (event: EventOccurrence, day: Temporal.PlainDate) =>
    Temporal.PlainDate.compare(
      Temporal.Instant.from(event.startInstant)
        .toZonedDateTimeISO(zone)
        .toPlainDate(),
      day,
    ) < 0;
  return (
    <section className="events-calendar" aria-labelledby="events-heading">
      <header>
        <h1 id="events-heading">Eventos</h1>
        <p>Tus planes, en un solo lugar</p>
        <button
          disabled={!online || state !== "fresh"}
          onClick={(e) => {
            trigger.current = e.currentTarget;
            setForm(true);
          }}
        >
          Nuevo evento
        </button>
      </header>
      {!online && (
        <p role="status">
          Sin conexión. Los datos pueden estar desactualizados y no se pueden
          guardar cambios.
        </p>
      )}
      {state === "stale" && online && (
        <p role="status">
          Los datos pueden estar desactualizados.{" "}
          <button onClick={onRetry}>Reintentar</button>
        </p>
      )}
      <p>
        Los recordatorios se envían 24 horas antes y al inicio de cada evento.
        La entrega depende de las notificaciones de este dispositivo y no está
        garantizada.{" "}
        <button className="text-button" onClick={onNotifications}>
          Estado de notificaciones
        </button>
      </p>
      {!snapshot ? (
        state === "loading" ? (
          <p role="status">Cargando eventos…</p>
        ) : (
          <p role="alert">
            No se pudieron cargar los eventos.{" "}
            <button onClick={onRetry}>Reintentar</button>
          </p>
        )
      ) : (
        <>
          <nav aria-label="Navegación del calendario">
            <button
              className="secondary"
              aria-label="Mes anterior"
              onClick={() => {
                const next = month.subtract({ months: 1 });
                setMonth(next);
                setSelected(next.toPlainDate({ day: 1 }));
              }}
            >
              ‹
            </button>
            <strong>
              {new Intl.DateTimeFormat("es", {
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              }).format(new Date(Date.UTC(month.year, month.month - 1, 1)))}
            </strong>
            <button
              className="secondary"
              aria-label="Mes siguiente"
              onClick={() => {
                const next = month.add({ months: 1 });
                setMonth(next);
                setSelected(next.toPlainDate({ day: 1 }));
              }}
            >
              ›
            </button>
            <button
              className="secondary"
              onClick={() => {
                setMonth(today.toPlainYearMonth());
                setSelected(today);
              }}
            >
              Hoy
            </button>
          </nav>
          <div className="events-grid">
            {["lun", "mar", "mié", "jue", "vie", "sáb", "dom"].map((d) => (
              <span key={d}>{d}</span>
            ))}
            {Array.from({ length: count }, (_, i) => {
              const day = first.add({ days: i - offset });
              const entries = eventsForDay(events, day, zone);
              const active = day.equals(selected);
              return (
                <div className="events-day" key={day.toString()}>
                  <button
                    className={`events-date${day.equals(today) ? " events-date-today" : ""}${day.month !== month.month || day.year !== month.year ? " events-date-outside" : ""}`}
                    aria-label={`${label(day)}, ${String(entries.length)} eventos${day.equals(today) ? ", hoy" : ""}${active ? ", seleccionado" : ""}`}
                    aria-pressed={active}
                    onClick={() => {
                      setSelected(day);
                      setMonth(day.toPlainYearMonth());
                    }}
                  >
                    {day.day}
                    {day.equals(today) && (
                      <span className="events-today-label">Hoy</span>
                    )}
                    <span className="events-count">
                      {" "}
                      {entries.length > 0 ? entries.length : ""}
                    </span>
                  </button>
                  <div className="events-day-entries">
                    {entries.slice(0, 2).map((event) => (
                      <button
                        key={`${event.seriesId}:${event.originalStart}`}
                        onClick={(e) => {
                          trigger.current = e.currentTarget;
                          setDetail(event);
                        }}
                      >
                        {continuation(event, day) ? "Continúa" : time(event)}{" "}
                        {event.title}
                      </button>
                    ))}
                    {entries.length > 2 && (
                      <button
                        onClick={() => {
                          setSelected(day);
                          setMonth(day.toPlainYearMonth());
                        }}
                      >
                        Ver {String(entries.length)} eventos
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {!monthHasEvents && <p>No hay eventos este mes.</p>}
          {eventsForDay(events, selected, zone).length === 0 && (
            <p>No hay eventos este día.</p>
          )}
          <h2>{label(selected)}</h2>
          <ul className="events-agenda">
            {eventsForDay(events, selected, zone).map((event) => (
              <li key={`${event.seriesId}:${event.originalStart}`}>
                <button
                  onClick={(e) => {
                    trigger.current = e.currentTarget;
                    setDetail(event);
                  }}
                >
                  <span className="events-agenda-time">
                    {continuation(event, selected) ? "Continúa" : time(event)} –{" "}
                    {endTime(event)}
                  </span>
                  <strong>{event.title}</strong>
                  <span className="events-agenda-visibility">
                    {event.visibility === "shared" ? "Compartido" : "Privado"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {form && (
        <EventDialog label="Nuevo evento" onClose={close}>
          <EventForm
            onCancel={close}
            offline={!online || state !== "fresh"}
            onSave={async (value) => {
              await onCreate(value);
              close();
            }}
          />
        </EventDialog>
      )}
      {detail && (
        <EventDialog label="Detalles del evento" onClose={close}>
          {editing ? (
            <EventForm
              initial={
                scope === "series"
                  ? snapshot?.series.find(
                      (event) => event.id === detail.seriesId,
                    )
                  : detail
              }
              singleOccurrence={scope === "occurrence"}
              offline={!online || state !== "fresh"}
              onCancel={() => {
                setEditing(false);
              }}
              onSave={async (value) => {
                await onMutate(
                  detail.seriesId,
                  detail.version,
                  value,
                  scope === "occurrence" ? detail.originalStart : undefined,
                );
                close();
              }}
            />
          ) : (
            <>
              <h2>{detail.title}</h2>
              <p>
                Inicio:{" "}
                {dateTime(
                  Temporal.Instant.from(detail.startInstant).epochMilliseconds,
                )}{" "}
                · {zone}
              </p>
              <p>
                Fin:{" "}
                {dateTime(
                  Temporal.Instant.from(detail.startInstant).epochMilliseconds +
                    detail.durationMs,
                )}{" "}
                · {zone}
              </p>
              <p>
                Duración: {Math.floor(detail.durationMs / 3600000)} horas{" "}
                {Math.floor((detail.durationMs % 3600000) / 60000)} minutos
              </p>
              <p>
                <strong>Descripción:</strong>{" "}
                {detail.description || "Sin descripción"}
              </p>
              <p>
                <strong>Visibilidad:</strong>{" "}
                {detail.visibility === "shared" ? "Compartido" : "Privado"}
              </p>
              <p>
                <strong>Repetición:</strong>{" "}
                {detail.recurrence ||
                snapshot?.series.find((event) => event.id === detail.seriesId)
                  ?.recurrence
                  ? "Evento recurrente"
                  : "No se repite"}
              </p>
              {!action && (
                <>
                  <button
                    className="secondary"
                    disabled={!online || state !== "fresh"}
                    onClick={() => {
                      setAction("edit");
                      setScope("");
                    }}
                  >
                    Editar
                  </button>
                  <button
                    className="event-destructive"
                    disabled={!online || state !== "fresh"}
                    onClick={() => {
                      setAction("delete");
                      setScope("");
                    }}
                  >
                    Eliminar
                  </button>
                </>
              )}
              {action && (
                <>
                  {snapshot?.series.find(
                    (event) => event.id === detail.seriesId,
                  )?.recurrence ? (
                    <fieldset className="event-choices">
                      <legend>
                        ¿Qué quieres {action === "edit" ? "editar" : "eliminar"}
                        ?
                      </legend>
                      <label>
                        <input
                          type="radio"
                          name="event-scope"
                          checked={scope === "occurrence"}
                          onChange={() => {
                            setScope("occurrence");
                          }}
                        />{" "}
                        Solo este evento
                      </label>
                      <label>
                        <input
                          type="radio"
                          name="event-scope"
                          checked={scope === "series"}
                          onChange={() => {
                            setScope("series");
                          }}
                        />{" "}
                        Toda la serie
                      </label>
                    </fieldset>
                  ) : null}
                  {scope === "series" && action === "edit" && (
                    <p>
                      Al guardar la serie se reemplazarán todos los cambios y
                      cancelaciones individuales.
                    </p>
                  )}
                  {action === "delete" && (
                    <p>
                      ¿Confirmas que quieres eliminar{" "}
                      {scope === "series" ? "toda la serie" : "este evento"}?
                    </p>
                  )}
                  {mutationError && <p role="alert">{mutationError}</p>}
                  <button
                    className={
                      action === "delete" ? "event-destructive" : undefined
                    }
                    disabled={
                      busy ||
                      !online ||
                      state !== "fresh" ||
                      (!!snapshot?.series.find(
                        (event) => event.id === detail.seriesId,
                      )?.recurrence &&
                        !scope)
                    }
                    onClick={() => {
                      const effectiveScope =
                        scope ||
                        (snapshot?.series.some(
                          (event) => event.id === detail.seriesId,
                        )
                          ? "series"
                          : "occurrence");
                      setScope(effectiveScope);
                      if (action === "edit") {
                        setEditing(true);
                        return;
                      }
                      setBusy(true);
                      setMutationError("");
                      void onMutate(
                        detail.seriesId,
                        detail.version,
                        undefined,
                        effectiveScope === "occurrence"
                          ? detail.originalStart
                          : undefined,
                      )
                        .then(() => {
                          trigger.current = null;
                          close();
                        })
                        .catch(() => {
                          setMutationError(
                            "No se pudo eliminar el evento. Actualiza e inténtalo de nuevo.",
                          );
                        })
                        .finally(() => {
                          setBusy(false);
                        });
                    }}
                  >
                    {action === "edit"
                      ? "Continuar"
                      : busy
                        ? "Eliminando…"
                        : "Confirmar eliminación"}
                  </button>
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() => {
                      setAction(null);
                      setMutationError("");
                    }}
                  >
                    Volver
                  </button>
                </>
              )}
              <button className="secondary" onClick={close}>
                Cerrar
              </button>
            </>
          )}
        </EventDialog>
      )}
    </section>
  );
}
