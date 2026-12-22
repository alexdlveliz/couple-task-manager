import { env } from "cloudflare:workers";
import { expect, it } from "vitest";

it("converts legacy series and invalidates exceptions and queued reminders", async () => {
  await env.DB.prepare(
    "INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)",
  ).run();
  await env.DB.prepare(
    `INSERT INTO event_series
    (id,creator_uid,visibility,title,start_local,time_zone,start_instant,duration_ms,recurrence,dst_policy,created_at,updated_at)
    VALUES ('legacy','a','shared','Cena','2026-12-16T18:00','America/Guatemala','2026-12-17T00:00:00Z',3600000,?,?,'2026-01-01T00:00:00Z','2026-01-01T00:00:00Z')`,
  )
    .bind(
      JSON.stringify({
        frequency: "weekly",
        interval: 2,
        weekdays: [3, 5],
        ending: { type: "until", untilDate: "2026-12-30" },
      }),
      JSON.stringify({ gap: "skip", overlap: "later" }),
    )
    .run();
  await env.DB.prepare(
    "INSERT INTO event_exceptions(series_id,original_start,state) VALUES ('legacy','2026-12-16T18:00','cancelled')",
  ).run();
  await env.DB.prepare(
    "INSERT INTO event_reminder_jobs VALUES ('job','legacy',1,'2026-12-16T18:00','start','a','2026-12-17T00:00:00Z','2026-01-01T00:00:00Z',NULL)",
  ).run();
  await env.DB.prepare(
    `INSERT INTO event_series
    (id,creator_uid,visibility,title,start_local,time_zone,start_instant,duration_ms,created_at,updated_at)
    VALUES ('single','a','private','Plan','2099-01-01T18:00','America/Guatemala','2099-01-02T00:00:00Z',3600000,'2026-01-01T00:00:00Z','2026-01-01T00:00:00Z')`,
  ).run();
  await env.DB.prepare(
    `INSERT INTO event_exceptions(series_id,original_start,state,override_data,effective_start_instant)
    VALUES ('single','2099-01-01T18:00','override',?,'2099-01-03T00:00:00Z')`,
  )
    .bind(
      JSON.stringify({
        originalStart: "2099-01-01T18:00",
        startLocal: "2099-01-02T18:00",
        timeZone: "America/Guatemala",
        startInstant: "2099-01-03T00:00:00Z",
        visibility: "shared",
      }),
    )
    .run();
  const migration = env.TEST_MIGRATIONS.find(
    (item) => item.name === "0011_events_utc.sql",
  );
  expect(migration).toBeDefined();
  if (!migration) throw new Error("Missing UTC migration");
  await env.DB.batch(migration.queries.map((query) => env.DB.prepare(query)));
  const row = await env.DB.prepare(
    "SELECT start_local,time_zone,start_instant,recurrence,version FROM event_series WHERE id='legacy'",
  ).first<{
    start_local: string;
    time_zone: string;
    start_instant: string;
    recurrence: string;
    version: number;
  }>();
  expect(row).toMatchObject({
    start_local: "2026-12-17T00:00:00.000",
    time_zone: "UTC",
    start_instant: "2026-12-17T00:00:00Z",
    version: 2,
  });
  if (!row) throw new Error("Missing migrated series");
  expect(JSON.parse(row.recurrence)).toMatchObject({
    weekdays: [4, 6],
    ending: { type: "until", untilDate: "2026-12-31" },
  });
  const exception = await env.DB.prepare(
    "SELECT original_start,override_data FROM event_exceptions WHERE series_id='single'",
  ).first<{ original_start: string; override_data: string }>();
  expect(exception?.original_start).toBe("2099-01-02T00:00:00");
  expect(JSON.parse(exception?.override_data ?? "{}")).toMatchObject({
    originalStart: "2099-01-02T00:00:00",
    startLocal: "2099-01-03T00:00:00.000",
    timeZone: "UTC",
  });
  expect(
    (
      await env.DB.prepare(
        "SELECT * FROM event_exceptions WHERE series_id='legacy'",
      ).all()
    ).results,
  ).toHaveLength(0);
  expect(
    (
      await env.DB.prepare(
        "SELECT recipient_uid,point FROM event_reminder_jobs WHERE series_id='single'",
      ).all()
    ).results,
  ).toHaveLength(4);
  expect(
    (
      await env.DB.prepare(
        "SELECT * FROM event_reminder_jobs WHERE series_id='legacy'",
      ).all()
    ).results,
  ).toHaveLength(0);
  expect(
    await env.DB.prepare(
      "SELECT series_version FROM event_reminder_cursors WHERE series_id='legacy'",
    ).first(),
  ).toEqual({ series_version: 2 });
});
