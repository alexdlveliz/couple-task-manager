import { describe, expect, it } from "vitest";
import { Temporal } from "@js-temporal/polyfill";
import { projectEventSnapshot } from "../../src/shared/event-recurrence";
import type {
  EventOccurrence,
  EventSeries,
  EventSnapshot,
} from "../../src/shared/events";

const series: EventSeries = {
  id: "series",
  creatorUid: "a",
  visibility: "shared",
  title: "Plan",
  description: null,
  startLocal: "2026-01-01T09:00",
  timeZone: "UTC",
  startInstant: "2026-01-01T09:00:00Z",
  durationMs: 3600000,
  recurrence: {
    frequency: "daily",
    interval: 1,
    ending: { type: "count", count: 3 },
  },
  dstPolicy: { gap: "skip", overlap: "earlier" },
  version: 1,
  createdAt: "2025-12-01T00:00:00Z",
  updatedAt: "2025-12-01T00:00:00Z",
};
const moved: EventOccurrence = {
  ...series,
  seriesId: series.id,
  originalStart: "2026-01-01T09:00:00",
  startLocal: "2026-01-04T09:00",
  startInstant: "2026-01-04T09:00:00Z",
};
const snapshot: EventSnapshot = {
  revision: 1,
  series: [series],
  sharedOccurrences: [],
  exceptions: [
    {
      seriesId: series.id,
      originalStart: moved.originalStart,
      type: "override",
      occurrence: moved,
    },
    {
      seriesId: series.id,
      originalStart: "2026-01-02T09:00",
      type: "suppression",
    },
  ],
};
const project = (from: string, to: string) =>
  projectEventSnapshot(
    snapshot,
    Temporal.Instant.from(from),
    Temporal.Instant.from(to),
  );

describe("exception projection", () => {
  it("suppresses a moved original and a cancellation while preserving other occurrences", () => {
    expect(
      project("2026-01-01T00:00Z", "2026-01-04T00:00Z").map(
        (e) => e.startLocal,
      ),
    ).toEqual(["2026-01-03T09:00:00"]);
  });
  it("includes an override moved into the range with its original identity", () => {
    expect(project("2026-01-04T09:30Z", "2026-01-05T00:00Z")).toEqual([moved]);
  });
});
