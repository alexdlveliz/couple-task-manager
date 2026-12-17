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
