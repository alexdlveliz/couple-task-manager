import { Temporal } from "@js-temporal/polyfill";
import type {
  EventSnapshot,
  EventVisibility,
  EventRecurrence,
  EventDstPolicy,
} from "../shared/events";
import { parseEventRecurrence } from "../shared/event-recurrence-validation";
import type { createApi } from "./api";

export interface CreateEventInput {
  title: string;
  description?: string | null;
  visibility: EventVisibility;
  startLocal: string;
  endLocal: string;
  timeZone: string;
  startResolution?: "earlier" | "later";
  endResolution?: "earlier" | "later";
  recurrence?: EventRecurrence | null;
  dstPolicy?: EventDstPolicy | null;
}
function validRecurrence(e: Record<string, unknown>): boolean {
  if (e.recurrence === null) return e.dstPolicy === null;
  if (typeof e.startLocal !== "string") return false;
  try {
    parseEventRecurrence(e.recurrence, e.dstPolicy, e.startLocal);
    return true;
  } catch {
    return false;
  }
}
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const revision = (v: unknown): v is number =>
  Number.isSafeInteger(v) && (v as number) >= 0;
function validOriginal(value: unknown): value is string {
  try {
    if (typeof value !== "string") return false;
    Temporal.PlainDateTime.from(value);
    return true;
  } catch {
    return false;
  }
}
function validOccurrence(value: unknown): boolean {
  if (!object(value)) return false;
  if (!validOriginal(value.originalStart)) return false;
  return (
    typeof value.seriesId === "string" &&
    !!value.seriesId.trim() &&
    typeof value.creatorUid === "string" &&
    !!value.creatorUid.trim() &&
    (value.visibility === "shared" || value.visibility === "private") &&
    typeof value.title === "string" &&
    !!value.title.trim() &&
    (value.description === null || typeof value.description === "string") &&
    revision(value.version) &&
    value.version > 0 &&
    typeof value.durationMs === "number" &&
    Number.isSafeInteger(value.durationMs) &&
    value.durationMs > 0 &&
    value.recurrence === null &&
    value.dstPolicy === null &&
    validTimes({
      ...value,
      createdAt: "2000-01-01T00:00:00Z",
      updatedAt: "2000-01-01T00:00:00Z",
    })
  );
}
function validTimes(e: Record<string, unknown>): boolean {
  try {
    if (
      typeof e.startLocal !== "string" ||
      typeof e.timeZone !== "string" ||
      typeof e.startInstant !== "string" ||
      typeof e.createdAt !== "string" ||
      typeof e.updatedAt !== "string" ||
      typeof e.durationMs !== "number"
    )
      return false;
    if (/^[+-]/.test(e.timeZone)) return false;
    Temporal.PlainDateTime.from(e.startLocal).toZonedDateTime(e.timeZone);
    Temporal.Instant.from(e.startInstant)
      .add({ milliseconds: e.durationMs })
      .toZonedDateTimeISO(e.timeZone);
    Temporal.Instant.from(e.createdAt);
    Temporal.Instant.from(e.updatedAt);
    return true;
  } catch {
    return false;
  }
}
export function isEventSnapshot(v: unknown): v is EventSnapshot {
  return (
    object(v) &&
    revision(v.revision) &&
    Array.isArray(v.series) &&
    Array.isArray(v.exceptions) &&
    Array.isArray(v.sharedOccurrences) &&
    v.series.every(
      (e: unknown) =>
        object(e) &&
        typeof e.id === "string" &&
        !!e.id.trim() &&
        typeof e.creatorUid === "string" &&
        !!e.creatorUid.trim() &&
        (e.visibility === "shared" || e.visibility === "private") &&
        typeof e.title === "string" &&
        !!e.title.trim() &&
        (e.description === null || typeof e.description === "string") &&
        typeof e.startLocal === "string" &&
        typeof e.timeZone === "string" &&
        typeof e.startInstant === "string" &&
        typeof e.durationMs === "number" &&
        Number.isSafeInteger(e.durationMs) &&
        e.durationMs > 0 &&
        revision(e.version) &&
        e.version > 0 &&
        validTimes(e) &&
        typeof e.createdAt === "string" &&
        typeof e.updatedAt === "string" &&
        validRecurrence(e),
    ) &&
    v.exceptions.every(
      (e: unknown) =>
        object(e) &&
        typeof e.seriesId === "string" &&
        validOriginal(e.originalStart) &&
        (e.type === "suppression" ||
          (e.type === "override" &&
            validOccurrence(e.occurrence) &&
            object(e.occurrence) &&
            e.occurrence.seriesId === e.seriesId &&
            e.occurrence.originalStart === e.originalStart)),
    ) &&
    v.sharedOccurrences.every(
      (e: unknown) =>
        validOccurrence(e) && object(e) && e.visibility === "shared",
    )
  );
}
export function createEventApi(api: ReturnType<typeof createApi>) {
  return {
    async list(current?: number): Promise<EventSnapshot | null> {
      const tag =
        current === undefined ? undefined : `"events-r${String(current)}"`;
      const { data, response } = await api.eventRequest("/api/events", {
        headers: tag ? { "If-None-Match": tag } : {},
      });
      const matches = (expected: string) => {
        const received = response.headers.get("ETag");
        return received === expected || received === `W/${expected}`;
      };
      if (response.status === 304 && tag && matches(tag)) return null;
      if (
        !isEventSnapshot(data) ||
        !matches(`"events-r${String(data.revision)}"`)
      )
        throw new Error("No se pudo actualizar el calendario.");
      return data;
    },
    async create(input: CreateEventInput): Promise<number> {
      const { data } = await api.eventRequest("/api/events", {
        method: "POST",
        body: JSON.stringify(input),
      });
      if (!object(data) || !revision(data.revision))
        throw new Error("No se pudo confirmar el evento.");
      return data.revision;
    },
    async mutate(
      id: string,
      version: number,
      fields?: CreateEventInput,
      originalStart?: string,
    ): Promise<number> {
      const path = `/api/events/${encodeURIComponent(id)}${originalStart === undefined ? "" : `/occurrences/${encodeURIComponent(originalStart)}`}`;
      const { data } = await api.eventRequest(path, {
        method: fields ? "PATCH" : "DELETE",
        body: JSON.stringify(fields ? { version, fields } : { version }),
      });
      if (!object(data) || !revision(data.revision))
        throw new Error("No se pudo confirmar el evento.");
      return data.revision;
    },
  };
}
