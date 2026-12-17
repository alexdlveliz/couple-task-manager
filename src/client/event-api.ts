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
    v.exceptions.length === 0 &&
    v.sharedOccurrences.length === 0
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
  };
}
