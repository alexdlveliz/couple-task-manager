import { Temporal } from "@js-temporal/polyfill";
import type { EventFields, EventVisibility } from "./events";
import { parseEventRecurrence } from "./event-recurrence-validation";

export class EventValidationError extends Error {
  constructor(public fields: Record<string, string>) {
    super("Revisa los datos del evento.");
  }
}

function instant(
  value: unknown,
  zone: unknown,
  resolution: unknown,
  field: string,
): Temporal.Instant {
  try {
    if (
      typeof value !== "string" ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?$/.test(value)
    )
      throw new Error();
    if (typeof zone !== "string" || !zone || /^[+-]/.test(zone))
      throw new Error();
    if (
      resolution !== undefined &&
      resolution !== "earlier" &&
      resolution !== "later"
    )
      throw new Error();
    const local = Temporal.PlainDateTime.from(value);
    return local
      .toZonedDateTime(zone, { disambiguation: resolution ?? "reject" })
      .toInstant();
  } catch {
    throw new EventValidationError({
      [field]:
        "Revisa la fecha, hora y zona. Si la hora cambia, selecciona cómo resolverla.",
    });
  }
}

export function parseCreateEvent(input: unknown): EventFields {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new EventValidationError({});
  const data = input as Record<string, unknown>;
  const allowed = [
    "title",
    "description",
    "visibility",
    "startLocal",
    "endLocal",
    "timeZone",
    "startResolution",
    "endResolution",
    "recurrence",
    "dstPolicy",
  ];
  if (Object.keys(data).some((key) => !allowed.includes(key)))
    throw new EventValidationError({});
  const errors: Record<string, string> = {};
  const title = typeof data.title === "string" ? data.title.trim() : "";
  if (!title) errors.title = "Escribe un título.";
  if (
    data.description !== undefined &&
    data.description !== null &&
    typeof data.description !== "string"
  )
    errors.description = "Escribe una descripción válida.";
  if (data.visibility !== "shared" && data.visibility !== "private")
    errors.visibility = "Selecciona quién puede ver el evento.";
  if (Object.keys(errors).length) throw new EventValidationError(errors);
  const start = instant(
    data.startLocal,
    data.timeZone,
    data.startResolution,
    "startLocal",
  );
  const end = instant(
    data.endLocal,
    data.timeZone,
    data.endResolution,
    "endLocal",
  );
  const durationMs = end.epochMilliseconds - start.epochMilliseconds;
  if (!Number.isSafeInteger(durationMs) || durationMs <= 0)
    throw new EventValidationError({
      endLocal: "La fecha de fin debe ser posterior al inicio.",
    });
  let recurrence: EventFields["recurrence"] = null;
  let dstPolicy: EventFields["dstPolicy"] = null;
  if (data.recurrence !== undefined && data.recurrence !== null) {
    ({ recurrence, dstPolicy } = parseEventRecurrence(
      data.recurrence,
      data.dstPolicy,
      data.startLocal as string,
    ));
  } else if (data.dstPolicy !== undefined && data.dstPolicy !== null) {
    throw new EventValidationError({
      recurrence: "Revisa la repetición y las opciones de horario.",
    });
  }
  return {
    title,
    description: typeof data.description === "string" ? data.description : null,
    visibility: data.visibility as EventVisibility,
    startLocal: data.startLocal as string,
    timeZone: data.timeZone as string,
    startInstant: start.toString(),
    durationMs,
    recurrence,
    dstPolicy,
  };
}
