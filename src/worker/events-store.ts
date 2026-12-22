import type {
  EventException,
  EventFields,
  EventOccurrence,
  EventSeries,
  EventSnapshot,
} from "../shared/events";
import { ApiFailure } from "./errors";

type Row = Omit<EventSeries, "recurrence" | "dstPolicy"> & {
  recurrence: string | null;
  dstPolicy: string | null;
};
const columns = `id, creator_uid AS creatorUid, visibility, title, description,
  start_local AS startLocal, time_zone AS timeZone, start_instant AS startInstant,
  duration_ms AS durationMs, recurrence, dst_policy AS dstPolicy, version,
  created_at AS createdAt, updated_at AS updatedAt`;

export async function readEvents(
  db: D1Database,
  uid: string,
): Promise<EventSnapshot> {
  const [version, rows, exceptions] = await db.batch<
    { revision: number } | Row | ExceptionRow
  >([
    db
      .prepare(
        `SELECT COALESCE(r.revision,0) AS revision FROM partners p
      LEFT JOIN event_viewer_revisions r ON r.partner_uid=p.uid
      WHERE p.uid=? AND p.enabled=1 AND (SELECT count(*) FROM partners)=2`,
      )
      .bind(uid),
    db
      .prepare(
        `SELECT ${columns} FROM event_series WHERE (visibility='shared' OR creator_uid=?)
      AND EXISTS (SELECT 1 FROM partners WHERE uid=? AND enabled=1)
      AND (SELECT count(*) FROM partners)=2 ORDER BY created_at,id`,
      )
      .bind(uid, uid),
    db
      .prepare(
        `SELECT x.series_id AS seriesId, x.original_start AS originalStart,
      x.state, x.override_data AS overrideData, e.creator_uid AS creatorUid,
      e.visibility AS parentVisibility, e.version AS parentVersion
      FROM event_exceptions x JOIN event_series e ON e.id=x.series_id
      WHERE e.creator_uid=? OR e.visibility='shared'
        OR (x.state='override' AND json_extract(x.override_data,'$.visibility')='shared')`,
      )
      .bind(uid),
  ]);
  const revision = (version.results[0] as { revision: number } | undefined)
    ?.revision;
  if (revision === undefined)
    throw new ApiFailure(
      403,
      "PARTNER_FORBIDDEN",
      "Esta cuenta no tiene acceso al tablero.",
    );
  const series = (rows.results as Row[]).map((row) => ({
    ...row,
    recurrence:
      row.recurrence === null
        ? null
        : (JSON.parse(row.recurrence) as EventSeries["recurrence"]),
    dstPolicy:
      row.dstPolicy === null
        ? null
        : (JSON.parse(row.dstPolicy) as EventSeries["dstPolicy"]),
  }));
  const visibleExceptions: EventException[] = [];
  const sharedOccurrences: EventOccurrence[] = [];
  for (const row of exceptions.results as ExceptionRow[]) {
    const parentVisible =
      row.creatorUid === uid || row.parentVisibility === "shared";
    if (row.state === "cancelled") {
      if (parentVisible)
        visibleExceptions.push({
          seriesId: row.seriesId,
          originalStart: row.originalStart,
          type: "suppression",
        });
      continue;
    }
    if (row.overrideData === null)
      throw new Error("Missing event override data");
    const stored = JSON.parse(row.overrideData) as EventOccurrence;
    const occurrence: EventOccurrence = {
      seriesId: row.seriesId,
      originalStart: row.originalStart,
      creatorUid: row.creatorUid,
      version: row.parentVersion,
      visibility: stored.visibility,
      title: stored.title,
      description: stored.description,
      startLocal: stored.startLocal,
      timeZone: stored.timeZone,
      startInstant: stored.startInstant,
      durationMs: stored.durationMs,
      recurrence: null,
      dstPolicy: null,
    };
    const occurrenceVisible =
      row.creatorUid === uid || occurrence.visibility === "shared";
    if (parentVisible) {
      visibleExceptions.push(
        occurrenceVisible
          ? {
              seriesId: row.seriesId,
              originalStart: row.originalStart,
              type: "override",
              occurrence,
            }
          : {
              seriesId: row.seriesId,
              originalStart: row.originalStart,
              type: "suppression",
            },
      );
    } else if (occurrenceVisible) sharedOccurrences.push(occurrence);
  }
  return { revision, series, exceptions: visibleExceptions, sharedOccurrences };
}

