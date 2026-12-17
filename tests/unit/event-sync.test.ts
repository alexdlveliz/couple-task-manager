import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import {
  currentGeneration,
  invalidateSnapshot,
  readEventSnapshot,
  writeEventSnapshot,
} from "../../src/client/snapshot-store";
import { isEventSnapshot } from "../../src/client/event-api";

describe("event snapshot storage", () => {
  it("partitions accounts, rejects older revisions and invalidates delayed writes", async () => {
    const snapshot = {
      revision: 2,
      series: [],
      exceptions: [],
      sharedOccurrences: [],
    };
    const generation = await currentGeneration("event-test", "one");
    await writeEventSnapshot("event-test", "one", generation, snapshot);
    await writeEventSnapshot("event-test", "one", generation, {
      ...snapshot,
      revision: 1,
    });
    expect(await readEventSnapshot("event-test", "one")).toEqual(snapshot);
    expect(await readEventSnapshot("event-test", "two")).toBeNull();
    await invalidateSnapshot("event-test", "one");
    await writeEventSnapshot("event-test", "one", generation, snapshot);
    expect(await readEventSnapshot("event-test", "one")).toBeNull();
  });
  it("rejects partial mutation responses as snapshots", () => {
    expect(isEventSnapshot({ revision: 1, event: {} })).toBe(false);
  });
});

describe("event snapshot validation", () => {
  const event = {
    id: "id",
    creatorUid: "uid",
    visibility: "shared",
    title: "Cena",
    description: null,
    startLocal: "2026-12-16T18:00",
    timeZone: "America/Guatemala",
    startInstant: "2026-12-17T00:00:00Z",
    durationMs: 3600000,
    version: 1,
    createdAt: "2026-12-16T00:00:00Z",
    updatedAt: "2026-12-16T00:00:00Z",
    recurrence: null,
    dstPolicy: null,
  };
  const wrap = (entry: unknown) => ({
    revision: 1,
    series: [entry],
    exceptions: [],
    sharedOccurrences: [],
  });
  it("accepts complete events and rejects malformed persisted fields", () => {
    expect(isEventSnapshot(wrap(event))).toBe(true);
    for (const bad of [
      { id: "" },
      { creatorUid: " " },
      { title: " " },
      { version: 0 },
      { startInstant: "bad" },
      { startLocal: "2026-02-30T12:00" },
      { timeZone: "bad/zone" },
      { createdAt: "bad" },
      { durationMs: Number.MAX_SAFE_INTEGER },
    ])
      expect(isEventSnapshot(wrap({ ...event, ...bad }))).toBe(false);
  });
  it("accepts validated recurring snapshots and rejects malformed policies", () => {
    const recurring = {
      ...event,
      recurrence: {
        frequency: "weekly",
        interval: 1,
        weekdays: [3, 5],
        ending: { type: "count", count: 4 },
      },
      dstPolicy: { gap: "skip", overlap: "later" },
    };
    expect(isEventSnapshot(wrap(recurring))).toBe(true);
    expect(isEventSnapshot(wrap({ ...recurring, dstPolicy: null }))).toBe(
      false,
    );
    expect(
      isEventSnapshot(
        wrap({
          ...recurring,
          recurrence: { ...recurring.recurrence, weekdays: [5] },
        }),
      ),
    ).toBe(false);
  });
});
