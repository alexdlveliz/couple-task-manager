import { DatePicker } from "./components/ui/date-picker";
import { Checkbox } from "./components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "./components/ui/radio-group";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import { Label } from "./components/ui/label";
import { NativeSelect } from "./components/ui/native-select";
import { Textarea } from "./components/ui/textarea";
import { useState, type ReactNode } from "react";
import { Temporal } from "@js-temporal/polyfill";
import type {
  EventRecurrence,
  EventDstPolicy,
  EventSeries,
  EventOccurrence,
} from "../shared/events";
import { ApiError } from "./api";
import { DurationPicker } from "./DurationPicker";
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
): "earlier" | "later" {
  const local = instant.toZonedDateTimeISO(zone).toPlainDateTime();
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
  durationMs: number;
  timeZone: string;
  startResolution?: "earlier" | "later";
  recurrence?: EventRecurrence;
  dstPolicy?: EventDstPolicy;
}
export function EventForm({
  onSave,
  onCancel,
  offline = false,
  initial,
  singleOccurrence = false,
  editNotice,
  scopeRequired = false,
}: {
  onSave: (value: EventCreateInput) => Promise<void>;
  onCancel: () => void;
  offline?: boolean;
  initial?: EventSeries | EventOccurrence;
  singleOccurrence?: boolean;
  editNotice?: ReactNode;
  scopeRequired?: boolean;
}) {
  const viewerZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const initialDayShift = initial
    ? Temporal.Instant.from(initial.startInstant)
        .toZonedDateTimeISO("UTC")
        .toPlainDate()
        .until(
          Temporal.Instant.from(initial.startInstant)
            .toZonedDateTimeISO(viewerZone)
            .toPlainDate(),
        ).days
    : 0;
  const [value, setValue] = useState<EventCreateInput>({
    title: initial?.title ?? "",
    description: initial?.description ?? "",
    visibility: initial?.visibility ?? "shared",
    startLocal: initial
      ? Temporal.Instant.from(initial.startInstant)
          .toZonedDateTimeISO(viewerZone)
          .toPlainDateTime()
          .toString()
      : "",
    durationMs: initial ? Math.round(initial.durationMs / 60000) * 60000 : 0,
    timeZone: viewerZone,
    startResolution: initial
      ? resolutionFor(Temporal.Instant.from(initial.startInstant), viewerZone)
      : undefined,
  });
  const initialMinutes = initial ? Math.round(initial.durationMs / 60000) : 0;
  const [hours, setHours] = useState(String(Math.floor(initialMinutes / 60)));
  const [minutes, setMinutes] = useState(String(initialMinutes % 60));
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
    initial?.recurrence?.weekdays?.map(
      (day) => ((day - 1 + initialDayShift + 7) % 7) + 1,
    ) ?? [],
  );
  const [ending, setEnding] = useState<"never" | "until" | "count">(
    initial?.recurrence?.ending.type ?? "never",
  );
  const [untilDate, setUntilDate] = useState(
    initial?.recurrence?.ending.type === "until"
      ? Temporal.PlainDate.from(initial.recurrence.ending.untilDate)
          .add({ days: initialDayShift })
          .toString()
      : "",
  );
  const [occurrenceCount, setOccurrenceCount] = useState(
    initial?.recurrence?.ending.type === "count"
      ? String(initial.recurrence.ending.count)
      : "1",
  );
  let initialDay = 0;
  try {
    initialDay = Temporal.PlainDateTime.from(value.startLocal).dayOfWeek;
  } catch {
    /* Start is not complete yet. */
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
      const dstPolicy =
        frequency === "none"
          ? undefined
          : { gap: "forward" as const, overlap: "earlier" as const };
      if (
        !/^\d+$/.test(hours) ||
        !/^\d+$/.test(minutes) ||
        Number(minutes) > 59
      )
        throw new EventValidationError({
          durationMs: "Selecciona una duración válida en horas y minutos.",
        });
      const durationMs = (Number(hours) * 60 + Number(minutes)) * 60000;
      const input = {
        ...value,
        durationMs,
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
      className="event-form !grid !gap-3 [&_label]:!grid [&_label]:!gap-1 [&_.event-choices_label]:!flex [&_.event-choices_label]:!min-h-[44px] [&_.event-choices_label]:!items-center [&_.event-choices_label]:!gap-[0.65rem] [&_input:not([type=radio])]:!min-h-[44px] [&_input:not([type=radio])]:!max-w-full [&_.event-weekdays_label]:!flex [&_.event-weekdays_input[type=checkbox]]:!min-h-0 [&_select]:!min-h-[44px] [&_select]:!max-w-full [&_textarea]:!min-h-[44px] [&_textarea]:!max-w-full"
    >
      <h2>{initial ? "Editar evento" : "Nuevo evento"}</h2>
      {editNotice}
      <fieldset className="event-form-group !m-0 grid min-w-0 gap-3 rounded-[0.65rem] border border-solid border-[#d5ded4] p-3 [&>legend]:px-1 [&>legend]:font-bold">
        <legend>Información del evento</legend>
        <Label>
          Título
          <Input
            required
            aria-invalid={!!fieldErrors.title}
            aria-describedby={
              fieldErrors.title ? "event-form-error" : undefined
            }
            value={value.title}
            onChange={(e) => {
              setValue({ ...value, title: e.target.value });
            }}
          />
        </Label>
        <Label>
          Descripción
          <Textarea
            aria-invalid={!!fieldErrors.description}
            aria-describedby={
              fieldErrors.description ? "event-form-error" : undefined
            }
            value={value.description}
            onChange={(e) => {
              setValue({ ...value, description: e.target.value });
            }}
          />
        </Label>
      </fieldset>
      <fieldset className="event-form-group !m-0 grid min-w-0 gap-3 rounded-[0.65rem] border border-solid border-[#d5ded4] p-3 [&>legend]:px-1 [&>legend]:font-bold">
        <legend>Fecha y duración</legend>
        <Label>
          Inicio
          <Input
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
        </Label>
        <DurationPicker
          hours={hours}
          minutes={minutes}
          invalid={!!fieldErrors.durationMs}
          onChange={(nextHours, nextMinutes) => {
            setHours(nextHours);
            setMinutes(nextMinutes);
          }}
        />
      </fieldset>
      {!singleOccurrence && (
        <Label>
          Repetir
          <NativeSelect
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
          </NativeSelect>
        </Label>
      )}
      {frequency !== "none" && (
        <fieldset>
          <legend>Opciones de repetición</legend>
          <Label>
            Intervalo
            <Input
              type="number"
              min="1"
              step="1"
              required
              value={interval}
              onChange={(e) => {
                setInterval(e.target.value);
              }}
            />
          </Label>
          {frequency === "weekly" && (
            <fieldset className="event-weekdays [&_label]:!flex [&_label]:!min-h-[44px] [&_label]:!items-center [&_input[type=checkbox]]:!h-5 [&_input[type=checkbox]]:!w-5 [&_input[type=checkbox]]:!min-h-0">
              <legend>Días de la semana</legend>
              {weekdayNames.map((name, index) => {
                const day = index + 1;
                return (
                  <Label key={name}>
                    <Checkbox
                      checked={day === initialDay || weekdays.includes(day)}
                      disabled={day === initialDay}
                      onCheckedChange={(checked) => {
                        setWeekdays(
                          checked === true
                            ? [...weekdays, day]
                            : weekdays.filter((d) => d !== day),
                        );
                      }}
                    />{" "}
                    {name}
                    {day === initialDay ? " (inicio)" : ""}
                  </Label>
                );
              })}
            </fieldset>
          )}
          <Label>
            Finalizar
            <NativeSelect
              value={ending}
              onChange={(e) => {
                setEnding(e.target.value as typeof ending);
              }}
            >
              <option value="never">Nunca</option>
              <option value="until">En una fecha</option>
              <option value="count">Después de varias ocurrencias</option>
            </NativeSelect>
          </Label>
          {ending === "until" && (
            <div>
              <Label htmlFor="event-until-date">Fecha final</Label>
              <DatePicker
                id="event-until-date"
                calendarLabel="Abrir calendario final"
                required
                value={untilDate}
                onValueChange={(date) => {
                  setUntilDate(date);
                }}
              />
            </div>
          )}
          {ending === "count" && (
            <Label>
              Número de ocurrencias
              <Input
                type="number"
                min="1"
                step="1"
                required
                value={occurrenceCount}
                onChange={(e) => {
                  setOccurrenceCount(e.target.value);
                }}
              />
            </Label>
          )}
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
      <fieldset className="event-form-group event-choices !m-0 grid min-w-0 gap-3 rounded-[0.65rem] border border-solid border-[#d5ded4] p-3 [&>legend]:px-1 [&>legend]:font-bold">
        <legend>Visibilidad</legend>
        <RadioGroup
          value={value.visibility}
          onValueChange={(visibility) => {
            if (visibility === "shared" || visibility === "private")
              setValue({ ...value, visibility });
          }}
          className="grid gap-3"
        >
          <Label htmlFor="event-shared">
            <RadioGroupItem
              id="event-shared"
              value="shared"
              className="!h-[1.15rem] !w-[1.15rem]"
            />{" "}
            Compartido. Ambas personas pueden verlo.
          </Label>
          <Label htmlFor="event-private">
            <RadioGroupItem
              id="event-private"
              value="private"
              className="!h-[1.15rem] !w-[1.15rem]"
            />{" "}
            Privado. Solo la persona que creó el evento puede verlo.
          </Label>
        </RadioGroup>
      </fieldset>
      {error && (
        <p id="event-form-error" role="alert">
          {error}
        </p>
      )}
      {offline && <p role="status">Conéctate para guardar el evento.</p>}
      <Button disabled={busy || offline || scopeRequired} type="submit">
        {busy ? "Guardando…" : "Guardar evento"}
      </Button>
      <Button
        className="secondary"
        type="button"
        disabled={busy}
        onClick={onCancel}
      >
        Cancelar
      </Button>
    </form>
  );
}