type ExceptionRow = {
  seriesId: string;
  originalStart: string;
  state: "cancelled" | "override";
  overrideData: string | null;
  creatorUid: string;
  parentVisibility: "shared" | "private";
  parentVersion: number;
};

/** Internal optimistic mutation. Routes for editing are introduced in Phase 6. */
export async function replaceEventFields(
  db: D1Database,
  uid: string,
  id: string,
  version: number,
  fields: EventFields,
): Promise<void> {
  const [updated, access] = await db.batch([
    db
      .prepare(
        `UPDATE event_series SET visibility=?, title=?, description=?, start_local=?, time_zone=?, start_instant=?, duration_ms=?, recurrence=?, dst_policy=?, version=version+1, updated_at=?
      WHERE id=? AND version=? AND (visibility='shared' OR creator_uid=?)
      AND EXISTS (SELECT 1 FROM partners WHERE uid=? AND enabled=1)
      AND (SELECT count(*) FROM partners)=2
      AND NOT EXISTS (SELECT 1 FROM event_exceptions WHERE series_id=event_series.id)`,
      )
      .bind(
        fields.visibility,
        fields.title,
        fields.description,
        fields.startLocal,
        fields.timeZone,
        fields.startInstant,
        fields.durationMs,
        fields.recurrence === null ? null : JSON.stringify(fields.recurrence),
        fields.dstPolicy === null ? null : JSON.stringify(fields.dstPolicy),
        new Date().toISOString(),
        id,
        version,
        uid,
        uid,
      ),
    db
      .prepare(
        `SELECT version FROM event_series WHERE id=? AND (visibility='shared' OR creator_uid=?) AND EXISTS (SELECT 1 FROM partners WHERE uid=? AND enabled=1) AND (SELECT count(*) FROM partners)=2`,
      )
      .bind(id, uid, uid),
  ]);
  if (updated.meta.changes) return;
  if (!access.results.length)
    throw new ApiFailure(404, "EVENT_NOT_FOUND", "No se encontró el evento.");
  if ((access.results[0] as { version: number }).version !== version)
    throw new ApiFailure(
      409,
      "VERSION_CONFLICT",
      "El evento cambió. Actualiza e inténtalo de nuevo.",
    );
  throw new ApiFailure(
    503,
    "SERVICE_UNAVAILABLE",
    "No se pudo actualizar el evento.",
  );
}

export async function createEvent(
  db: D1Database,
  uid: string,
  fields: EventFields,
): Promise<{ event: EventSeries; revision: number }> {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const [created, , version] = await db.batch([
    db
      .prepare(
        `INSERT INTO event_series (id,creator_uid,visibility,title,description,start_local,time_zone,start_instant,duration_ms,recurrence,dst_policy,created_at,updated_at)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM partners WHERE uid=? AND enabled=1)
      AND (SELECT count(*) FROM partners)=2`,
      )
      .bind(
        id,
        uid,
        fields.visibility,
        fields.title,
        fields.description,
        fields.startLocal,
        fields.timeZone,
        fields.startInstant,
        fields.durationMs,
        fields.recurrence === null ? null : JSON.stringify(fields.recurrence),
        fields.dstPolicy === null ? null : JSON.stringify(fields.dstPolicy),
        now,
        now,
        uid,
      ),
    db
      .prepare(
        `INSERT INTO event_viewer_revisions (partner_uid,revision)
      SELECT uid,1 FROM partners WHERE (?='shared' OR uid=?) AND EXISTS (SELECT 1 FROM event_series WHERE id=?)
      ON CONFLICT(partner_uid) DO UPDATE SET revision=revision+1`,
      )
      .bind(fields.visibility, uid, id),
    db
      .prepare(
        "SELECT revision FROM event_viewer_revisions WHERE partner_uid=?",
      )
      .bind(uid),
  ]);
  if (!created.meta.changes)
    throw new ApiFailure(
      403,
      "PARTNER_FORBIDDEN",
      "Esta cuenta no tiene acceso al tablero.",
    );
  const revision = (version.results[0] as { revision: number }).revision;
  return {
    event: {
      ...fields,
      id,
      creatorUid: uid,
      version: 1,
      createdAt: now,
      updatedAt: now,
    },
    revision,
  };
}
