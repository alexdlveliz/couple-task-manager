import { Temporal } from "@js-temporal/polyfill";
import { describe, expect, it } from "vitest";
import type { EventSeries } from "../../src/shared/events";
import { projectReminderTargets } from "../../src/worker/event-reminders";

const event: EventSeries = {
  id: "event",
  creatorUid: "one",
  visibility: "shared",
  title: "Evento",
  description: null,
  startLocal: "2026-03-08T10:00:00",
  timeZone: "America/New_York",
  startInstant: "2026-03-08T14:00:00Z",
  durationMs: 3600000,
  recurrence: null,
  dstPolicy: null,
  version: 1,
  createdAt: "2026-03-01T00:00:00Z",
  updatedAt: "2026-03-01T00:00:00Z",
};

describe("event reminder targets", () => {
  it("subtracts 24 elapsed hours across daylight saving time", () => {
    const targets = projectReminderTargets(
      event,
      Temporal.Instant.from("2026-03-07T00:00:00Z"),
      Temporal.Instant.from("2026-03-09T00:00:00Z"),
    );
    expect(targets.map(({ point, target }) => [point, target])).toEqual([
      ["advance", "2026-03-07T14:00:00.000Z"],
      ["start", "2026-03-08T14:00:00.000Z"],
    ]);
  });

  it("excludes targets already elapsed at creation but retains delayed eligible targets", () => {
    const from = Temporal.Instant.from("2026-03-07T00:00:00Z");
    const to = Temporal.Instant.from("2026-03-09T00:00:00Z");
    expect(
      projectReminderTargets(
        { ...event, updatedAt: "2026-03-07T15:00:00Z" },
        from,
        to,
      ).map((x) => x.point),
    ).toEqual(["start"]);
    expect(projectReminderTargets(event, from, to)).toHaveLength(2);
  });

  it("limits recurring targets to the requested horizon", () => {
    const recurring: EventSeries = {
      ...event,
      recurrence: {
        frequency: "daily",
        interval: 1,
        ending: { type: "count", count: 3 },
      },
      dstPolicy: { gap: "skip", overlap: "earlier" },
    };
    const targets = projectReminderTargets(
      recurring,
      Temporal.Instant.from("2026-03-08T14:00:00Z"),
      Temporal.Instant.from("2026-03-09T14:00:00Z"),
    );
    expect(
      targets.map((target) => [target.originalStart, target.point]),
    ).toEqual([
      ["2026-03-08T10:00:00", "start"],
      ["2026-03-09T10:00:00", "advance"],
    ]);
  });
});
