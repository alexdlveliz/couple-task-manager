import { parseCreateEvent } from "../shared/event-validation";
import { ApiFailure } from "./errors";
import { Temporal } from "@js-temporal/polyfill";
import { projectEvent } from "../shared/event-recurrence";
import type { EventOccurrence, EventSeries } from "../shared/events";

const notFound = () =>
  new ApiFailure(404, "EVENT_NOT_FOUND", "No se encontró el evento.");
const conflict = () =>
  new ApiFailure(
    409,
    "VERSION_CONFLICT",
    "El evento cambió. Actualiza e inténtalo de nuevo.",
  );

export async function mutateSeries(
  db: D1Database,
  uid: string,
  id: string,
  method: "PATCH" | "DELETE",
  input: unknown,
): Promise<number> {
  const current = await db
    .prepare(
      `SELECT version FROM event_series WHERE id=? AND (visibility='shared' OR creator_uid=?)`,
    )
    .bind(id, uid)
    .first<{ version: number }>();
  if (!current) throw notFound();
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new ApiFailure(
      400,
      "INVALID_REQUEST",
      "Revisa los datos del evento.",
    );
  const data = input as Record<string, unknown>;
  if (
    Object.keys(data).some(
      (key) =>
        !(method === "PATCH" ? ["version", "fields"] : ["version"]).includes(
          key,
        ),
    ) ||
    !Number.isSafeInteger(data.version) ||
    (data.version as number) < 1
  )
    throw new ApiFailure(
      400,
      "INVALID_REQUEST",
      "Revisa los datos del evento.",
    );
  if (data.version !== current.version) throw conflict();
  const fields = method === "PATCH" ? parseCreateEvent(data.fields) : null;
  const token = crypto.randomUUID();
  const now = new Date().toISOString();
  const update = fields
    ? db
        .prepare(
          `UPDATE event_series SET visibility=?,title=?,description=?,start_local=?,time_zone=?,start_instant=?,duration_ms=?,recurrence=?,dst_policy=?,version=version+1,updated_at=?,mutation_token=? WHERE id=? AND version=? AND (visibility='shared' OR creator_uid=?)`,
        )
        .bind(
          fields.visibility,
          fields.title,
          fields.description,
          fields.startLocal,
          fields.timeZone,
          fields.startInstant,
          fields.durationMs,
          fields.recurrence && JSON.stringify(fields.recurrence),
          fields.dstPolicy && JSON.stringify(fields.dstPolicy),
          now,
          token,
          id,
          data.version,
          uid,
        )
    : db
        .prepare(
          `UPDATE event_series SET version=version+1,updated_at=?,mutation_token=? WHERE id=? AND version=? AND (visibility='shared' OR creator_uid=?)`,
        )
        .bind(now, token, id, data.version, uid);
  const statements = [
    update,
    // A shared exception of a private parent has a separate audience from its parent.
    db
      .prepare(
        `INSERT INTO event_viewer_revisions(partner_uid,revision)
      SELECT p.uid,1 FROM partners p JOIN event_series e ON e.id=? AND e.mutation_token=?
      WHERE p.uid<>e.creator_uid AND EXISTS (SELECT 1 FROM event_exceptions x WHERE x.series_id=e.id AND x.state='override' AND json_extract(x.override_data,'$.visibility')='shared')
      ON CONFLICT(partner_uid) DO UPDATE SET revision=revision+1`,
      )
      .bind(id, token),
    db
      .prepare(
        `DELETE FROM event_exceptions WHERE series_id=? AND EXISTS (SELECT 1 FROM event_series WHERE id=? AND mutation_token=?)`,
      )
      .bind(id, id, token),
    db
      .prepare(
        `DELETE FROM event_reminder_jobs WHERE series_id=? AND EXISTS (SELECT 1 FROM event_series WHERE id=? AND mutation_token=?)`,
      )
      .bind(id, id, token),
  ];
  if (method === "DELETE")
    statements.push(
      db
        .prepare("DELETE FROM event_series WHERE id=? AND mutation_token=?")
        .bind(id, token),
    );
  statements.push(
    db
      .prepare(
        "SELECT revision FROM event_viewer_revisions WHERE partner_uid=?",
      )
      .bind(uid),
  );
  const results = await db.batch(statements);
  if (!results[0].meta.changes) {
    const stillVisible = await db
      .prepare(
        "SELECT 1 FROM event_series WHERE id=? AND (visibility='shared' OR creator_uid=?)",
      )
      .bind(id, uid)
      .first();
    throw stillVisible ? conflict() : notFound();
  }
  const last = results[results.length - 1].results[0] as
    { revision: number } | undefined;
  return last?.revision ?? 0;
}

