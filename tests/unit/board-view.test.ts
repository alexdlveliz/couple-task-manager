import { expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { Board } from "../../src/client/Board";
import { projectBoard } from "../../src/client/board-view";
import type { Task } from "../../src/shared/contracts";

const task = (
  id: string,
  deadline: string | null,
  status: Task["status"] = "todo",
  visibility: Task["visibility"] = "shared",
): Task => ({
  visibility,
  id,
  title: id,
  assigneeUid: "a",
  status,
  deadline,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
});

it("derives filtered counts and exclusive groups together from the midweek fixture", () => {
  const tasks = [
    task("before", "2026-12-06T23:59:00-06:00"),
    task("yesterday", "2026-12-08T15:00:00-06:00"),
    task("earlier", "2026-12-09T08:00:00-06:00"),
    task("later", "2026-12-09T18:00:00-06:00"),
    task("sunday", "2026-12-13T23:59:00-06:00"),
    task("next Monday", "2026-12-14T00:00:00-06:00", "todo", "private"),
    task("undated", null),
    task("done", "2026-12-09T08:00:00-06:00", "completed"),
  ];
  const project = (filter: "all" | Task["visibility"]) =>
    projectBoard(
      tasks,
      filter,
      "2026-12-09T09:00:00-06:00",
      "America/Guatemala",
    );
  const ids = (board: ReturnType<typeof projectBoard>) =>
    board.groups.map(({ rows }) => rows.map(({ task }) => task.id));
  expect(project("all").summary).toEqual({
    active: 7,
    today: 2,
    week: 4,
    future: 1,
    overdue: 3,
  });
  expect(ids(project("all"))).toEqual([
    ["before"],
    ["yesterday", "earlier", "later", "sunday"],
    ["next Monday", "undated"],
    ["done"],
  ]);
  expect(project("all").groups[1].rows.map(({ overdue }) => overdue)).toEqual([
    true,
    true,
    false,
    false,
  ]);
  expect(project("shared").summary).toEqual({
    active: 6,
    today: 2,
    week: 4,
    future: 0,
    overdue: 3,
  });
  expect(project("private").summary).toEqual({
    active: 1,
    today: 0,
    week: 0,
    future: 1,
    overdue: 0,
  });
  expect(ids(project("private"))).toEqual([[], [], ["next Monday"], []]);
});

it("compares instants during a repeated hour and rolls over on local Monday", () => {
  const tasks = [
    task("first 1:30", "2026-11-01T05:30:00Z"),
    task("second 1:30", "2026-11-01T06:30:00Z"),
    task("Monday", "2026-11-02T05:00:00Z"),
  ];
  const project = (now: string) =>
    projectBoard(tasks, "all", now, "America/New_York");
  const first = project("2026-11-01T05:30:00Z");
  expect(first.summary).toEqual({
    active: 3,
    today: 2,
    week: 2,
    future: 1,
    overdue: 1,
  });
  expect(first.groups[1].rows.map(({ overdue }) => overdue)).toEqual([
    true,
    false,
  ]);
  const monday = project("2026-11-02T05:00:00Z");
  expect(monday.summary).toEqual({
    active: 3,
    today: 1,
    week: 1,
    future: 0,
    overdue: 3,
  });
  expect(monday.groups.map(({ rows }) => rows.length)).toEqual([2, 1, 0, 0]);
});

it("renders the visibility control and interim actions with the date groups", () => {
  const html = renderToStaticMarkup(
    createElement(Board, {
      tasks: [task("Comprar pan", null)],
      partners: [{ uid: "a", displayName: "Ana" }],
      offline: false,
      busy: false,
      onCreate: vi.fn(),
      onEdit: vi.fn(),
      onDelete: vi.fn(),
      onComplete: vi.fn(),
    }),
  );
  expect(html).toContain("Visibilidad de tareas");
  expect(html).toContain("1 tarea activa");
  expect(html).toContain("Más adelante");
  expect(html).toContain("Sin fecha límite");
  expect(html).toContain('aria-label="Completar tarea: Comprar pan"');
  expect(html).toContain('aria-label="Editar tarea: Comprar pan"');
  expect(html).toContain('aria-label="Acciones de tarea: Comprar pan"');
});

it("shows a reopen action on completed tasks", () => {
  const html = renderToStaticMarkup(
    createElement(Board, {
      tasks: [task("Terminar", null, "completed")],
      partners: [{ uid: "a", displayName: "Ana" }],
      offline: false,
      busy: false,
      onCreate: vi.fn(),
      onEdit: vi.fn(),
      onDelete: vi.fn(),
      onComplete: vi.fn(),
    }),
  );
  expect(html).toContain('aria-label="Marcar como pendiente: Terminar"');
});
