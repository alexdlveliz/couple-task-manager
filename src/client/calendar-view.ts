import { Temporal } from "@js-temporal/polyfill";
import type { Task } from "../shared/contracts";
import type { BoardFilter } from "./board-view";

export interface CalendarEntry {
  task: Task;
  date: Temporal.PlainDate;
}

export interface CalendarDay {
  date: Temporal.PlainDate;
  inMonth: boolean;
  entries: CalendarEntry[];
}

export interface CalendarMonthProjection {
  month: Temporal.PlainYearMonth;
  weeks: CalendarDay[][];
  days: CalendarDay[];
  entryCount: number;
}

interface DatedEntry {
  task: Task;
  date: Temporal.PlainDate;
  deadline: Temporal.Instant;
}

export function monthForInstant(
  now: string,
  zone: string,
): Temporal.PlainYearMonth {
  return Temporal.Instant.from(now)
    .toZonedDateTimeISO(zone)
    .toPlainDate()
    .toPlainYearMonth();
}

export function moveMonth(
  month: Temporal.PlainYearMonth,
  amount: number,
): Temporal.PlainYearMonth {
  return month.add({ months: amount });
}

export function projectCalendarMonth(
  tasks: Task[],
  filter: BoardFilter,
  month: Temporal.PlainYearMonth,
  zone: string,
): CalendarMonthProjection {
  const entriesByDate = new Map<string, DatedEntry[]>();

  for (const task of tasks) {
    if (filter !== "all" && task.visibility !== filter) continue;
    if (!task.deadline) continue;

    const deadline = Temporal.Instant.from(task.deadline);
    const date = deadline.toZonedDateTimeISO(zone).toPlainDate();
    if (date.year !== month.year || date.month !== month.month) continue;

    const key = date.toString();
    const entries = entriesByDate.get(key) ?? [];
    entries.push({ task, date, deadline });
    entriesByDate.set(key, entries);
  }

  for (const entries of entriesByDate.values()) {
    entries.sort((left, right) => {
      const byDeadline = Temporal.Instant.compare(
        left.deadline,
        right.deadline,
      );
      if (byDeadline !== 0) return byDeadline;
      return left.task.id < right.task.id
        ? -1
        : left.task.id > right.task.id
          ? 1
          : 0;
    });
  }

  const first = month.toPlainDate({ day: 1 });
  const start = first.subtract({ days: first.dayOfWeek - 1 });
  const cellCount =
    Math.ceil((first.dayOfWeek - 1 + month.daysInMonth) / 7) * 7;
  const weeks: CalendarDay[][] = [];
  const days: CalendarDay[] = [];

  for (let index = 0; index < cellCount; index++) {
    const date = start.add({ days: index });
    const inMonth = date.year === month.year && date.month === month.month;
    const day: CalendarDay = {
      date,
      inMonth,
      entries: inMonth
        ? (entriesByDate.get(date.toString()) ?? []).map(({ task, date }) => ({
            task,
            date,
          }))
        : [],
    };
    if (index % 7 === 0) weeks.push([]);
    weeks[weeks.length - 1].push(day);
    if (inMonth) days.push(day);
  }

  return {
    month,
    weeks,
    days,
    entryCount: days.reduce((total, day) => total + day.entries.length, 0),
  };
}
