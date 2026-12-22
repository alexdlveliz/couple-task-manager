import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it } from "vitest";
import {
  generateEventReminders,
  fanOutEventReminders,
} from "../../src/worker/event-reminders";
import { dispatchEventReminderDeliveries } from "../../src/worker/notification-delivery";

afterEach(async () => {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM event_series"),
    env.DB.prepare("DELETE FROM notification_registrations"),
    env.DB.prepare("DELETE FROM event_viewer_revisions"),
    env.DB.prepare("DELETE FROM partners"),
  ]);
});

describe("event reminders", () => {
  it("reclaims expired leases and deactivates invalid registrations", async () => {
    const db = env.DB;
    await db
      .prepare("INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)")
      .run();
    await db
      .prepare(
        `INSERT INTO event_series(id,creator_uid,visibility,title,start_local,time_zone,start_instant,duration_ms,created_at,updated_at)
      VALUES ('e','a','private','Cena','2026-01-02T12:00','UTC','2026-01-02T12:00:00.000Z',3600000,'2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z')`,
      )
      .run();
    await db
      .prepare(
        `INSERT INTO notification_registrations(id,partner_uid,endpoint,p256dh,auth,created_at,updated_at)
      VALUES ('r1','a','https://example.test/a','key','auth','2026-01-01','2026-01-01')`,
      )
      .run();
    const now = new Date("2026-01-01T12:00:00.000Z");
    await generateEventReminders(db, now);
    await fanOutEventReminders(db, now);
    await db
      .prepare(
        "UPDATE event_reminder_deliveries SET state='leased',lease_expires_at='2026-01-01T12:00:30.000Z',attempt_count=1",
      )
      .run();
    let sent = 0;
    const dispatch = (time: Date) =>
      dispatchEventReminderDeliveries(db, {
        now: time,
        transport: () => {
          sent++;
          return Promise.resolve({ outcome: "invalid_registration" });
        },
      });
    await dispatch(now);
    expect(sent).toBe(0);
    await dispatch(new Date("2026-01-01T12:00:30.000Z"));
    expect(sent).toBe(1);
    expect(
      await db
        .prepare("SELECT state,attempt_count FROM event_reminder_deliveries")
        .first(),
    ).toMatchObject({ state: "abandoned", attempt_count: 2 });
    expect(
      (
        await db
          .prepare(
            "SELECT active FROM notification_registrations WHERE id='r1'",
          )
          .first<{ active: number }>()
      )?.active,
    ).toBe(0);
  });

  it("generates advance and start points for each recurring occurrence", async () => {
    const db = env.DB;
    await db
      .prepare("INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)")
      .run();
    await db
      .prepare(
        `INSERT INTO event_series(id,creator_uid,visibility,title,start_local,time_zone,start_instant,duration_ms,recurrence,dst_policy,created_at,updated_at)
      VALUES ('e','a','private','Cena','2026-01-02T12:00','UTC','2026-01-02T12:00:00.000Z',3600000,?,?,'2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z')`,
      )
      .bind(
        JSON.stringify({
          frequency: "daily",
          interval: 1,
          ending: { type: "count", count: 2 },
        }),
        JSON.stringify({ gap: "skip", overlap: "earlier" }),
      )
      .run();
    for (const now of [
      "2026-01-01T12:00:00.000Z",
      "2026-01-02T12:00:00.000Z",
      "2026-01-03T12:00:00.000Z",
    ])
      await generateEventReminders(db, new Date(now));
    const jobs = await db
      .prepare(
        "SELECT original_start,point FROM event_reminder_jobs ORDER BY original_start,point",
      )
      .all<{ original_start: string; point: string }>();
    expect(jobs.results).toEqual([
      { original_start: "2026-01-02T12:00:00", point: "advance" },
      { original_start: "2026-01-02T12:00:00", point: "start" },
      { original_start: "2026-01-03T12:00:00", point: "advance" },
      { original_start: "2026-01-03T12:00:00", point: "start" },
    ]);
  });
  it("recovers delayed eligible targets and skips points already past when saved", async () => {
    const db = env.DB;
    await db
      .prepare("INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)")
      .run();
    await db
      .prepare(
        `INSERT INTO event_series(id,creator_uid,visibility,title,start_local,time_zone,start_instant,duration_ms,created_at,updated_at)
      VALUES ('old','a','private','Anterior','2026-01-02T12:00','UTC','2026-01-02T12:00:00.000Z',3600000,'2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z'),
      ('new','a','private','Nuevo','2026-01-02T12:00','UTC','2026-01-02T12:00:00.000Z',3600000,'2026-01-01T13:00:00.000Z','2026-01-01T13:00:00.000Z')`,
      )
      .run();
    await db
      .prepare(
        `INSERT INTO notification_registrations(id,partner_uid,endpoint,p256dh,auth,created_at,updated_at)
      VALUES ('r1','a','https://example.test/a','key','auth','2026-01-01','2026-01-01')`,
      )
      .run();
    const now = new Date("2026-01-01T14:00:00.000Z");
    await generateEventReminders(db, now);
    await generateEventReminders(db, now);
    await fanOutEventReminders(db, now);
    const sent: string[] = [];
    await dispatchEventReminderDeliveries(db, {
      now,
      transport: (delivery) => {
        sent.push((JSON.parse(delivery.payload) as { body: string }).body);
        return Promise.resolve({ outcome: "accepted" });
      },
    });
    expect(sent).toEqual(["Anterior"]);
    const jobs = await db
      .prepare(
        "SELECT series_id,point FROM event_reminder_jobs ORDER BY series_id,point",
      )
      .all<{ series_id: string; point: string }>();
    expect(jobs.results).toEqual([
      { series_id: "new", point: "start" },
      { series_id: "old", point: "advance" },
      { series_id: "old", point: "start" },
    ]);
  });

  it("rechecks disabled recipients and devices before sending", async () => {
    const db = env.DB;
    await db
      .prepare("INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)")
      .run();
    await db
      .prepare(
        `INSERT INTO event_series(id,creator_uid,visibility,title,start_local,time_zone,start_instant,duration_ms,created_at,updated_at)
      VALUES ('e','a','shared','Cena','2026-01-02T12:00','UTC','2026-01-02T12:00:00.000Z',3600000,'2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z')`,
      )
      .run();
    await db
      .prepare(
        `INSERT INTO notification_registrations(id,partner_uid,endpoint,p256dh,auth,created_at,updated_at)
      VALUES ('r1','a','https://example.test/a','key','auth','2026-01-01','2026-01-01'),
      ('r2','b','https://example.test/b','key','auth','2026-01-01','2026-01-01')`,
      )
      .run();
    const now = new Date("2026-01-01T12:00:00.000Z");
    await generateEventReminders(db, now);
    await fanOutEventReminders(db, now);
    await db.batch([
      db.prepare(
        "UPDATE notification_registrations SET active=0 WHERE id='r1'",
      ),
      db.prepare("UPDATE partners SET enabled=0 WHERE uid='b'"),
    ]);
    let sent = 0;
    await dispatchEventReminderDeliveries(db, {
      now,
      transport: () => {
        sent++;
        return Promise.resolve({ outcome: "accepted" });
      },
    });
    expect(sent).toBe(0);
    expect(
      (
        await db
          .prepare(
            "SELECT count(*) n FROM event_reminder_deliveries WHERE state='abandoned'",
          )
          .first<{ n: number }>()
      )?.n,
    ).toBe(2);
  });
  it("suppresses stale jobs and never sends private events to the other partner", async () => {
    const db = env.DB;
    await db
      .prepare("INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)")
      .run();
    await db
      .prepare(
        `INSERT INTO event_series(id,creator_uid,visibility,title,start_local,time_zone,start_instant,duration_ms,created_at,updated_at)
      VALUES ('e','a','private','Privado','2026-01-02T12:00','UTC','2026-01-02T12:00:00.000Z',3600000,'2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z')`,
      )
      .run();
    await db
      .prepare(
        `INSERT INTO notification_registrations(id,partner_uid,endpoint,p256dh,auth,created_at,updated_at)
      VALUES ('r1','a','https://example.test/a','key','auth','2026-01-01','2026-01-01'),
      ('r2','b','https://example.test/b','key','auth','2026-01-01','2026-01-01')`,
      )
      .run();
    const now = new Date("2026-01-01T12:00:00.000Z");
    await generateEventReminders(db, now);
    expect(
      (
        await db
          .prepare("SELECT recipient_uid FROM event_reminder_jobs")
          .all<{ recipient_uid: string }>()
      ).results.map((x) => x.recipient_uid),
    ).toEqual(["a"]);
    await fanOutEventReminders(db, now);
    await db
      .prepare(
        "UPDATE event_series SET version=2,updated_at='2026-01-01T12:00:01.000Z' WHERE id='e'",
      )
      .run();
    let sent = 0;
    await dispatchEventReminderDeliveries(db, {
      now,
      transport: () => {
        sent++;
        return Promise.resolve({ outcome: "accepted" });
      },
    });
    expect(sent).toBe(0);
    expect(
      (
        await db
          .prepare("SELECT state FROM event_reminder_deliveries")
          .first<{ state: string }>()
      )?.state,
    ).toBe("abandoned");
  });
  it("deduplicates generation, fans out to authorized devices and retries transient failures", async () => {
    const db = env.DB;
    await db
      .prepare("INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)")
      .run();
    await db
      .prepare(
        `INSERT INTO event_series(id,creator_uid,visibility,title,start_local,time_zone,start_instant,duration_ms,created_at,updated_at)
      VALUES ('e','a','shared','Cena','2026-01-02T12:00','UTC','2026-01-02T12:00:00.000Z',3600000,'2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z')`,
      )
      .run();
    await db
      .prepare(
        `INSERT INTO notification_registrations(id,partner_uid,endpoint,p256dh,auth,created_at,updated_at)
      VALUES ('r1','a','https://example.test/a','key','auth','2026-01-01','2026-01-01'),
      ('r2','b','https://example.test/b','key','auth','2026-01-01','2026-01-01')`,
      )
      .run();
    const now = new Date("2026-01-01T12:00:00.000Z");
    await generateEventReminders(db, now);
    await generateEventReminders(db, now);
    expect(
      (
        await db
          .prepare("SELECT count(*) AS n FROM event_reminder_jobs")
          .first<{ n: number }>()
      )?.n,
    ).toBe(2);
    await fanOutEventReminders(db, now);
    await fanOutEventReminders(db, now);
    expect(
      (
        await db
          .prepare("SELECT count(*) AS n FROM event_reminder_deliveries")
          .first<{ n: number }>()
      )?.n,
    ).toBe(2);
    const payloads: string[] = [];
    const dispatch = () =>
      dispatchEventReminderDeliveries(db, {
        now,
        transport: (delivery) => {
          payloads.push(delivery.payload);
          return Promise.resolve({ outcome: "temporary_failure" });
        },
      });
    await Promise.all([dispatch(), dispatch()]);
    expect(payloads).toHaveLength(2);
    await dispatchEventReminderDeliveries(db, {
      now: new Date(now.getTime() + 30000),
      transport: () => Promise.resolve({ outcome: "accepted" }),
    });
    expect(
      (
        await db
          .prepare(
            "SELECT count(*) AS n FROM event_reminder_deliveries WHERE state='accepted'",
          )
          .first<{ n: number }>()
      )?.n,
    ).toBe(2);
  });
});
