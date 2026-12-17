import { describe, expect, it } from "vitest";
import { parseEventRecurrence } from "../../src/shared/event-recurrence-validation";

const policy = { gap: "skip", overlap: "earlier" };
const weekly = {
  frequency: "weekly",
  interval: 1,
  weekdays: [3, 5],
  ending: { type: "never" },
};

describe("recurrence validation", () => {
  it("accepts a weekly rule including the initial weekday", () => {
    expect(parseEventRecurrence(weekly, policy, "2026-12-16T18:00")).toEqual({
      recurrence: weekly,
      dstPolicy: policy,
    });
  });
  it.each([
    { ...weekly, interval: 0 },
    { ...weekly, weekdays: [5, 3] },
    { ...weekly, weekdays: [3, 3] },
    { ...weekly, weekdays: [5] },
    { ...weekly, ending: { type: "count", count: 0 } },
    { ...weekly, ending: { type: "until", untilDate: "2026-12-15" } },
  ])("rejects invalid recurrence rules", (rule) => {
    expect(() =>
      parseEventRecurrence(rule, policy, "2026-12-16T18:00"),
    ).toThrow();
  });
  it("requires explicit standing DST choices", () => {
    expect(() =>
      parseEventRecurrence(weekly, null, "2026-12-16T18:00"),
    ).toThrow();
  });
  it.each(["daily", "monthly", "yearly"])(
    "accepts %s rules with an inclusive end date",
    (frequency) => {
      const rule = {
        frequency,
        interval: 2,
        ending: { type: "until", untilDate: "2026-12-16" },
      };
      expect(parseEventRecurrence(rule, policy, "2026-12-16T18:00")).toEqual({
        recurrence: rule,
        dstPolicy: policy,
      });
    },
  );
  it.each([
    { ...weekly, interval: 1.5 },
    { ...weekly, interval: Number.MAX_SAFE_INTEGER + 1 },
    { ...weekly, weekdays: [] },
    { ...weekly, weekdays: [0, 3] },
    { ...weekly, weekdays: [3, 8] },
    { ...weekly, ending: { type: "until", untilDate: "2026-02-30" } },
    { ...weekly, ending: { type: "count", count: 1.5 } },
    { ...weekly, ending: { type: "never", count: 3 } },
    { ...weekly, unexpected: true },
  ])("rejects malformed rule fields", (rule) => {
    expect(() =>
      parseEventRecurrence(rule, policy, "2026-12-16T18:00"),
    ).toThrow();
  });
  it("rejects weekdays on nonweekly rules and unknown DST policies", () => {
    expect(() =>
      parseEventRecurrence(
        { ...weekly, frequency: "daily" },
        policy,
        "2026-12-16T18:00",
      ),
    ).toThrow();
    expect(() =>
      parseEventRecurrence(
        weekly,
        { gap: "skip", overlap: "earlier", extra: true },
        "2026-12-16T18:00",
      ),
    ).toThrow();
  });
  it("rejects a non-string frequency even when it can be stringified", () => {
    expect(() =>
      parseEventRecurrence(
        { ...weekly, frequency: { toString: () => "weekly" } },
        policy,
        "2026-12-16T18:00",
      ),
    ).toThrow();
  });
});
