import { Temporal } from "@js-temporal/polyfill";
import type { EventSeries } from "../shared/events";
import { projectEvent } from "../shared/event-recurrence";

export function eventsForDay(
  events: EventSeries[],
  day: Temporal.PlainDate,
  zone: string,
): EventSeries[] {
  const start = day.toZonedDateTime(zone).toInstant();
  const end = day.add({ days: 1 }).toZonedDateTime(zone).toInstant();
  return events
    .flatMap((event) => projectEvent(event, start, end))
    .sort((a, b) => Temporal.Instant.compare(a.startInstant, b.startInstant));
}
