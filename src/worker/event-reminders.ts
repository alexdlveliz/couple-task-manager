import { Temporal } from "@js-temporal/polyfill";
import { projectEvent } from "../shared/event-recurrence";
import type { EventSeries } from "../shared/events";

export interface ReminderTarget {
  seriesId: string;
  version: number;
  originalStart: string;
  point: "advance" | "start";
  target: string;
}

/** Calculate eligible targets in a half-open target-time window. */
export function projectReminderTargets(
  event: EventSeries,
  from: Temporal.Instant,
  to: Temporal.Instant,
): ReminderTarget[] {
  if (Temporal.Instant.compare(from, to) >= 0) return [];
  const cutoff = Temporal.Instant.from(event.updatedAt);
  const occurrences = projectEvent(
    { ...event, durationMs: 1 },
    from,
    to.add({ hours: 24 }),
  );
  return occurrences.flatMap((occurrence) => {
    const start = Temporal.Instant.from(occurrence.startInstant);
    return (
      [
        ["advance", start.subtract({ hours: 24 })],
        ["start", start],
      ] as const
    )
      .filter(
        ([, target]) =>
          Temporal.Instant.compare(target, cutoff) > 0 &&
          Temporal.Instant.compare(target, from) >= 0 &&
          Temporal.Instant.compare(target, to) < 0,
      )
      .map(([point, target]) => ({
        seriesId: event.id,
        version: event.version,
        originalStart: occurrence.startLocal,
        point,
        target: new Date(target.epochMilliseconds).toISOString(),
      }));
  });
}

type SeriesRow = Omit<EventSeries, "recurrence" | "dstPolicy"> & {
  recurrence: string | null;
  dstPolicy: string | null;
  projectedUntil: string;
};

/** Move a bounded number of series through a bounded rolling target window. */
export async function generateEventReminders(
  db: D1Database,
  now: Date,
  limit = 20,
): Promise<void> {
  const horizon = new Date(now.getTime() + 86400000).toISOString();
  const rows = await db
    .prepare(
      `SELECT e.id,e.creator_uid AS creatorUid,e.visibility,e.title,e.description,
    e.start_local AS startLocal,e.time_zone AS timeZone,e.start_instant AS startInstant,
    e.duration_ms AS durationMs,e.recurrence,e.dst_policy AS dstPolicy,e.version,
    e.created_at AS createdAt,e.updated_at AS updatedAt,c.projected_until AS projectedUntil
    FROM event_reminder_cursors c JOIN event_series e ON e.id=c.series_id AND e.version=c.series_version
    WHERE c.projected_until<? ORDER BY c.projected_until,c.series_id LIMIT ?`,
    )
    .bind(horizon, Math.max(1, Math.min(100, Math.floor(limit))))
    .all<SeriesRow>();
  for (const row of rows.results) {
    const event: EventSeries = {
      ...row,
      recurrence:
        row.recurrence === null
          ? null
          : (JSON.parse(row.recurrence) as EventSeries["recurrence"]),
      dstPolicy:
        row.dstPolicy === null
          ? null
          : (JSON.parse(row.dstPolicy) as EventSeries["dstPolicy"]),
    };
    const cursor = Temporal.Instant.from(row.projectedUntil);
    const retentionStart = Temporal.Instant.fromEpochMilliseconds(
      now.getTime() - 86400000,
    );
    const from =
      Temporal.Instant.compare(cursor, retentionStart) < 0
        ? retentionStart
        : cursor;
    const targetEnd = Temporal.Instant.from(horizon);
    // Limit outage recovery to one day of targets per pass.
    const end =
      Temporal.Instant.compare(from.add({ hours: 24 }), targetEnd) < 0
        ? from.add({ hours: 24 })
        : targetEnd;
    const statements: D1PreparedStatement[] = [];
    for (const target of projectReminderTargets(event, from, end)) {
      statements.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO event_reminder_jobs
        (id,series_id,series_version,original_start,point,recipient_uid,target_at,generated_at)
        SELECT lower(hex(randomblob(16))),e.id,e.version,?,?,p.uid,?,? FROM event_series e
        JOIN partners p ON p.enabled=1 AND (e.visibility='shared' OR p.uid=e.creator_uid)
        WHERE e.id=? AND e.version=? AND NOT EXISTS
          (SELECT 1 FROM event_exceptions x WHERE x.series_id=e.id AND x.original_start=?)`,
          )
          .bind(
            target.originalStart,
            target.point,
            target.target,
            now.toISOString(),
            event.id,
            event.version,
            target.originalStart,
          ),
      );
    }
    statements.push(
      db
        .prepare(
          `UPDATE event_reminder_cursors SET projected_until=?
      WHERE series_id=? AND series_version=? AND projected_until=?`,
        )
        .bind(
          new Date(end.epochMilliseconds).toISOString(),
          event.id,
          event.version,
          row.projectedUntil,
        ),
    );
    await db.batch(statements);
  }
}

export async function fanOutEventReminders(
  db: D1Database,
  now: Date,
  limit = 20,
): Promise<void> {
  const instant = now.toISOString();
  const rows = await db
    .prepare(
      `SELECT id FROM event_reminder_jobs
    WHERE fanned_out_at IS NULL AND target_at<=? ORDER BY target_at,id LIMIT ?`,
    )
    .bind(instant, Math.max(1, Math.min(100, Math.floor(limit))))
    .all<{ id: string }>();
  for (const row of rows.results) {
    await db.batch([
      db
        .prepare(
          `INSERT OR IGNORE INTO event_reminder_deliveries(job_id,registration_id,next_attempt_at)
        SELECT j.id,r.id,? FROM event_reminder_jobs j JOIN event_series e ON e.id=j.series_id AND e.version=j.series_version
        LEFT JOIN event_exceptions x ON x.series_id=e.id AND x.original_start=j.original_start
        JOIN partners p ON p.uid=j.recipient_uid AND p.enabled=1 AND (CASE WHEN x.state='override' THEN json_extract(x.override_data,'$.visibility') ELSE e.visibility END='shared' OR e.creator_uid=p.uid)
        JOIN notification_registrations r ON r.partner_uid=p.uid AND r.active=1 AND (r.expiration_time IS NULL OR r.expiration_time>?)
        WHERE j.id=? AND j.fanned_out_at IS NULL AND j.target_at>?
        AND (x.state IS NULL OR (x.state='override' AND abs((julianday(j.target_at)-julianday(x.effective_start_instant))*86400 + CASE WHEN j.point='advance' THEN 86400 ELSE 0 END)<0.01))`,
        )
        .bind(
          instant,
          now.getTime(),
          row.id,
          new Date(now.getTime() - 86400000).toISOString(),
        ),
      db
        .prepare(
          "UPDATE event_reminder_jobs SET fanned_out_at=? WHERE id=? AND fanned_out_at IS NULL",
        )
        .bind(instant, row.id),
    ]);
  }
}
