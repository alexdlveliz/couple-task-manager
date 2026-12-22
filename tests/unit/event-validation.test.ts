import { describe, expect, it } from "vitest";
import { parseCreateEvent } from "../../src/shared/event-validation";

it("accepts a valid recurrence and stores UTC policy", () => {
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
    dstPolicy: { gap: "forward", overlap: "earlier" },
  });
  expect(parseCreateEvent({ ...recurring, dstPolicy: null }).timeZone).toBe(
    "UTC",
  );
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
  it("accepts whole-minute elapsed durations and rejects invalid or conflicting values", () => {
    const base = {
      title: input.title,
      visibility: input.visibility,
      startLocal: input.startLocal,
      timeZone: input.timeZone,
    };
    for (const durationMs of [60000, 5400000, 90000000])
      expect(parseCreateEvent({ ...base, durationMs }).durationMs).toBe(
        durationMs,
      );
    for (const durationMs of [0, -60000, 1, Number.MAX_SAFE_INTEGER])
      expect(() => parseCreateEvent({ ...base, durationMs })).toThrow();
    expect(() => parseCreateEvent({ ...input, durationMs: 60000 })).toThrow();
  });
  it("keeps elapsed duration when the start crosses a daylight-saving transition", () => {
    const event = parseCreateEvent({
      title: "Cambio",
      visibility: "shared",
      startLocal: "2026-03-08T01:30",
      timeZone: "America/New_York",
      durationMs: 7200000,
    });
    expect(event.startInstant).toBe("2026-03-08T06:30:00Z");
    expect(event.durationMs).toBe(7200000);
  });
  it("shifts weekly days and the inclusive ending across UTC midnight", () => {
    expect(
      parseCreateEvent({
        ...input,
        recurrence: {
          frequency: "weekly",
          interval: 1,
          weekdays: [3, 5],
          ending: { type: "until", untilDate: "2026-12-30" },
        },
      }),
    ).toMatchObject({
      timeZone: "UTC",
      startLocal: "2026-12-17T00:00:00",
      recurrence: {
        weekdays: [4, 6],
        ending: { type: "until", untilDate: "2026-12-31" },
      },
    });
  });
  it("derives elapsed duration from local dates and the zone", () => {
    expect(parseCreateEvent(input)).toMatchObject({
      title: "Cena",
      startInstant: "2026-12-17T00:00:00Z",
      startLocal: "2026-12-17T00:00:00",
      timeZone: "UTC",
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
  it("uses the earlier instant for ambiguous local times", () => {
    const overlap = {
      ...input,
      timeZone: "America/New_York",
      startLocal: "2026-11-01T01:30",
      endLocal: "2026-11-01T03:00",
    };
    expect(parseCreateEvent(overlap).startInstant).toBe("2026-11-01T05:30:00Z");
    expect(
      parseCreateEvent({ ...overlap, startResolution: "later" }).startInstant,
    ).toBe("2026-11-01T06:30:00Z");
  });
  it("moves nonexistent local times forward", () => {
    const gap = {
      ...input,
      timeZone: "America/New_York",
      startLocal: "2026-03-08T02:30",
      endLocal: "2026-03-08T04:00",
    };
    expect(parseCreateEvent(gap).startInstant).toBe("2026-03-08T07:30:00Z");
    expect(
      parseCreateEvent({ ...gap, startResolution: "later" }).startInstant,
    ).toBe("2026-03-08T07:30:00Z");
  });
});
