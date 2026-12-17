import { Temporal } from "@js-temporal/polyfill";
import type { EventSeries } from "../shared/events";

export function eventsForDay(
  events: EventSeries[],
  day: Temporal.PlainDate,
  zone: string,
): EventSeries[] {
  const start = day.toZonedDateTime(zone).toInstant();
  const end = day.add({ days: 1 }).toZonedDateTime(zone).toInstant();
  return events
    .filter((event) => {
      const eventStart = Temporal.Instant.from(event.startInstant);
      const eventEnd = eventStart.add({ milliseconds: event.durationMs });
      return (
        Temporal.Instant.compare(eventStart, end) < 0 &&
        Temporal.Instant.compare(eventEnd, start) > 0
      );
    })
    .sort((a, b) => Temporal.Instant.compare(a.startInstant, b.startInstant));
}
