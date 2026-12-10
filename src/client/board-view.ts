import { Temporal } from "@js-temporal/polyfill";
import type { Task, TaskVisibility } from "../shared/contracts";

export type BoardFilter = "all" | TaskVisibility;

interface BoardRow {
  task: Task;
  overdue: boolean;
}

export function projectBoard(
  tasks: Task[],
  filter: BoardFilter,
  now: string,
  zone: string,
) {
  const instant = Temporal.Instant.from(now);
  const today = instant.toZonedDateTimeISO(zone).toPlainDate();
  const monday = today.subtract({ days: today.dayOfWeek - 1 });
  const nextMonday = monday.add({ weeks: 1 });
  const overdue = {
    key: "overdue",
    label: "Vencidas",
    empty: "No hay tareas de semanas anteriores.",
    rows: [] as BoardRow[],
  };
  const week = {
    key: "week",
    label: "Esta semana",
    empty: "No hay tareas para esta semana.",
    rows: [] as BoardRow[],
  };
  const future = {
    key: "future",
    label: "Más adelante",
    empty: "No hay tareas futuras ni sin fecha.",
    rows: [] as BoardRow[],
  };
  const done = {
    key: "done",
    label: "Hechas",
    empty: "Todavía no hay tareas hechas.",
    rows: [] as BoardRow[],
  };
  const summary = { active: 0, today: 0, week: 0, future: 0, overdue: 0 };

  for (const task of tasks) {
    if (filter !== "all" && task.visibility !== filter) continue;
    if (task.status === "completed") {
      done.rows.push({ task, overdue: false });
      continue;
    }

    summary.active++;
    if (!task.deadline) {
      future.rows.push({ task, overdue: false });
      continue;
    }

    const deadline = Temporal.Instant.from(task.deadline);
    const date = deadline.toZonedDateTimeISO(zone).toPlainDate();
    const missed = Temporal.Instant.compare(deadline, instant) <= 0;
    const row = { task, overdue: missed };
    if (missed) summary.overdue++;
    if (date.equals(today)) summary.today++;

    if (Temporal.PlainDate.compare(date, monday) < 0) {
      overdue.rows.push(row);
    } else if (Temporal.PlainDate.compare(date, nextMonday) < 0) {
      summary.week++;
      week.rows.push(row);
    } else {
      summary.future++;
      future.rows.push(row);
    }
  }

  return { summary, groups: [overdue, week, future, done] };
}
