import { useState } from "react";
import { ApiError } from "./api";
import {
  parseCreateEvent,
  EventValidationError,
} from "../shared/event-validation";

export interface EventCreateInput {
  title: string;
  description: string;
  visibility: "shared" | "private";
  startLocal: string;
  endLocal: string;
  timeZone: string;
  startResolution?: "earlier" | "later";
  endResolution?: "earlier" | "later";
}
export function EventForm({
  onSave,
  onCancel,
  offline = false,
}: {
  onSave: (value: EventCreateInput) => Promise<void>;
  onCancel: () => void;
  offline?: boolean;
}) {
  const [value, setValue] = useState<EventCreateInput>({
    title: "",
    description: "",
    visibility: "shared",
    startLocal: "",
    endLocal: "",
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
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
      parseCreateEvent(value);
      setBusy(true);
      setError("");
      setFieldErrors({});
      await onSave(value);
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
      <h2>Nuevo evento</h2>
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
          Privado. Solo tú puedes verlo.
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
