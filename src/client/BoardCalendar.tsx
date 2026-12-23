import { Button } from "./components/ui/button";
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
    <Button
      id={id}
      type="button"
      className={`calendar-entry !m-0 !block !min-h-[32px] !w-full !min-w-0 !cursor-pointer !rounded-lg !border !border-solid !border-[#dce7df] !bg-white !px-[0.35rem] !py-[0.2rem] !text-left !text-[0.82rem] !leading-[1.3] !font-normal !whitespace-normal !text-[#203a35] [overflow-wrap:anywhere] hover:enabled:!bg-[#e5f1e9] disabled:!cursor-default disabled:!text-[#5f574e] disabled:!bg-[#f4f7f4] disabled:!opacity-100 ${done ? " calendar-entry-done" : ""}`}
      disabled={disabled}
      aria-label={`Editar tarea${done ? " completada" : ""}: ${entry.task.title}`}
      onClick={onSelect}
    >
      {entry.task.title}
      {done && (
        <>
          {" "}
          <span className="calendar-entry-status ms-1 inline-block text-[0.7em] font-bold tracking-[0.02em] text-[#42594b] uppercase">
            Hecha
          </span>
        </>
      )}
    </Button>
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
    <section
      className="calendar mt-[0.65rem] min-w-0 rounded-[1.1rem] border border-solid border-[#dce7df] bg-white px-4 py-[0.85rem] [@media(max-width:760px)]:p-[0.65rem]"
      aria-labelledby="calendar-heading"
    >
      <div className="calendar-toolbar mb-3 flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 [@media(max-width:760px)]:items-start">
        <h3
          className="calendar-heading !m-0 ![font-family:inherit] !text-[clamp(1.3rem,4vw,1.65rem)] !leading-[1.2] !font-bold !tracking-[-0.035em] !text-[#203a35] [overflow-wrap:anywhere] [@media(max-width:760px)]:!text-[1.2rem]"
          id="calendar-heading"
          tabIndex={-1}
        >
          {monthLabel(month)}
        </h3>
        <div className="calendar-nav flex min-w-0 flex-wrap gap-[0.4rem] [&_button]:min-h-[44px] [&_button]:!px-[clamp(0.6rem,2vw,1rem)]">
          <Button
            type="button"
            className="secondary"
            aria-label="Mes anterior"
            onClick={() => {
              changeMonth(moveMonth(month, -1));
            }}
          >
            Anterior
          </Button>
          <Button type="button" className="secondary" onClick={goToday}>
            Hoy
          </Button>
          <Button
            type="button"
            className="secondary"
            aria-label="Mes siguiente"
            onClick={() => {
              changeMonth(moveMonth(month, 1));
            }}
          >
            Siguiente
          </Button>
        </div>
      </div>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
      <div
        className="calendar-grid grid min-w-0 grid-cols-7 border-solid border-[#dce7df] [border-width:1px_0_0_1px]"
        role="group"
        aria-label={`Días de ${monthLabel(month)}`}
      >
        {WEEKDAYS.map((weekday) => (
          <span
            className="calendar-weekday min-w-0 border-r border-solid border-[#dce7df] [border-width:0_1px_1px_0] bg-[#e5f1e9] px-1 py-[0.35rem] text-center text-[0.8rem] font-bold text-[#285948] capitalize [@media(max-width:760px)]:px-0 [@media(max-width:760px)]:text-[0.7rem]"
            key={weekday}
          >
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
                className={`calendar-cell min-h-[5.5rem] min-w-0 border-r border-solid border-[#dce7df] [border-width:0_1px_1px_0] p-1 [overflow-wrap:anywhere] [@media(max-width:760px)]:min-h-0 [@media(max-width:760px)]:p-[0.1rem] ${
                  day.inMonth
                    ? isSelected
                      ? " calendar-cell-selected bg-[#e5f1e9] text-[#285948]"
                      : ""
                    : " calendar-cell-out bg-[#f4f7f4]"
                }`}
                key={key}
              >
                {day.inMonth && (
                  <>
                    <Button
                      type="button"
                      id={`calendar-day-${key}`}
                      className={`calendar-day !m-0 !flex !min-h-[32px] !w-full !min-w-0 !items-center !justify-between !gap-1 !rounded-lg !border-0 !bg-transparent !px-1 !py-[0.15rem] !text-left !font-bold !text-inherit hover:enabled:!bg-[#e5f1e9] aria-pressed:!bg-[#316d5a] aria-pressed:hover:!bg-[#316d5a] aria-pressed:!text-white [@media(max-width:760px)]:!min-h-[44px] [@media(max-width:760px)]:!flex-col [@media(max-width:760px)]:!justify-center [@media(max-width:760px)]:!gap-0 [@media(max-width:760px)]:!p-[0.15rem] [@media(max-width:760px)]:!text-[0.9rem] [@media(max-width:760px)]:[touch-action:manipulation] ${
                        isToday
                          ? " calendar-day-today !shadow-[inset_0_0_0_1px_#315b47]"
                          : ""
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
                        <span
                          className="calendar-count flex-none text-[0.75rem] font-bold text-[#42594b] tabular-nums [[aria-pressed=true]_&]:text-inherit [@media(max-width:760px)]:block [@media(max-width:760px)]:text-[0.68rem] [@media(max-width:760px)]:leading-[1.1]"
                          aria-hidden="true"
                        >
                          {day.entries.length}
                        </span>
                      )}
                    </Button>
                    {day.entries.length > 0 && (
                      <div
                        className="calendar-entries mt-[0.2rem] grid min-w-0 gap-[0.2rem] [@media(max-width:760px)]:hidden"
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
                          <Button
                            type="button"
                            id={`calendar-more-${key}`}
                            className="text-button calendar-more !min-h-[32px] justify-self-start !px-[0.35rem] !py-[0.1rem] !text-left !text-[0.78rem] !font-bold !whitespace-normal"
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
                          </Button>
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
        <p className="empty-state calendar-empty-month !mt-3 !mb-0 !p-0 !text-[0.9rem]">
          No hay tareas con fecha este mes.
        </p>
      )}
      {selected && selectedDateKey !== null && (
        <section
          className="calendar-selected-day mt-4 min-w-0 border-solid border-[#dce7df] [border-width:1px_0_0] pt-[0.85rem] [overflow-wrap:anywhere]"
          id={`calendar-day-list-${selectedDateKey}`}
          aria-labelledby={`calendar-day-heading-${selectedDateKey}`}
        >
          <h4
            className="!mt-0 !mb-2 ![font-family:inherit] !text-base !font-bold !text-[#203a35]"
            id={`calendar-day-heading-${selectedDateKey}`}
            ref={dayHeading}
            tabIndex={-1}
          >
            {capitalize(dayLabel(selected.date))}
          </h4>
          {selected.entries.length === 0 ? (
            <p className="empty-state !m-0 !p-0 !text-[0.9rem]">
              No hay tareas para este día.
            </p>
          ) : (
            <ul className="calendar-day-list m-0 grid list-none gap-[0.4rem] p-0 [&_.calendar-entry]:!min-h-[44px] [&_.calendar-entry]:!px-[0.65rem] [&_.calendar-entry]:!py-2 [&_.calendar-entry]:!text-[0.95rem]">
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
