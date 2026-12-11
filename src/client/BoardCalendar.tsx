import { useEffect, useRef, useState } from "react";
import { Temporal } from "@js-temporal/polyfill";
import type { Task } from "../shared/contracts";
import type { BoardFilter } from "./board-view";
import {
  monthForInstant,
  moveMonth,
  projectCalendarMonth,
  type CalendarDay,
  type CalendarEntry,
} from "./calendar-view";

interface Props {
  tasks: Task[];
  filter: BoardFilter;
  month: Temporal.PlainYearMonth;
  now: string;
  zone: string;
  disabled: boolean;
  onMonthChange: (month: Temporal.PlainYearMonth) => void;
  onEdit: (task: Task, focusCandidates?: string[]) => void;
}

const WEEKDAYS = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"] as const;
const INLINE_ENTRY_LIMIT = 2;

function capitalize(value: string): string {
  return value.charAt(0).toLocaleUpperCase("es") + value.slice(1);
}

function monthLabel(month: Temporal.PlainYearMonth): string {
  return capitalize(
    new Intl.DateTimeFormat("es", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(month.year, month.month - 1, 1))),
  );
}

function dayLabel(date: Temporal.PlainDate): string {
  return new Intl.DateTimeFormat("es", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(date.year, date.month - 1, date.day)));
}

function countLabel(count: number): string {
  if (count === 0) return "sin tareas";
  return count === 1 ? "1 tarea" : `${String(count)} tareas`;
}

function Entry({
  entry,
  id,
  disabled,
  onSelect,
}: {
  entry: CalendarEntry;
  id: string;
  disabled: boolean;
  onSelect: () => void;
}) {
  const done = entry.task.status === "completed";
  return (
    <button
      id={id}
      type="button"
      className={`calendar-entry${done ? " calendar-entry-done" : ""}`}
      disabled={disabled}
      aria-label={`Editar tarea${done ? " completada" : ""}: ${entry.task.title}`}
      onClick={onSelect}
    >
      {entry.task.title}
      {done && (
        <>
          {" "}
          <span className="calendar-entry-status">Hecha</span>
        </>
      )}
    </button>
  );
}

