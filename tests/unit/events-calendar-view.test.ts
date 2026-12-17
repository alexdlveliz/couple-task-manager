import { Temporal } from "@js-temporal/polyfill";
import { describe, expect, it } from "vitest";
import type { EventSeries } from "../../src/shared/events";
import { eventsForDay } from "../../src/client/events-calendar-view";

const event: EventSeries = {
  id: "a",
  creatorUid: "a",
  visibility: "shared",
  title: "Viaje",
  description: null,
  startLocal: "2026-12-16T23:00",
  timeZone: "UTC",
  startInstant: "2026-12-16T23:00:00Z",
  durationMs: 90000000,
  recurrence: null,
  dstPolicy: null,
  version: 1,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};
describe("event calendar placement", () => {
  it("includes each overlapping day and excludes an exact midnight end", () => {
    expect(
      eventsForDay([event], Temporal.PlainDate.from("2026-12-16"), "UTC"),
    ).toHaveLength(1);
    expect(
      eventsForDay([event], Temporal.PlainDate.from("2026-12-17"), "UTC"),
    ).toHaveLength(1);
    expect(
      eventsForDay([event], Temporal.PlainDate.from("2026-12-18"), "UTC"),
    ).toHaveLength(0);
  });
  it("uses the viewer calendar zone for date intersections", () => {
    expect(
      eventsForDay(
        [event],
        Temporal.PlainDate.from("2026-12-15"),
        "Pacific/Honolulu",
      ),
    ).toHaveLength(0);
    expect(
      eventsForDay(
        [event],
        Temporal.PlainDate.from("2026-12-16"),
        "Pacific/Honolulu",
      ),
    ).toHaveLength(1);
  });
});
