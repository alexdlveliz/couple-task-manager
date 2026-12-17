import { describe, expect, it } from "vitest";
import { parseCreateEvent } from "../../src/shared/event-validation";

it("accepts a valid recurrence and requires its standing DST choices", () => {
  const recurring = {
    title: "Cena",
    visibility: "shared",
    startLocal: "2026-12-16T18:00",
    endLocal: "2026-12-16T19:00",
    timeZone: "UTC",
    recurrence: {
      frequency: "weekly",
      interval: 2,
      weekdays: [3, 5],
      ending: { type: "count", count: 4 },
    },
    dstPolicy: { gap: "skip", overlap: "later" },
  };
  expect(parseCreateEvent(recurring)).toMatchObject({
    recurrence: recurring.recurrence,
    dstPolicy: recurring.dstPolicy,
  });
  expect(() => parseCreateEvent({ ...recurring, dstPolicy: null })).toThrow();
  expect(() => parseCreateEvent({ ...recurring, recurrence: null })).toThrow();
});

const input = {
  title: " Cena ",
  description: "En casa",
  visibility: "shared",
  startLocal: "2026-12-16T18:00",
  endLocal: "2026-12-16T19:30",
  timeZone: "America/Guatemala",
};

describe("event validation", () => {
  it("derives elapsed duration from local dates and the zone", () => {
    expect(parseCreateEvent(input)).toMatchObject({
      title: "Cena",
      startInstant: "2026-12-17T00:00:00Z",
      durationMs: 5400000,
      recurrence: null,
    });
  });
  it.each([
    { title: " " },
    { timeZone: "Not/AZone" },
    { endLocal: "2026-12-16T17:00" },
    { creatorUid: "untrusted" },
    { startLocal: "2026-02-30T18:00" },
  ])("rejects invalid or untrusted fields", (changes) => {
    expect(() => parseCreateEvent({ ...input, ...changes })).toThrow();
  });
  it("requires an explicit resolution for ambiguous local times", () => {
    const overlap = {
      ...input,
      timeZone: "America/New_York",
      startLocal: "2026-11-01T01:30",
      endLocal: "2026-11-01T03:00",
    };
    expect(() => parseCreateEvent(overlap)).toThrow();
    expect(
      parseCreateEvent({ ...overlap, startResolution: "later" }).startInstant,
    ).toBe("2026-11-01T06:30:00Z");
  });
  it("requires an explicit resolution for a nonexistent local time", () => {
    const gap = {
      ...input,
      timeZone: "America/New_York",
      startLocal: "2026-03-08T02:30",
      endLocal: "2026-03-08T04:00",
    };
    expect(() => parseCreateEvent(gap)).toThrow();
    expect(
      parseCreateEvent({ ...gap, startResolution: "later" }).startInstant,
    ).toBe("2026-03-08T07:30:00Z");
  });
});