export function BoardCalendar({
  tasks,
  filter,
  month,
  now,
  zone,
  disabled,
  onMonthChange,
  onEdit,
}: Props) {
  const [selectedDay, setSelectedDay] = useState<Temporal.PlainDate | null>(
    null,
  );
  const [announcement, setAnnouncement] = useState("");
  const dayHeading = useRef<HTMLHeadingElement>(null);
  const pendingDayFocus = useRef<string | null>(null);
  const projection = projectCalendarMonth(tasks, filter, month, zone);
  const today = Temporal.Instant.from(now)
    .toZonedDateTimeISO(zone)
    .toPlainDate();
  const selectedKey = selectedDay?.toString() ?? null;
  const selected = projection.days.find(
    (day) => selectedKey !== null && day.date.toString() === selectedKey,
  );

  useEffect(() => {
    if (pendingDayFocus.current === null) return;
    if (selectedKey !== pendingDayFocus.current) return;
    pendingDayFocus.current = null;
    dayHeading.current?.focus();
  }, [selectedKey]);

  function announceDay(day: CalendarDay) {
    setAnnouncement(
      `${capitalize(dayLabel(day.date))}. ${countLabel(day.entries.length)}.`,
    );
  }

  function selectDay(day: CalendarDay) {
    pendingDayFocus.current = null;
    setSelectedDay(day.date);
    announceDay(day);
  }

  function revealDay(day: CalendarDay) {
    const key = day.date.toString();
    if (selectedKey === key) {
      setAnnouncement(
        `${capitalize(dayLabel(day.date))}. ${countLabel(day.entries.length)}.`,
      );
      dayHeading.current?.focus();
      return;
    }
    pendingDayFocus.current = key;
    setSelectedDay(day.date);
    setAnnouncement(
      `${capitalize(dayLabel(day.date))}. Mostrando todas las tareas: ${countLabel(day.entries.length)}.`,
    );
  }

  function changeMonth(next: Temporal.PlainYearMonth) {
    onMonthChange(next);
    if (
      selectedDay &&
      (selectedDay.year !== next.year || selectedDay.month !== next.month)
    ) {
      pendingDayFocus.current = null;
      setSelectedDay(null);
    }
    setAnnouncement(`Mostrando ${monthLabel(next)}.`);
  }

  function goToday() {
    const current = monthForInstant(now, zone);
    onMonthChange(current);
    pendingDayFocus.current = null;
    setSelectedDay(today);
    setAnnouncement(
      `Hoy, ${dayLabel(today)}. Mostrando ${monthLabel(current)}.`,
    );
  }

  function editEntry(entry: CalendarEntry, surface: "inline" | "selected") {
    const key = entry.date.toString();
    const other = surface === "inline" ? "selected" : "inline";
    const candidates = [`calendar-entry-${surface}-${key}-${entry.task.id}`];
    if (selectedKey === key)
      candidates.push(`calendar-entry-${other}-${key}-${entry.task.id}`);
    candidates.push(`calendar-day-heading-${selectedKey ?? key}`);
    candidates.push("calendar-heading");
    onEdit(entry.task, candidates);
  }

  const selectedDateKey = selected && selectedKey !== null ? selectedKey : null;

  return (
    <section className="calendar" aria-labelledby="calendar-heading">
      <div className="calendar-toolbar">
        <h3 className="calendar-heading" id="calendar-heading" tabIndex={-1}>
          {monthLabel(month)}
        </h3>
        <div className="calendar-nav">
          <button
            type="button"
            className="secondary"
            aria-label="Mes anterior"
            onClick={() => {
              changeMonth(moveMonth(month, -1));
            }}
          >
            Anterior
          </button>
          <button type="button" className="secondary" onClick={goToday}>
            Hoy
          </button>
          <button
            type="button"
            className="secondary"
            aria-label="Mes siguiente"
            onClick={() => {
              changeMonth(moveMonth(month, 1));
            }}
          >
            Siguiente
          </button>
        </div>
      </div>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
      <div
        className="calendar-grid"
        role="group"
        aria-label={`Días de ${monthLabel(month)}`}
      >
        {WEEKDAYS.map((weekday) => (
          <span className="calendar-weekday" key={weekday}>
            {weekday}
          </span>
        ))}
        {projection.weeks.flatMap((week) =>
          week.map((day) => {
            const key = day.date.toString();
            const isSelected = selectedKey === key;
            const isToday = day.date.equals(today);
            const visibleEntries = day.entries.slice(0, INLINE_ENTRY_LIMIT);
            const name = `${isToday ? "Hoy, " : ""}${dayLabel(day.date)}, ${
              day.entries.length === 0
                ? "sin tareas"
                : countLabel(day.entries.length)
            }`;

            return (
              <div
                className={`calendar-cell${
                  day.inMonth
                    ? isSelected
                      ? " calendar-cell-selected"
                      : ""
                    : " calendar-cell-out"
                }`}
                key={key}
              >
                {day.inMonth && (
                  <>
                    <button
                      type="button"
                      id={`calendar-day-${key}`}
                      className={`calendar-day${
                        isToday ? " calendar-day-today" : ""
                      }`}
                      aria-label={name}
                      aria-pressed={isSelected}
                      aria-current={isToday ? "date" : undefined}
                      onClick={() => {
                        selectDay(day);
                      }}
                    >
                      <span>{day.date.day}</span>
                      {day.entries.length > 0 && (
                        <span className="calendar-count" aria-hidden="true">
                          {day.entries.length}
                        </span>
                      )}
                    </button>
                    {day.entries.length > 0 && (
                      <div
                        className="calendar-entries"
                        id={`calendar-entries-${key}`}
                      >
                        {visibleEntries.map((entry) => (
                          <Entry
                            entry={entry}
                            id={`calendar-entry-inline-${key}-${entry.task.id}`}
                            key={entry.task.id}
                            disabled={disabled}
                            onSelect={() => {
                              editEntry(entry, "inline");
                            }}
                          />
                        ))}
                        {day.entries.length > INLINE_ENTRY_LIMIT && (
                          <button
                            type="button"
                            id={`calendar-more-${key}`}
                            className="text-button calendar-more"
                            aria-expanded={isSelected}
                            aria-controls={
                              isSelected
                                ? `calendar-day-list-${key}`
                                : undefined
                            }
                            aria-label={`Ver todas las tareas del ${dayLabel(day.date)} (${countLabel(day.entries.length)})`}
                            onClick={() => {
                              revealDay(day);
                            }}
                          >
                            {`Ver todas (${String(day.entries.length)})`}
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          }),
        )}
      </div>
      {projection.entryCount === 0 && (
        <p className="empty-state calendar-empty-month">
          No hay tareas con fecha este mes.
        </p>
      )}
      {selected && selectedDateKey !== null && (
        <section
          className="calendar-selected-day"
          id={`calendar-day-list-${selectedDateKey}`}
          aria-labelledby={`calendar-day-heading-${selectedDateKey}`}
        >
          <h4
            id={`calendar-day-heading-${selectedDateKey}`}
            ref={dayHeading}
            tabIndex={-1}
          >
            {capitalize(dayLabel(selected.date))}
          </h4>
          {selected.entries.length === 0 ? (
            <p className="empty-state">No hay tareas para este día.</p>
          ) : (
            <ul className="calendar-day-list">
              {selected.entries.map((entry) => (
                <li key={entry.task.id}>
                  <Entry
                    entry={entry}
                    id={`calendar-entry-selected-${selectedDateKey}-${entry.task.id}`}
                    disabled={disabled}
                    onSelect={() => {
                      editEntry(entry, "selected");
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </section>
  );
}
