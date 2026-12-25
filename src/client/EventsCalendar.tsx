import { RadioGroup, RadioGroupItem } from "./components/ui/radio-group";
import { Dialog, DialogContent, DialogTitle } from "./components/ui/dialog";
import { Button } from "./components/ui/button";
import { Label } from "./components/ui/label";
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
  const dialog = useRef<HTMLDivElement>(null);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className="!max-h-[90vh] !w-[min(95vw,36rem)] !max-w-[min(95vw,36rem)] !overflow-auto [overflow-wrap:anywhere] [&>button]:!m-[0.25rem_0.5rem_0.25rem_0]"
        ref={dialog}
        aria-label={label}
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          dialog.current
            ?.querySelector<HTMLElement>("input:not([type=radio]), button")
            ?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
        }}
        onPointerDownOutside={(event) => {
          event.preventDefault();
        }}
      >
        <DialogTitle className="sr-only">{label}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function EventsCalendar({
  snapshot,
  state,
  online,
  onCreate,
  onMutate,
  onRetry,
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
}) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = Temporal.Now.plainDateISO(zone);
  const [month, setMonth] = useState(() => today.toPlainYearMonth());
  const [selected, setSelected] = useState(() => today);
  const [form, setForm] = useState(false);
  const [detail, setDetail] = useState<EventOccurrence | null>(null);
  const [action, setAction] = useState<"delete" | null>(null);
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
  useEffect(() => {
    if (!editing) return;
    const target =
      (scope && document.getElementById(`edit-scope-${scope}`)) ||
      document.querySelector<HTMLElement>(
        ".event-form input:not([type=radio])",
      );
    target?.focus();
  }, [editing, scope]);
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
    <section
      className="events-calendar min-w-0 pb-20 [&_button]:min-h-[44px] [&_button]:min-w-[44px]"
      aria-labelledby="events-heading"
    >
      <header className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="!m-0" id="events-heading">
          Eventos
        </h1>
        <p className="!m-0 flex-[1_1_12rem]">Tus planes, en un solo lugar</p>
        <Button
          disabled={!online || state !== "fresh"}
          onClick={(e) => {
            trigger.current = e.currentTarget;
            setForm(true);
          }}
        >
          Nuevo evento
        </Button>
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
          <Button onClick={onRetry}>Reintentar</Button>
        </p>
      )}
      {!snapshot ? (
        state === "loading" ? (
          <p role="status">Cargando eventos…</p>
        ) : (
          <p role="alert">
            No se pudieron cargar los eventos.{" "}
            <Button onClick={onRetry}>Reintentar</Button>
          </p>
        )
      ) : (
        <>
          <nav
            className="my-[1.5rem_1rem] flex flex-wrap items-center justify-center gap-3"
            aria-label="Navegación del calendario"
          >
            <Button
              className="secondary"
              aria-label="Mes anterior"
              onClick={() => {
                const next = month.subtract({ months: 1 });
                setMonth(next);
                setSelected(next.toPlainDate({ day: 1 }));
              }}
            >
              ‹
            </Button>
            <strong className="min-w-[11rem] text-center capitalize">
              {new Intl.DateTimeFormat("es", {
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              }).format(new Date(Date.UTC(month.year, month.month - 1, 1)))}
            </strong>
            <Button
              className="secondary"
              aria-label="Mes siguiente"
              onClick={() => {
                const next = month.add({ months: 1 });
                setMonth(next);
                setSelected(next.toPlainDate({ day: 1 }));
              }}
            >
              ›
            </Button>
            <Button
              className="secondary"
              onClick={() => {
                setMonth(today.toPlainYearMonth());
                setSelected(today);
              }}
            >
              Hoy
            </Button>
          </nav>
          <div className="events-grid grid grid-cols-7 gap-1 overflow-visible [@media(max-width:700px)]:-mx-4 [@media(max-width:700px)]:grid-cols-[repeat(7,minmax(44px,1fr))] [@media(max-width:700px)]:gap-0 [@media(max-width:700px)]:px-px">
            {["lun", "mar", "mié", "jue", "vie", "sáb", "dom"].map((d) => (
              <span className="py-2 text-center font-bold" key={d}>
                {d}
              </span>
            ))}
            {Array.from({ length: count }, (_, i) => {
              const day = first.add({ days: i - offset });
              const entries = eventsForDay(events, day, zone);
              const active = day.equals(selected);
              return (
                <div
                  className="events-day box-border min-h-24 min-w-0 rounded-lg border border-solid border-[#d7ddd6] bg-[#fffdfa] p-0 [@media(max-width:700px)]:min-h-0 [@media(max-width:700px)]:border-0 [@media(max-width:700px)]:bg-transparent"
                  key={day.toString()}
                >
                  <Button
                    className={`events-date !box-border !w-full !rounded-lg !border !border-solid [@media(max-width:700px)]:!min-w-0 [@media(max-width:700px)]:!px-0 ${day.equals(today) ? "events-date-today !border-2 !border-[#416d4f]" : day.month !== month.month || day.year !== month.year ? "!border-dashed !border-transparent" : "!border-transparent"} ${day.month !== month.month || day.year !== month.year ? "events-date-outside" : ""} ${active ? "!bg-[#244a35] !text-white !outline-2 !outline-solid !outline-[#244a35] !outline-offset-2 [@media(max-width:700px)]:!outline-offset-[-2px]" : day.month !== month.month || day.year !== month.year ? "!bg-transparent !text-[#68766c] hover:enabled:!bg-[#275b4b] active:enabled:!bg-[#204b3f]" : "!bg-transparent !text-[#233d30] hover:enabled:!bg-[#275b4b] active:enabled:!bg-[#204b3f]"}`}
                    aria-label={`${label(day)}, ${String(entries.length)} eventos${day.equals(today) ? ", hoy" : ""}${active ? ", seleccionado" : ""}`}
                    aria-pressed={active}
                    onClick={() => {
                      setSelected(day);
                      setMonth(day.toPlainYearMonth());
                    }}
                  >
                    {day.day}
                    {day.equals(today) && (
                      <span className="block text-[0.65rem] leading-none font-bold">
                        Hoy
                      </span>
                    )}
                    <span className="hidden [@media(max-width:700px)]:block [@media(max-width:700px)]:text-[0.7rem] [@media(max-width:700px)]:leading-none">
                      {" "}
                      {entries.length > 0 ? entries.length : ""}
                    </span>
                  </Button>
                  <div className="events-day-entries grid gap-1 p-1 [@media(max-width:700px)]:hidden [&>button]:!min-h-9 [&>button]:!w-full [&>button]:!bg-[#edf3ec] [&>button]:!px-2 [&>button]:!py-[0.35rem] [&>button]:!text-left [&>button]:!text-[0.85rem] [&>button]:!text-[#234535] [&>button]:[overflow-wrap:anywhere] [&>button:hover:not(:disabled)]:!bg-[#dce9dc]">
                    {entries.slice(0, 2).map((event) => (
                      <Button
                        key={`${event.seriesId}:${event.originalStart}`}
                        onClick={(e) => {
                          trigger.current = e.currentTarget;
                          setDetail(event);
                        }}
                      >
                        {continuation(event, day) ? "Continúa" : time(event)}{" "}
                        {event.title}
                      </Button>
                    ))}
                    {entries.length > 2 && (
                      <Button
                        onClick={() => {
                          setSelected(day);
                          setMonth(day.toPlainYearMonth());
                        }}
                      >
                        Ver {String(entries.length)} eventos
                      </Button>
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
          <ul className="events-agenda !mb-6 grid list-none gap-2 !p-0">
            {eventsForDay(events, selected, zone).map((event) => (
              <li key={`${event.seriesId}:${event.originalStart}`}>
                <Button
                  className="!grid !w-full !grid-cols-[minmax(8rem,auto)_minmax(0,1fr)_auto] !items-center !gap-x-4 !gap-y-2 !border !border-solid !border-[#c9d5ca] !bg-[#fffdfa] !px-4 !py-[0.85rem] !text-left !text-[#233d30] [overflow-wrap:anywhere] hover:enabled:!bg-[#edf3ec] [@media(max-width:700px)]:!grid-cols-[minmax(0,1fr)_auto]"
                  onClick={(e) => {
                    trigger.current = e.currentTarget;
                    setDetail(event);
                  }}
                >
                  <span className="text-[0.875rem] [@media(max-width:700px)]:col-span-full">
                    {continuation(event, selected) ? "Continúa" : time(event)} –{" "}
                    {endTime(event)}
                  </span>
                  <strong>{event.title}</strong>
                  <span className="text-[0.875rem]">
                    {event.visibility === "shared" ? "Compartido" : "Privado"}
                  </span>
                </Button>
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
              key={scope}
              editNotice={
                snapshot?.series.find((event) => event.id === detail.seriesId)
                  ?.recurrence ? (
                  <fieldset className="event-choices !m-0 grid min-w-0 gap-3 rounded-[0.65rem] border border-solid border-[#d5ded4] p-3">
                    <legend>¿Qué quieres editar?</legend>
                    <RadioGroup
                      name="event-edit-scope"
                      value={scope}
                      onValueChange={(value) => {
                        if (value === "occurrence" || value === "series")
                          setScope(value);
                      }}
                    >
                      <Label htmlFor="edit-scope-occurrence">
                        <RadioGroupItem
                          id="edit-scope-occurrence"
                          value="occurrence"
                        />{" "}
                        Solo este evento
                      </Label>
                      <Label htmlFor="edit-scope-series">
                        <RadioGroupItem id="edit-scope-series" value="series" />{" "}
                        Toda la serie
                      </Label>
                    </RadioGroup>
                    <p>
                      Al cambiar la selección se restablecen los campos del
                      formulario.
                    </p>
                    {scope === "series" && (
                      <p>
                        Al guardar la serie se reemplazarán todos los cambios y
                        cancelaciones individuales.
                      </p>
                    )}
                  </fieldset>
                ) : null
              }
              scopeRequired={
                !!snapshot?.series.find((event) => event.id === detail.seriesId)
                  ?.recurrence && !scope
              }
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
                  <Button
                    className="secondary"
                    disabled={!online || state !== "fresh"}
                    onClick={() => {
                      setScope(
                        snapshot?.series.find(
                          (event) => event.id === detail.seriesId,
                        )?.recurrence
                          ? ""
                          : snapshot?.series.some(
                                (event) => event.id === detail.seriesId,
                              )
                            ? "series"
                            : "occurrence",
                      );
                      setEditing(true);
                    }}
                  >
                    Editar
                  </Button>
                  <Button
                    className="event-destructive !bg-[#9c342c] !text-white hover:enabled:!bg-[#79251f]"
                    disabled={!online || state !== "fresh"}
                    onClick={() => {
                      setAction("delete");
                      setScope("");
                    }}
                  >
                    Eliminar
                  </Button>
                </>
              )}
              {action && (
                <>
                  {snapshot?.series.find(
                    (event) => event.id === detail.seriesId,
                  )?.recurrence ? (
                    <fieldset className="event-choices !m-0 grid min-w-0 gap-3 rounded-[0.65rem] border border-solid border-[#d5ded4] p-3 [&>legend]:px-1 [&>legend]:font-bold [&_label]:!flex [&_label]:!min-h-[44px] [&_label]:!items-center [&_label]:!gap-[0.65rem] [&_input[type=radio]]:!h-[1.15rem] [&_input[type=radio]]:!w-[1.15rem] [&_input[type=radio]]:!min-h-0 [&_input[type=radio]]:shrink-0 [&_input[type=radio]]:accent-[#315b47]">
                      <legend>¿Qué quieres eliminar?</legend>
                      <RadioGroup
                        name="event-scope"
                        value={scope}
                        onValueChange={(value) => {
                          if (value === "occurrence" || value === "series")
                            setScope(value);
                        }}
                        className="grid gap-3"
                      >
                        <Label htmlFor="event-scope-occurrence">
                          <RadioGroupItem
                            id="event-scope-occurrence"
                            value="occurrence"
                            className="!h-[1.15rem] !w-[1.15rem]"
                          />{" "}
                          Solo este evento
                        </Label>
                        <Label htmlFor="event-scope-series">
                          <RadioGroupItem
                            id="event-scope-series"
                            value="series"
                            className="!h-[1.15rem] !w-[1.15rem]"
                          />{" "}
                          Toda la serie
                        </Label>
                      </RadioGroup>
                    </fieldset>
                  ) : null}
                  <p>
                    ¿Confirmas que quieres eliminar{" "}
                    {scope === "series" ? "toda la serie" : "este evento"}?
                  </p>
                  {mutationError && <p role="alert">{mutationError}</p>}
                  <Button
                    className="event-destructive !bg-[#9c342c] !text-white hover:enabled:!bg-[#79251f]"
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
                    {busy ? "Eliminando…" : "Confirmar eliminación"}
                  </Button>
                  <Button
                    className="secondary"
                    disabled={busy}
                    onClick={() => {
                      setAction(null);
                      setMutationError("");
                    }}
                  >
                    Volver
                  </Button>
                </>
              )}
              <Button className="secondary" onClick={close}>
                Cerrar
              </Button>
            </>
          )}
        </EventDialog>
      )}
    </section>
  );
}
