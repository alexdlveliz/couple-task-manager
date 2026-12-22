import { Temporal } from "@js-temporal/polyfill";
import { RRule } from "rrule";
import type {
  EventException,
  EventOccurrence,
  EventSeries,
  EventSnapshot,
} from "./events";

const gapCache = new WeakMap<
  EventSeries,
  { next: Temporal.ZonedDateTime | null; dates: Temporal.PlainDate[] }
>();

function gcd(a: number, b: number): number {
  while (b) [a, b] = [b, a % b];
  return a;
}

function eligibleDate(
  date: Temporal.PlainDate,
  anchor: Temporal.PlainDate,
  rule: NonNullable<EventSeries["recurrence"]>,
): boolean {
  const days = anchor.until(date, { largestUnit: "day" }).days;
  if (days < 0) return false;
  if (rule.frequency === "daily") return days % rule.interval === 0;
  if (rule.frequency === "weekly")
    return (
      Math.floor((days + anchor.dayOfWeek - 1) / 7) % rule.interval === 0 &&
      (rule.weekdays ?? []).includes(date.dayOfWeek)
    );
  if (date.day !== anchor.day) return false;
  const months = (date.year - anchor.year) * 12 + date.month - anchor.month;
  return rule.frequency === "monthly"
    ? months % rule.interval === 0
    : date.month === anchor.month &&
        (date.year - anchor.year) % rule.interval === 0;
}

function countBeforePeriod(
  event: EventSeries,
  anchor: Temporal.PlainDateTime,
  period: number,
): number {
  const rule = event.recurrence;
  if (!rule) return 0;
  if (!period) return 0;
  let count: number;
  if (rule.frequency === "daily") count = period;
  else if (rule.frequency === "weekly") {
    const weekdays = rule.weekdays ?? [];
    count =
      weekdays.filter((day) => day >= anchor.dayOfWeek).length +
      (period - 1) * weekdays.length;
  } else {
    const cycle =
      (rule.frequency === "monthly" ? 4800 : 400) /
      gcd(rule.interval, rule.frequency === "monthly" ? 4800 : 400);
    const valid = (i: number): number => {
      const monthIndex =
        anchor.year * 12 +
        anchor.month -
        1 +
        i * rule.interval * (rule.frequency === "monthly" ? 1 : 12);
      const year = Math.floor(monthIndex / 12);
      const month = (monthIndex % 12) + 1;
      const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
      const days =
        month === 2
          ? leap
            ? 29
            : 28
          : [4, 6, 9, 11].includes(month)
            ? 30
            : 31;
      return anchor.day <= days ? 1 : 0;
    };
    const cycleCount = Array.from({ length: Math.min(cycle, period) }, (_, i) =>
      valid(i),
    ).reduce((a, b) => a + b, 0);
    count =
      period < cycle
        ? cycleCount
        : Math.floor(period / cycle) * cycleCount +
          Array.from({ length: period % cycle }, (_, i) => valid(i)).reduce(
            (a, b) => a + b,
            0,
          );
  }
  if (event.dstPolicy?.gap !== "skip") return count;
  let cache = gapCache.get(event);
  if (!cache) {
    const start = Temporal.Instant.from(event.startInstant).toZonedDateTimeISO(
      event.timeZone,
    );
    cache = { next: start.getTimeZoneTransition("next"), dates: [] };
    gapCache.set(event, cache);
  }
  const boundary = (() => {
    const step = period * rule.interval;
    if (rule.frequency === "daily")
      return anchor.toPlainDate().add({ days: step });
    if (rule.frequency === "weekly")
      return anchor
        .toPlainDate()
        .subtract({ days: anchor.dayOfWeek - 1 })
        .add({ weeks: step });
    return anchor
      .toPlainDate()
      .with({ day: 1 })
      .add(rule.frequency === "monthly" ? { months: step } : { years: step });
  })();
  while (
    cache.next &&
    Temporal.PlainDate.compare(cache.next.toPlainDate(), boundary) <= 0
  ) {
    const transition = cache.next;
    const before = transition.subtract({ nanoseconds: 1 }).toPlainDateTime();
    const after = transition.toPlainDateTime();
    if (Temporal.PlainDateTime.compare(after, before) > 0) {
      for (
        let day = before.toPlainDate();
        Temporal.PlainDate.compare(day, after.toPlainDate()) <= 0;
        day = day.add({ days: 1 })
      ) {
        const local = day.toPlainDateTime(anchor.toPlainTime());
        if (
          Temporal.PlainDateTime.compare(local, anchor) > 0 &&
          Temporal.PlainDateTime.compare(local, before) > 0 &&
          Temporal.PlainDateTime.compare(local, after) < 0 &&
          eligibleDate(day, anchor.toPlainDate(), rule)
        )
          cache.dates.push(day);
      }
    }
    cache.next = transition.getTimeZoneTransition("next");
  }
  return (
    count -
    cache.dates.filter((day) => Temporal.PlainDate.compare(day, boundary) < 0)
      .length
  );
}