export async function mutateOccurrence(
  db: D1Database,
  uid: string,
  id: string,
  original: string,
  method: "PATCH" | "DELETE",
  input: unknown,
): Promise<number> {
  let key: string;
  try {
    key = Temporal.PlainDateTime.from(original).toString();
  } catch {
    throw notFound();
  }
  const row = await db
    .prepare(
      `SELECT e.id,e.creator_uid AS creatorUid,e.visibility,e.title,e.description,e.start_local AS startLocal,e.time_zone AS timeZone,e.start_instant AS startInstant,e.duration_ms AS durationMs,e.recurrence,e.dst_policy AS dstPolicy,e.version,e.created_at AS createdAt,e.updated_at AS updatedAt,x.state,x.override_data AS overrideData,c.projected_until AS projectedUntil FROM event_series e LEFT JOIN event_exceptions x ON x.series_id=e.id AND x.original_start=? JOIN event_reminder_cursors c ON c.series_id=e.id WHERE e.id=?`,
    )
    .bind(key, id)
    .first<
      Omit<EventSeries, "recurrence" | "dstPolicy"> & {
        recurrence: string | null;
        dstPolicy: string | null;
        state: string | null;
        overrideData: string | null;
        projectedUntil: string;
      }
    >();
  if (!row || row.state === "cancelled") throw notFound();
  const oldOverride = row.overrideData
    ? (JSON.parse(row.overrideData) as EventOccurrence)
    : null;
  if (
    row.creatorUid !== uid &&
    (oldOverride?.visibility ?? row.visibility) !== "shared"
  )
    throw notFound();
  const series: EventSeries = {
    ...row,
    recurrence: row.recurrence
      ? (JSON.parse(row.recurrence) as EventSeries["recurrence"])
      : null,
    dstPolicy: row.dstPolicy
      ? (JSON.parse(row.dstPolicy) as EventSeries["dstPolicy"])
      : null,
  };
  const local = Temporal.PlainDateTime.from(key)
    .toZonedDateTime(series.timeZone, { disambiguation: "compatible" })
    .toInstant();
  if (
    !projectEvent(
      series,
      local.subtract({ hours: 48 }),
      local.add({ hours: 48 }),
    ).some(
      (event) =>
        Temporal.PlainDateTime.from(event.startLocal).toString() === key,
    )
  )
    throw notFound();
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new ApiFailure(
      400,
      "INVALID_REQUEST",
      "Revisa los datos del evento.",
    );
  const data = input as Record<string, unknown>;
  if (
    Object.keys(data).some(
      (field) =>
        !(method === "PATCH" ? ["version", "fields"] : ["version"]).includes(
          field,
        ),
    ) ||
    !Number.isSafeInteger(data.version) ||
    (data.version as number) < 1
  )
    throw new ApiFailure(
      400,
      "INVALID_REQUEST",
      "Revisa los datos del evento.",
    );
  if (data.version !== row.version) throw conflict();
  const fields = method === "PATCH" ? parseCreateEvent(data.fields) : null;
  if (fields?.recurrence)
    throw new ApiFailure(
      400,
      "INVALID_REQUEST",
      "Una sola ocurrencia no puede repetirse.",
    );
  const occurrence: EventOccurrence | null = fields
    ? {
        ...fields,
        seriesId: id,
        originalStart: key,
        creatorUid: row.creatorUid,
        version: row.version + 1,
      }
    : null;
  const token = crypto.randomUUID();
  const now = new Date();
  const statements = [
    db
      .prepare(
        `UPDATE event_series SET version=version+1,mutation_token=? WHERE id=? AND version=?`,
      )
      .bind(token, id, row.version),
    db
      .prepare(
        `UPDATE event_reminder_cursors SET projected_until=? WHERE series_id=? AND EXISTS (SELECT 1 FROM event_series WHERE id=? AND mutation_token=?)`,
      )
      .bind(row.projectedUntil, id, id, token),
    db
      .prepare(
        `UPDATE event_reminder_jobs SET series_version=? WHERE series_id=? AND original_start<>? AND series_version=? AND EXISTS (SELECT 1 FROM event_series WHERE id=? AND mutation_token=?)`,
      )
      .bind(row.version + 1, id, key, row.version, id, token),
    db
      .prepare(
        `DELETE FROM event_reminder_jobs WHERE series_id=? AND original_start=? AND EXISTS (SELECT 1 FROM event_series WHERE id=? AND mutation_token=?)`,
      )
      .bind(id, key, id, token),
    db
      .prepare(
        `INSERT INTO event_viewer_revisions(partner_uid,revision) SELECT p.uid,1 FROM partners p JOIN event_series e ON e.id=? AND e.mutation_token=? WHERE e.visibility='private' AND p.uid<>e.creator_uid AND (?='shared' OR ?='shared') ON CONFLICT(partner_uid) DO UPDATE SET revision=revision+1`,
      )
      .bind(
        id,
        token,
        oldOverride?.visibility ?? row.visibility,
        fields?.visibility ?? "private",
      ),
    db
      .prepare(
        `INSERT INTO event_exceptions(series_id,original_start,state,override_data,effective_start_instant) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM event_series WHERE id=? AND mutation_token=?) ON CONFLICT(series_id,original_start) DO UPDATE SET state=excluded.state,override_data=excluded.override_data,effective_start_instant=excluded.effective_start_instant`,
      )
      .bind(
        id,
        key,
        occurrence ? "override" : "cancelled",
        occurrence ? JSON.stringify(occurrence) : null,
        occurrence?.startInstant ?? null,
        id,
        token,
      ),
  ];
  if (occurrence) {
    const start = Temporal.Instant.from(occurrence.startInstant);
    for (const [point, target] of [
      ["advance", start.subtract({ hours: 24 })],
      ["start", start],
    ] as const) {
      if (target.epochMilliseconds <= now.getTime()) continue;
      statements.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO event_reminder_jobs(id,series_id,series_version,original_start,point,recipient_uid,target_at,generated_at) SELECT lower(hex(randomblob(16))),e.id,e.version,?,?,p.uid,?,? FROM event_series e JOIN partners p ON p.enabled=1 AND (?='shared' OR p.uid=e.creator_uid) WHERE e.id=? AND e.mutation_token=?`,
          )
          .bind(
            key,
            point,
            new Date(target.epochMilliseconds).toISOString(),
            now.toISOString(),
            occurrence.visibility,
            id,
            token,
          ),
      );
    }
  }
  statements.push(
    db
      .prepare(
        "SELECT revision FROM event_viewer_revisions WHERE partner_uid=?",
      )
      .bind(uid),
  );
  const results = await db.batch(statements);
  if (!results[0].meta.changes) throw conflict();
  return (
    (results[results.length - 1].results[0] as { revision: number } | undefined)
      ?.revision ?? 0
  );
}
