import { Temporal } from "@js-temporal/polyfill";
import type { EventSnapshot, EventOccurrence } from "../shared/events";
import { projectEventSnapshot } from "../shared/event-recurrence";

export function eventsForDay(
  snapshot: EventSnapshot,
  day: Temporal.PlainDate,
  zone: string,
): EventOccurrence[] {
  const start = day.toZonedDateTime(zone).toInstant();
  const end = day.add({ days: 1 }).toZonedDateTime(zone).toInstant();
  return projectEventSnapshot(snapshot, start, end);
}
