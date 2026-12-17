export type EventVisibility = "shared" | "private";

export type RecurrenceEnding =
  | { type: "never" }
  | { type: "until"; untilDate: string }
  | { type: "count"; count: number };

export interface EventRecurrence {
  frequency: "daily" | "weekly" | "monthly" | "yearly";
  interval: number;
  weekdays?: number[];
  ending: RecurrenceEnding;
}

export interface EventDstPolicy {
  gap: "skip" | "forward";
  overlap: "earlier" | "later";
}

export interface EventFields {
  visibility: EventVisibility;
  title: string;
  description: string | null;
  startLocal: string;
  timeZone: string;
  startInstant: string;
  durationMs: number;
  recurrence: EventRecurrence | null;
  dstPolicy: EventDstPolicy | null;
}

export interface EventSeries extends EventFields {
  id: string;
  creatorUid: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface EventOccurrence extends EventFields {
  seriesId: string;
  originalStart: string;
  creatorUid: string;
  version: number;
}

export type EventException =
  | { seriesId: string; originalStart: string; type: "suppression" }
  | {
      seriesId: string;
      originalStart: string;
      type: "override";
      occurrence: EventOccurrence;
    };

export interface EventSnapshot {
  revision: number;
  series: EventSeries[];
  exceptions: EventException[];
  sharedOccurrences: EventOccurrence[];
}

export interface EventApiError {
  code: string;
  message: string;
  fields?: Record<string, string>;
}
