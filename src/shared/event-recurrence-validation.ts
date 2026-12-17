import { Temporal } from "@js-temporal/polyfill";
import type {
  EventDstPolicy,
  EventRecurrence,
  RecurrenceEnding,
} from "./events";
import { EventValidationError } from "./event-validation";

const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const positive = (v: unknown): v is number =>
  Number.isSafeInteger(v) && (v as number) > 0;
const keys = (v: Record<string, unknown>, allowed: string[]) =>
  Object.keys(v).every((key) => allowed.includes(key));

export function parseEventRecurrence(
  input: unknown,
  policy: unknown,
  startLocal: string,
): { recurrence: EventRecurrence; dstPolicy: EventDstPolicy } {
  const invalid = (): never => {
    throw new EventValidationError({
      recurrence: "Revisa la repetición y las opciones de horario.",
    });
  };
  if (
    !record(input) ||
    !keys(input, ["frequency", "interval", "weekdays", "ending"]) ||
    typeof input.frequency !== "string" ||
    !["daily", "weekly", "monthly", "yearly"].includes(input.frequency) ||
    !positive(input.interval) ||
    !record(policy) ||
    !keys(policy, ["gap", "overlap"]) ||
    (policy.gap !== "skip" && policy.gap !== "forward") ||
    (policy.overlap !== "earlier" && policy.overlap !== "later") ||
    !record(input.ending)
  )
    return invalid();
  let start: Temporal.PlainDate;
  try {
    start = Temporal.PlainDateTime.from(startLocal).toPlainDate();
  } catch {
    return invalid();
  }
  let ending: RecurrenceEnding;
  if (input.ending.type === "never" && keys(input.ending, ["type"]))
    ending = { type: "never" };
  else if (
    input.ending.type === "count" &&
    keys(input.ending, ["type", "count"]) &&
    positive(input.ending.count)
  )
    ending = { type: "count", count: input.ending.count };
  else if (
    input.ending.type === "until" &&
    keys(input.ending, ["type", "untilDate"]) &&
    typeof input.ending.untilDate === "string"
  ) {
    try {
      if (
        !/^\d{4}-\d\d-\d\d$/.test(input.ending.untilDate) ||
        Temporal.PlainDate.compare(input.ending.untilDate, start) < 0
      )
        return invalid();
      ending = { type: "until", untilDate: input.ending.untilDate };
    } catch {
      return invalid();
    }
  } else return invalid();
  let weekdays: number[] | undefined;
  if (input.frequency === "weekly") {
    if (
      !Array.isArray(input.weekdays) ||
      input.weekdays.length === 0 ||
      !input.weekdays.every(
        (day: unknown, index: number, days: unknown[]) =>
          typeof day === "number" &&
          Number.isInteger(day) &&
          day >= 1 &&
          day <= 7 &&
          (index === 0 || day > (days[index - 1] as number)),
      ) ||
      !input.weekdays.includes(start.dayOfWeek)
    )
      return invalid();
    weekdays = input.weekdays as number[];
  } else if (input.weekdays !== undefined) return invalid();
  return {
    recurrence: {
      frequency: input.frequency as EventRecurrence["frequency"],
      interval: input.interval,
      ...(weekdays ? { weekdays } : {}),
      ending,
    },
    dstPolicy: { gap: policy.gap, overlap: policy.overlap },
  };
}
