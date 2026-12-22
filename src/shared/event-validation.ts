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
      .toZonedDateTime(zone, { disambiguation: resolution ?? "compatible" })
      .toInstant();
  } catch {
    throw new EventValidationError({
      [field]: "Revisa la fecha y la hora del evento.",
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
    "durationMs",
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
  if ("durationMs" in data && ("endLocal" in data || "endResolution" in data))
    throw new EventValidationError({ durationMs: "Revisa la duración." });
  const durationMs =
    "durationMs" in data
      ? data.durationMs
      : instant(data.endLocal, data.timeZone, data.endResolution, "endLocal")
          .epochMilliseconds - start.epochMilliseconds;
  if (
    typeof durationMs !== "number" ||
    !Number.isSafeInteger(durationMs) ||
    durationMs <= 0 ||
    ("durationMs" in data && durationMs % 60000 !== 0)
  )
    throw new EventValidationError({
      ["durationMs" in data ? "durationMs" : "endLocal"]:
        "Revisa la duración del evento.",
    });
  try {
    start.add({ milliseconds: durationMs });
  } catch {
    throw new EventValidationError({
      durationMs: "La duración es demasiado larga.",
    });
  }
  let recurrence: EventFields["recurrence"] = null;
  let dstPolicy: EventFields["dstPolicy"] = null;
  if (data.recurrence !== undefined && data.recurrence !== null) {
    ({ recurrence, dstPolicy } = parseEventRecurrence(
      data.recurrence,
      data.dstPolicy ?? { gap: "forward", overlap: "earlier" },
      data.startLocal as string,
    ));
  } else if (data.dstPolicy !== undefined && data.dstPolicy !== null) {
    throw new EventValidationError({
      recurrence: "Revisa la repetición.",
    });
  }
  const localStart = Temporal.PlainDateTime.from(data.startLocal as string);
  const utcStart = start.toZonedDateTimeISO("UTC").toPlainDateTime();
  const dayShift = localStart.toPlainDate().until(utcStart.toPlainDate()).days;
  if (recurrence) {
    recurrence = {
      ...recurrence,
      ...(recurrence.weekdays
        ? {
            weekdays: recurrence.weekdays
              .map((day) => ((day - 1 + dayShift + 7) % 7) + 1)
              .sort((a, b) => a - b),
          }
        : {}),
      ending:
        recurrence.ending.type === "until"
          ? {
              type: "until",
              untilDate: Temporal.PlainDate.from(recurrence.ending.untilDate)
                .add({ days: dayShift })
                .toString(),
            }
          : recurrence.ending,
    };
    dstPolicy = { gap: "forward", overlap: "earlier" };
  }
  return {
    title,
    description: typeof data.description === "string" ? data.description : null,
    visibility: data.visibility as EventVisibility,
    startLocal: utcStart.toString(),
    timeZone: "UTC",
    startInstant: start.toString(),
    durationMs,
    recurrence,
    dstPolicy,
  };
}
