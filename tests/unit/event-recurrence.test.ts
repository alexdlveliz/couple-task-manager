import { describe, expect, it } from "vitest";
import { Temporal } from "@js-temporal/polyfill";
import { projectEvent } from "../../src/shared/event-recurrence";
import type { EventSeries } from "../../src/shared/events";

const base: EventSeries = {
  id: "1",
  creatorUid: "a",
  title: "Evento",
  visibility: "shared",
  description: null,
  startLocal: "2024-01-31T09:00",
  timeZone: "UTC",
  startInstant: "2024-01-31T09:00:00Z",
  durationMs: 3600000,
  recurrence: null,
  dstPolicy: null,
  version: 1,
  createdAt: "2024-01-01T00:00:00Z",
  updatedAt: "2024-01-01T00:00:00Z",
};
const range = (event: EventSeries, from: string, to: string) =>
  projectEvent(
    event,
    Temporal.Instant.from(from),
    Temporal.Instant.from(to),
  ).map((e) => e.startInstant);
const policy = { gap: "skip" as const, overlap: "earlier" as const };

describe("event recurrence projection", () => {
  it("keeps UTC times fixed while viewers see their own DST changes", () => {
    const event: EventSeries = {
      ...base,
      startLocal: "2026-03-01T15:00:00",
      startInstant: "2026-03-01T15:00:00Z",
      recurrence: {
        frequency: "weekly",
        interval: 1,
        weekdays: [7],
        ending: { type: "count", count: 2 },
      },
      dstPolicy: { gap: "forward", overlap: "earlier" },
    };
    const instants = range(event, "2026-03-01T00:00Z", "2026-03-10T00:00Z");
    expect(instants).toEqual(["2026-03-01T15:00:00Z", "2026-03-08T15:00:00Z"]);
    expect(
      instants.map(
        (instant) =>
          Temporal.Instant.from(instant).toZonedDateTimeISO("America/Guatemala")
            .hour,
      ),
    ).toEqual([9, 9]);
    expect(
      instants.map(
        (instant) =>
          Temporal.Instant.from(instant).toZonedDateTimeISO("America/New_York")
            .hour,
      ),
    ).toEqual([10, 11]);
  });
  it("skips missing monthly anchor dates without consuming count", () => {
    const event = {
      ...base,
      recurrence: {
        frequency: "monthly" as const,
        interval: 1,
        ending: { type: "count" as const, count: 3 },
      },
      dstPolicy: policy,
    };
    expect(range(event, "2024-01-01T00:00Z", "2024-07-01T00:00Z")).toEqual([
      "2024-01-31T09:00:00Z",
      "2024-03-31T09:00:00Z",
      "2024-05-31T09:00:00Z",
    ]);
  });
  it("anchors multiple weekly weekdays to Monday and includes the end date", () => {
    const event = {
      ...base,
      recurrence: {
        frequency: "weekly" as const,
        interval: 2,
        weekdays: [1, 3, 5],
        ending: { type: "until" as const, untilDate: "2024-02-12" },
      },
      dstPolicy: policy,
    };
    expect(range(event, "2024-01-01T00:00Z", "2024-03-01T00:00Z")).toEqual([
      "2024-01-31T09:00:00Z",
      "2024-02-02T09:00:00Z",
      "2024-02-12T09:00:00Z",
    ]);
  });
  it("skips DST gaps without consuming count and keeps elapsed duration", () => {
    const event = {
      ...base,
      startLocal: "2024-03-09T02:30",
      startInstant: "2024-03-09T07:30:00Z",
      timeZone: "America/New_York",
      recurrence: {
        frequency: "daily" as const,
        interval: 1,
        ending: { type: "count" as const, count: 2 },
      },
      dstPolicy: policy,
    };
    expect(range(event, "2024-03-09T00:00Z", "2024-03-13T00:00Z")).toEqual([
      "2024-03-09T07:30:00Z",
      "2024-03-11T06:30:00Z",
    ]);
  });
  it("seeks a far-future counted daily series", () => {
    const event: EventSeries = {
      ...base,
      startLocal: "1900-01-01T09:00",
      startInstant: "1900-01-01T09:00:00Z",
      recurrence: {
        frequency: "daily",
        interval: 1,
        ending: { type: "count", count: 300000 },
      },
      dstPolicy: policy,
    };
    expect(range(event, "2500-01-01T00:00Z", "2500-01-03T00:00Z")).toEqual([
      "2500-01-01T09:00:00Z",
      "2500-01-02T09:00:00Z",
    ]);
  }, 3000);
  it("counts skipped DST gaps before a sought range", () => {
    const event: EventSeries = {
      ...base,
      startLocal: "2024-03-09T02:30",
      startInstant: "2024-03-09T07:30:00Z",
      timeZone: "America/New_York",
      recurrence: {
        frequency: "daily",
        interval: 1,
        ending: { type: "count", count: 10 },
      },
      dstPolicy: policy,
    };
    expect(range(event, "2024-03-17T00:00Z", "2024-03-21T00:00Z")).toEqual([
      "2024-03-17T06:30:00Z",
      "2024-03-18T06:30:00Z",
      "2024-03-19T06:30:00Z",
    ]);
  });
  it("does not skip the initial gap when the creator resolved it explicitly", () => {
    const event: EventSeries = {
      ...base,
      startLocal: "2024-03-10T02:30",
      startInstant: "2024-03-10T06:30:00Z",
      timeZone: "America/New_York",
      recurrence: {
        frequency: "daily",
        interval: 1,
        ending: { type: "count", count: 5 },
      },
      dstPolicy: policy,
    };
    expect(range(event, "2024-03-15T00:00Z", "2024-03-16T00:00Z")).toEqual([]);
  });
  it("uses the selected overlap instant and moves gaps forward when chosen", () => {
    const daily: EventSeries = {
      ...base,
      startLocal: "2024-11-02T01:30",
      startInstant: "2024-11-02T05:30:00Z",
      timeZone: "America/New_York",
      recurrence: {
        frequency: "daily",
        interval: 1,
        ending: { type: "count", count: 2 },
      },
      dstPolicy: { gap: "forward", overlap: "later" },
    };
    expect(range(daily, "2024-11-03T00:00Z", "2024-11-04T00:00Z")).toEqual([
      "2024-11-03T06:30:00Z",
    ]);
    const gap = {
      ...daily,
      startLocal: "2024-03-09T02:30",
      startInstant: "2024-03-09T07:30:00Z",
    };
    expect(range(gap, "2024-03-10T00:00Z", "2024-03-11T00:00Z")).toEqual([
      "2024-03-10T07:30:00Z",
    ]);
  });
  it("keeps the leap-day yearly anchor and counts only valid years", () => {
    const event: EventSeries = {
      ...base,
      startLocal: "2024-02-29T09:00",
      startInstant: "2024-02-29T09:00:00Z",
      recurrence: {
        frequency: "yearly",
        interval: 1,
        ending: { type: "count", count: 3 },
      },
      dstPolicy: policy,
    };
    expect(range(event, "2028-01-01T00:00Z", "2040-01-01T00:00Z")).toEqual([
      "2028-02-29T09:00:00Z",
      "2032-02-29T09:00:00Z",
    ]);
  });
  it("includes a long occurrence overlapping the requested range", () => {
    const event = {
      ...base,
      durationMs: 26 * 3600000,
      recurrence: {
        frequency: "daily" as const,
        interval: 2,
        ending: { type: "count" as const, count: 2 },
      },
      dstPolicy: policy,
    };
    expect(range(event, "2024-02-01T00:00Z", "2024-02-01T12:00Z")).toEqual([
      "2024-01-31T09:00:00Z",
    ]);
  });
  it.each([
    { frequency: "daily" as const, interval: 3 },
    { frequency: "weekly" as const, interval: 2, weekdays: [1, 3, 5] },
    { frequency: "monthly" as const, interval: 1 },
    { frequency: "yearly" as const, interval: 1 },
  ])("matches full projection when seeking a $frequency series", (rule) => {
    const event: EventSeries = {
      ...base,
      startLocal: "2020-01-01T02:30",
      startInstant: "2020-01-01T07:30:00Z",
      timeZone: "America/New_York",
      recurrence: { ...rule, ending: { type: "count", count: 1000 } },
      dstPolicy: policy,
    };
    const full = range(event, "2020-01-01T00:00Z", "2031-01-01T00:00Z");
    const late = range(event, "2028-01-01T00:00Z", "2031-01-01T00:00Z");
    expect(late).toEqual(
      full.filter((instant) => instant >= "2028-01-01T00:00:00Z"),
    );
    expect(range(event, "2023-01-01T00:00Z", "2024-01-01T00:00Z")).toEqual(
      full.filter(
        (instant) =>
          instant >= "2023-01-01T00:00:00Z" && instant < "2024-01-01T00:00:00Z",
      ),
    );
  });
});
