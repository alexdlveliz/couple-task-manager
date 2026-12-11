import { expect, it } from "vitest";
import { Temporal } from "@js-temporal/polyfill";
import {
  monthForInstant,
  moveMonth,
  projectCalendarMonth,
  type CalendarMonthProjection,
} from "../../src/client/calendar-view";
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

const idsOn = (projection: CalendarMonthProjection, date: string) =>
  projection.days
    .find((day) => day.date.toString() === date)
    ?.entries.map((entry) => entry.task.id) ?? [];

const project = (
  tasks: Task[],
  filter: "all" | Task["visibility"],
  month: string,
  zone: string,
) =>
  projectCalendarMonth(
    tasks,
    filter,
    Temporal.PlainYearMonth.from(month),
    zone,
  );

it("lays out Monday-first weeks across a leap February", () => {
  const projection = project([], "all", "2028-02", "UTC");
  expect(projection.weeks).toHaveLength(5);
  expect(projection.weeks[0].map((day) => day.date.toString())).toEqual([
    "2028-01-31",
    "2028-02-01",
    "2028-02-02",
    "2028-02-03",
    "2028-02-04",
    "2028-02-05",
    "2028-02-06",
  ]);
  expect(projection.weeks[0].map((day) => day.inMonth)).toEqual([
    false,
    true,
    true,
    true,
    true,
    true,
    true,
  ]);
  expect(projection.days).toHaveLength(29);
  expect(projection.days.at(-1)?.date.toString()).toBe("2028-02-29");
  expect(projection.entryCount).toBe(0);
});

it("rolls from December into January in the board time zone", () => {
  const month = monthForInstant("2027-01-01T03:00:00Z", "America/Guatemala");
  expect(month.toString()).toBe("2026-12");
  expect(moveMonth(month, 1).toString()).toBe("2027-01");
  expect(moveMonth(moveMonth(month, 1), -13).toString()).toBe("2025-12");

  const december = project([], "all", "2026-12", "UTC");
  expect(december.weeks[0].map((day) => day.date.toString())).toEqual([
    "2026-11-30",
    "2026-12-01",
    "2026-12-02",
    "2026-12-03",
    "2026-12-04",
    "2026-12-05",
    "2026-12-06",
  ]);
  expect(december.weeks.at(-1)?.at(-1)?.date.toString()).toBe("2027-01-03");
});

it("assigns deadlines to the local board date around midnight", () => {
  const tasks = [
    task("late", "2026-12-11T05:30:00Z"),
    task("early", "2026-12-11T06:30:00Z"),
  ];
  const local = project(tasks, "all", "2026-12", "America/Guatemala");
  expect(idsOn(local, "2026-12-10")).toEqual(["late"]);
  expect(idsOn(local, "2026-12-11")).toEqual(["early"]);

  const utc = project(tasks, "all", "2026-12", "UTC");
  expect(idsOn(utc, "2026-12-11")).toEqual(["late", "early"]);
});

it("orders same-day entries by exact deadline instant then task ID", () => {
  const tasks = [
    task("b", "2026-12-10T15:00:00Z"),
    task("later", "2026-12-10T18:00:00Z"),
    task("a", "2026-12-10T15:00:00Z"),
    task("earlier", "2026-12-10T14:00:00Z"),
  ];
  const projection = project(tasks, "all", "2026-12", "UTC");
  expect(idsOn(projection, "2026-12-10")).toEqual([
    "earlier",
    "a",
    "b",
    "later",
  ]);
});

it("applies the shared visibility filter to calendar entries", () => {
  const tasks = [
    task("shared", "2026-12-10T15:00:00Z"),
    task("private", "2026-12-10T16:00:00Z", "todo", "private"),
  ];
  expect(idsOn(project(tasks, "all", "2026-12", "UTC"), "2026-12-10")).toEqual([
    "shared",
    "private",
  ]);
  expect(
    idsOn(project(tasks, "shared", "2026-12", "UTC"), "2026-12-10"),
  ).toEqual(["shared"]);
  expect(
    idsOn(project(tasks, "private", "2026-12", "UTC"), "2026-12-10"),
  ).toEqual(["private"]);
  expect(project(tasks, "private", "2026-12", "UTC").entryCount).toBe(1);
});

it("includes overdue and completed dated tasks and excludes undated or other months", () => {
  const tasks = [
    task("overdue", "2026-12-01T15:00:00Z"),
    task("completed", "2026-12-10T15:00:00Z", "completed"),
    task("undated", null),
    task("next month", "2027-01-10T15:00:00Z"),
  ];
  const projection = project(tasks, "all", "2026-12", "UTC");
  expect(projection.entryCount).toBe(2);
  expect(idsOn(projection, "2026-12-01")).toEqual(["overdue"]);
  expect(idsOn(projection, "2026-12-10")).toEqual(["completed"]);
  expect(
    projection.days.flatMap((day) => day.entries.map((entry) => entry.task.id)),
  ).toEqual(["overdue", "completed"]);
  expect(
    projection.days
      .flatMap((day) => day.entries)
      .find((entry) => entry.task.id === "completed")?.task.status,
  ).toBe("completed");
});