/** Project occurrences intersecting the half-open instant range. */
export function projectEvent(
  event: EventSeries,
  from: Temporal.Instant,
  to: Temporal.Instant,
): EventSeries[] {
  const rule = event.recurrence;
  const anchor = Temporal.PlainDateTime.from(event.startLocal);
  const output: EventSeries[] = [];
  let seen = 0;
  const lastDate = to
    .toZonedDateTimeISO(event.timeZone)
    .toPlainDate()
    .add({ days: 2 });
  const append = (local: Temporal.PlainDateTime): boolean => {
    if (Temporal.PlainDateTime.compare(local, anchor) < 0) return true;
    if (
      rule?.ending.type === "until" &&
      Temporal.PlainDate.compare(local.toPlainDate(), rule.ending.untilDate) > 0
    )
      return false;
    if (Temporal.PlainDate.compare(local.toPlainDate(), lastDate) > 0)
      return false;
    let instant: Temporal.Instant;
    if (local.equals(anchor))
      instant = Temporal.Instant.from(event.startInstant);
    else {
      const earlier = local.toZonedDateTime(event.timeZone, {
        disambiguation: "earlier",
      });
      const later = local.toZonedDateTime(event.timeZone, {
        disambiguation: "later",
      });
      const gap =
        !earlier.toPlainDateTime().equals(local) &&
        !later.toPlainDateTime().equals(local);
      if (gap && event.dstPolicy?.gap === "skip") return true;
      instant = (
        gap || event.dstPolicy?.overlap === "later" ? later : earlier
      ).toInstant();
    }
    seen++;
    if (rule?.ending.type === "count" && seen > rule.ending.count) return false;
    if (
      Temporal.Instant.compare(instant, to) < 0 &&
      Temporal.Instant.compare(
        instant.add({ milliseconds: event.durationMs }),
        from,
      ) > 0
    ) {
      output.push({
        ...event,
        startLocal: local.toString(),
        startInstant: instant.toString(),
      });
    }
    return true;
  };
  if (!rule) {
    append(anchor);
    return output;
  }
  const earliest = from
    .subtract({ milliseconds: event.durationMs })
    .toZonedDateTimeISO(event.timeZone)
    .toPlainDate()
    .subtract({ days: 2 });
  const anchorDate = anchor.toPlainDate();
  const days = anchorDate.until(earliest, { largestUnit: "day" }).days;
  const units =
    rule.frequency === "daily"
      ? days
      : rule.frequency === "weekly"
        ? Math.floor((days + anchor.dayOfWeek - 1) / 7)
        : rule.frequency === "monthly"
          ? (earliest.year - anchor.year) * 12 + earliest.month - anchor.month
          : earliest.year - anchor.year;
  const firstPeriod = Math.max(0, Math.floor(units / rule.interval) - 1);
  if (rule.ending.type === "count")
    seen = countBeforePeriod(event, anchor, firstPeriod);
  for (let period = firstPeriod; ; period++) {
    try {
      const step = period * rule.interval;
      if (!Number.isSafeInteger(step)) break;
      if (rule.frequency === "weekly") {
        const monday = anchor
          .toPlainDate()
          .subtract({ days: anchor.dayOfWeek - 1 })
          .add({ weeks: step });
        const days =
          event.timeZone === "UTC"
            ? new RRule(
                {
                  freq: RRule.WEEKLY,
                  dtstart: new Date(`${monday.toString()}T00:00:00Z`),
                  byweekday: (rule.weekdays ?? []).map((day) => day - 1),
                  count: (rule.weekdays ?? []).length,
                },
                true,
              )
                .all()
                .map((date) => date.getUTCDay() || 7)
            : (rule.weekdays ?? []);
        for (const day of days) {
          if (
            !append(
              monday
                .add({ days: day - 1 })
                .toPlainDateTime(anchor.toPlainTime()),
            )
          )
            return output;
        }
      } else if (rule.frequency === "daily") {
        if (!append(anchor.add({ days: step }))) break;
      } else {
        const month = anchor
          .toPlainDate()
          .with({ day: 1 })
          .add(
            rule.frequency === "monthly" ? { months: step } : { years: step },
          );
        if (Temporal.PlainDate.compare(month, lastDate) > 0) break;
        if (
          anchor.day <= month.daysInMonth &&
          !append(
            month
              .with({ day: anchor.day })
              .toPlainDateTime(anchor.toPlainTime()),
          )
        )
          break;
      }
    } catch (error) {
      if (error instanceof RangeError) break;
      throw error;
    }
  }
  return output;
}

/** Project a server-filtered snapshot, retaining the original identity of moves. */
export function projectEventSnapshot(
  snapshot: EventSnapshot,
  from: Temporal.Instant,
  to: Temporal.Instant,
): EventOccurrence[] {
  if (Temporal.Instant.compare(from, to) >= 0) return [];
  const exceptions = new Map<string, EventException>();
  const key = (seriesId: string, originalStart: string) =>
    JSON.stringify([
      seriesId,
      Temporal.PlainDateTime.from(originalStart).toString(),
    ]);
  for (const exception of snapshot.exceptions)
    exceptions.set(key(exception.seriesId, exception.originalStart), exception);
  const intersects = (event: EventOccurrence) => {
    const start = Temporal.Instant.from(event.startInstant);
    return (
      Temporal.Instant.compare(start, to) < 0 &&
      Temporal.Instant.compare(
        start.add({ milliseconds: event.durationMs }),
        from,
      ) > 0
    );
  };
  const result: EventOccurrence[] = [];
  for (const series of snapshot.series) {
    for (const occurrence of projectEvent(series, from, to)) {
      if (!exceptions.has(key(series.id, occurrence.startLocal))) {
        result.push({
          ...occurrence,
          seriesId: series.id,
          originalStart: occurrence.startLocal,
        });
      }
    }
  }
  for (const exception of snapshot.exceptions) {
    if (exception.type === "override" && intersects(exception.occurrence))
      result.push(exception.occurrence);
  }
  result.push(...snapshot.sharedOccurrences.filter(intersects));
  return result.sort((a, b) =>
    Temporal.Instant.compare(a.startInstant, b.startInstant),
  );
}
