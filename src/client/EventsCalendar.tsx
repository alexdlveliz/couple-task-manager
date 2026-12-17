import { useEffect, useRef, useState, type ReactNode } from "react";
import { Temporal } from "@js-temporal/polyfill";
import type { EventSeries, EventSnapshot } from "../shared/events";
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
  onRetry,
  onNotifications,
}: {
  snapshot: EventSnapshot | null;
  state: "loading" | "fresh" | "stale";
  online: boolean;
  onCreate: (value: EventCreateInput) => Promise<void>;
  onRetry: () => void;
  onNotifications: () => void;
}) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = Temporal.Now.plainDateISO(zone);
  const [month, setMonth] = useState(() => today.toPlainYearMonth());
  const [selected, setSelected] = useState(() => today);
  const [form, setForm] = useState(false);
  const [detail, setDetail] = useState<EventSeries | null>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const close = () => {
    setForm(false);
    setDetail(null);
    requestAnimationFrame(() => trigger.current?.focus());
  };
  const first = month.toPlainDate({ day: 1 });
  const offset = first.dayOfWeek - 1;
  const count = Math.ceil((offset + month.daysInMonth) / 7) * 7;
  const events = snapshot?.series ?? [];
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
  const time = (event: EventSeries) =>
    new Intl.DateTimeFormat("es", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: event.timeZone,
    }).format(new Date(event.startInstant));
  const endTime = (event: EventSeries) =>
    new Intl.DateTimeFormat("es", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: event.timeZone,
    }).format(
      new Date(
        Temporal.Instant.from(event.startInstant).epochMilliseconds +
          event.durationMs,
      ),
    );
  const dateTime = (instant: number, event: EventSeries) =>
    new Intl.DateTimeFormat("es", {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: event.timeZone,
    }).format(new Date(instant));
  const continuation = (event: EventSeries, day: Temporal.PlainDate) =>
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
        <button onClick={onNotifications}>Estado de notificaciones</button>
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
                        key={`${event.id}:${event.startLocal}`}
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
              <li key={`${event.id}:${event.startLocal}`}>
                <button
                  onClick={(e) => {
                    trigger.current = e.currentTarget;
                    setDetail(event);
                  }}
                >
                  {continuation(event, selected) ? "Continúa" : time(event)} –{" "}
                  {endTime(event)} {event.title} ·{" "}
                  {event.visibility === "shared" ? "Compartido" : "Privado"}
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
          <h2>{detail.title}</h2>
          <p>
            Inicio:{" "}
            {dateTime(
              Temporal.Instant.from(detail.startInstant).epochMilliseconds,
              detail,
            )}{" "}
            · {detail.timeZone}
          </p>
          <p>
            Fin:{" "}
            {dateTime(
              Temporal.Instant.from(detail.startInstant).epochMilliseconds +
                detail.durationMs,
              detail,
            )}{" "}
            · {detail.timeZone}
          </p>
          <p>Duración: {String(detail.durationMs / 3600000)} horas</p>
          <p>{detail.description}</p>
          <p>{detail.visibility === "shared" ? "Compartido" : "Privado"}</p>
          <button onClick={close}>Cerrar</button>
        </EventDialog>
      )}
    </section>
  );
}
