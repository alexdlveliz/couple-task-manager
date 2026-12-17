import { useState } from "react";
import { Temporal } from "@js-temporal/polyfill";
import type {
  EventRecurrence,
  EventDstPolicy,
  EventSeries,
  EventOccurrence,
} from "../shared/events";
import { ApiError } from "./api";
import {
  parseCreateEvent,
  EventValidationError,
} from "../shared/event-validation";

const weekdayNames = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
];

function resolutionFor(
  instant: Temporal.Instant,
  zone: string,
  local = instant.toZonedDateTimeISO(zone).toPlainDateTime(),
): "earlier" | "later" {
  return local
    .toZonedDateTime(zone, { disambiguation: "earlier" })
    .toInstant()
    .equals(instant)
    ? "earlier"
    : "later";
}

export interface EventCreateInput {
  title: string;
  description: string;
  visibility: "shared" | "private";
  startLocal: string;
  endLocal: string;
  timeZone: string;
  startResolution?: "earlier" | "later";
  endResolution?: "earlier" | "later";
  recurrence?: EventRecurrence;
  dstPolicy?: EventDstPolicy;
}
export function EventForm({
  onSave,
  onCancel,
  offline = false,
  initial,
  singleOccurrence = false,
}: {
  onSave: (value: EventCreateInput) => Promise<void>;
  onCancel: () => void;
  offline?: boolean;
  initial?: EventSeries | EventOccurrence;
  singleOccurrence?: boolean;
}) {
  const [value, setValue] = useState<EventCreateInput>({
    title: initial?.title ?? "",
    description: initial?.description ?? "",
    visibility: initial?.visibility ?? "shared",
    startLocal: initial?.startLocal ?? "",
    endLocal: initial
      ? Temporal.Instant.from(initial.startInstant)
          .add({ milliseconds: initial.durationMs })
          .toZonedDateTimeISO(initial.timeZone)
          .toPlainDateTime()
          .toString()
      : "",
    timeZone:
      initial?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
    startResolution: initial
      ? resolutionFor(
          Temporal.Instant.from(initial.startInstant),
          initial.timeZone,
          Temporal.PlainDateTime.from(initial.startLocal),
        )
      : undefined,
    endResolution: initial
      ? resolutionFor(
          Temporal.Instant.from(initial.startInstant).add({
            milliseconds: initial.durationMs,
          }),
          initial.timeZone,
        )
      : undefined,
  });
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [frequency, setFrequency] = useState<
    "none" | EventRecurrence["frequency"]
  >(singleOccurrence ? "none" : (initial?.recurrence?.frequency ?? "none"));
  const [interval, setInterval] = useState(
    String(initial?.recurrence?.interval ?? 1),
  );
  const [weekdays, setWeekdays] = useState<number[]>(
    initial?.recurrence?.weekdays ?? [],
  );
  const [ending, setEnding] = useState<"never" | "until" | "count">(
    initial?.recurrence?.ending.type ?? "never",
  );
  const [untilDate, setUntilDate] = useState(
    initial?.recurrence?.ending.type === "until"
      ? initial.recurrence.ending.untilDate
      : "",
  );
  const [occurrenceCount, setOccurrenceCount] = useState(
    initial?.recurrence?.ending.type === "count"
      ? String(initial.recurrence.ending.count)
      : "1",
  );
  const [gap, setGap] = useState<"" | EventDstPolicy["gap"]>(
    initial?.dstPolicy?.gap ?? "",
  );
  const [overlap, setOverlap] = useState<"" | EventDstPolicy["overlap"]>(
    initial?.dstPolicy?.overlap ?? "",
  );
  let initialDay = 0;
  try {
    initialDay = Temporal.PlainDateTime.from(value.startLocal).dayOfWeek;
  } catch {
    /* Start is not complete yet. */
  }
  let duration = "";
  try {
    const ms = parseCreateEvent(value).durationMs;
    duration = `${String(ms / 3600000)} horas`;
  } catch {
    /* Display duration after valid input. */
  }
  async function submit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      const recurrence =
        frequency === "none"
          ? undefined
          : {
              frequency,
              interval: Number(interval),
              ...(frequency === "weekly"
                ? {
                    weekdays: Array.from(
                      new Set([...weekdays, initialDay]),
                    ).sort((a, b) => a - b),
                  }
                : {}),
              ending:
                ending === "never"
                  ? { type: "never" as const }
                  : ending === "until"
                    ? { type: "until" as const, untilDate }
                    : {
                        type: "count" as const,
                        count: Number(occurrenceCount),
                      },
            };
      const dstPolicy = frequency === "none" ? undefined : { gap, overlap };
      const input = {
        ...value,
        ...(recurrence ? { recurrence, dstPolicy } : {}),
      };
      parseCreateEvent(input);
      setBusy(true);
      setError("");
      setFieldErrors({});
      await onSave(input as EventCreateInput);
    } catch (err) {
      const fields =
        err instanceof EventValidationError || err instanceof ApiError
          ? err.fields
          : {};
      setFieldErrors(fields);
      setError(
        err instanceof EventValidationError || err instanceof ApiError
          ? Object.values(fields).join(" ") || err.message
          : "No se pudo guardar el evento. Inténtalo de nuevo.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        void submit(e);
      }}
      className="event-form"
    >
      <h2>{initial ? "Editar evento" : "Nuevo evento"}</h2>
      <label>
        Título
        <input
          required
          aria-invalid={!!fieldErrors.title}
          aria-describedby={fieldErrors.title ? "event-form-error" : undefined}
          value={value.title}
          onChange={(e) => {
            setValue({ ...value, title: e.target.value });
          }}
        />
      </label>
      <label>
        Descripción
        <textarea
          aria-invalid={!!fieldErrors.description}
          aria-describedby={
            fieldErrors.description ? "event-form-error" : undefined
          }
          value={value.description}
          onChange={(e) => {
            setValue({ ...value, description: e.target.value });
          }}
        />
      </label>
      <label>
        Inicio
        <input
          type="datetime-local"
          required
          aria-invalid={!!fieldErrors.startLocal}
          aria-describedby={
            fieldErrors.startLocal ? "event-form-error" : undefined
          }
          value={value.startLocal}
          onChange={(e) => {
            setValue({
              ...value,
              startLocal: e.target.value,
              startResolution: undefined,
            });
          }}
        />
      </label>
      <label>
        Fin
        <input
          type="datetime-local"
          required
          aria-invalid={!!fieldErrors.endLocal}
          aria-describedby={
            fieldErrors.endLocal ? "event-form-error" : undefined
          }
          value={value.endLocal}
          onChange={(e) => {
            setValue({
              ...value,
              endLocal: e.target.value,
              endResolution: undefined,
            });
          }}
        />
      </label>
      <label>
        Zona horaria
        <input
          required
          aria-invalid={!!fieldErrors.timeZone}
          aria-describedby={
            fieldErrors.timeZone ? "event-form-error" : undefined
          }
          value={value.timeZone}
          onChange={(e) => {
            setValue({
              ...value,
              timeZone: e.target.value,
              startResolution: undefined,
              endResolution: undefined,
            });
          }}
        />
      </label>
      <p>Duración: {duration || "Completa las fechas para calcularla."}</p>
      {!singleOccurrence && (
        <label>
          Repetir
          <select
            value={frequency}
            onChange={(e) => {
              setFrequency(e.target.value as typeof frequency);
            }}
          >
            <option value="none">No se repite</option>
            <option value="daily">Cada día</option>
            <option value="weekly">Cada semana</option>
            <option value="monthly">Cada mes</option>
            <option value="yearly">Cada año</option>
          </select>
        </label>
      )}
      {frequency !== "none" && (
        <fieldset>
          <legend>Opciones de repetición</legend>
          <label>
            Intervalo
            <input
              type="number"
              min="1"
              step="1"
              required
              value={interval}
              onChange={(e) => {
                setInterval(e.target.value);
              }}
            />
          </label>
          {frequency === "weekly" && (
            <fieldset className="event-weekdays">
              <legend>Días de la semana</legend>
              {weekdayNames.map((name, index) => {
                const day = index + 1;
                return (
                  <label key={name}>
                    <input
                      type="checkbox"
                      checked={day === initialDay || weekdays.includes(day)}
                      disabled={day === initialDay}
                      onChange={(e) => {
                        setWeekdays(
                          e.target.checked
                            ? [...weekdays, day]
                            : weekdays.filter((d) => d !== day),
                        );
                      }}
                    />{" "}
                    {name}
                    {day === initialDay ? " (inicio)" : ""}
                  </label>
                );
              })}
            </fieldset>
          )}
          <label>
            Finalizar
            <select
              value={ending}
              onChange={(e) => {
                setEnding(e.target.value as typeof ending);
              }}
            >
              <option value="never">Nunca</option>
              <option value="until">En una fecha</option>
              <option value="count">Después de varias ocurrencias</option>
            </select>
          </label>
          {ending === "until" && (
            <label>
              Fecha final
              <input
                type="date"
                required
                value={untilDate}
                onChange={(e) => {
                  setUntilDate(e.target.value);
                }}
              />
            </label>
          )}
          {ending === "count" && (
            <label>
              Número de ocurrencias
              <input
                type="number"
                min="1"
                step="1"
                required
                value={occurrenceCount}
                onChange={(e) => {
                  setOccurrenceCount(e.target.value);
                }}
              />
            </label>
          )}
          <label>
            Si una hora futura no existe
            <select
              required
              value={gap}
              onChange={(e) => {
                setGap(e.target.value as typeof gap);
              }}
            >
              <option value="">Elige una opción</option>
              <option value="skip">Omitir esa ocurrencia</option>
              <option value="forward">Mover hacia adelante</option>
            </select>
          </label>
          <label>
            Si una hora futura se repite
            <select
              required
              value={overlap}
              onChange={(e) => {
                setOverlap(e.target.value as typeof overlap);
              }}
            >
              <option value="">Elige una opción</option>
              <option value="earlier">Usar la hora anterior</option>
              <option value="later">Usar la hora posterior</option>
            </select>
          </label>
          <p>
            Se repite cada {interval || "…"}{" "}
            {frequency === "daily"
              ? "día(s)"
              : frequency === "weekly"
                ? "semana(s)"
                : frequency === "monthly"
                  ? "mes(es)"
                  : "año(s)"}
            {frequency === "weekly" &&
              `: ${weekdayNames.filter((_, index) => index + 1 === initialDay || weekdays.includes(index + 1)).join(", ")}`}
            ;{" "}
            {ending === "never"
              ? "sin fecha final"
              : ending === "until"
                ? `hasta ${untilDate || "la fecha elegida"}, inclusive`
                : `${occurrenceCount || "…"} ocurrencia(s), incluyendo la primera`}
            .
          </p>
        </fieldset>
      )}
      <label>
        Si la hora de inicio cambia por horario de verano
        <select
          value={value.startResolution ?? ""}
          onChange={(e) => {
            setValue({
              ...value,
              startResolution: (e.target.value ||
                undefined) as EventCreateInput["startResolution"],
            });
          }}
        >
          <option value="">Pedir una elección si es necesario</option>
          <option value="earlier">Hora anterior</option>
          <option value="later">Hora posterior</option>
        </select>
      </label>
      <label>
        Si la hora de fin cambia por horario de verano
        <select
          value={value.endResolution ?? ""}
          onChange={(e) => {
            setValue({
              ...value,
              endResolution: (e.target.value ||
                undefined) as EventCreateInput["endResolution"],
            });
          }}
        >
          <option value="">Pedir una elección si es necesario</option>
          <option value="earlier">Hora anterior</option>
          <option value="later">Hora posterior</option>
        </select>
      </label>
      <fieldset>
        <legend>Visibilidad</legend>
        <label>
          <input
            type="radio"
            checked={value.visibility === "shared"}
            onChange={() => {
              setValue({ ...value, visibility: "shared" });
            }}
          />{" "}
          Compartido. Ambas personas pueden verlo.
        </label>
        <label>
          <input
            type="radio"
            checked={value.visibility === "private"}
            onChange={() => {
              setValue({ ...value, visibility: "private" });
            }}
          />{" "}
          Privado. Solo la persona que creó el evento puede verlo.
        </label>
      </fieldset>
      {error && (
        <p id="event-form-error" role="alert">
          {error}
        </p>
      )}
      {offline && <p role="status">Conéctate para guardar el evento.</p>}
      <button disabled={busy || offline} type="submit">
        {busy ? "Guardando…" : "Guardar evento"}
      </button>
      <button type="button" disabled={busy} onClick={onCancel}>
        Cancelar
      </button>
    </form>
  );
}
