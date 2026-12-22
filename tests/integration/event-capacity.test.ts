import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { createWorker } from "../../src/worker/index";
import type { Env } from "../../src/worker/env";

// Local characterization only: the test pool does not reproduce Cloudflare's
// production CPU accounting, network, billing or account-wide traffic.
it("characterizes combined scheduler batches with a controlled clock", async () => {
  const db = env.DB;
  const base = Date.parse("2026-01-02T12:00:00.000Z");
  const created = "2026-01-02T00:00:00.000Z";
  await db
    .prepare("INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)")
    .run();
  await db
    .prepare(
      "INSERT INTO notification_registrations(id,partner_uid,endpoint,p256dh,auth,created_at,updated_at) VALUES ('a','a','https://example.test/a','key','auth',?,?),('b','b','https://example.test/b','key','auth',?,?)",
    )
    .bind(created, created, created, created)
    .run();

  for (const [name, count, recovery] of [
    ["representative", 2, false],
    ["burst", 25, false],
    ["recovery", 25, true],
  ] as const) {
    await db.batch([
      db.prepare("DELETE FROM event_series"),
      db.prepare("DELETE FROM tasks"),
      db.prepare("DELETE FROM notification_events"),
    ]);
    const target = new Date(
      base - (recovery ? 60 * 60 * 1000 : 0),
    ).toISOString();
    const startLocal = target.slice(0, 16);
    for (let i = 0; i < count; i++) {
      await db.batch([
        db
          .prepare(
            "INSERT INTO tasks(id,title,assignee_uid,status,deadline,created_at,updated_at,visibility,creator_uid) VALUES (?, 'Fixture', 'a', 'todo', ?, ?, ?, 'shared', 'a')",
          )
          .bind(`t${String(i)}`, target, created, created),
        db
          .prepare("INSERT INTO notification_deadlines VALUES (?, ?, ?)")
          .bind(`t${String(i)}`, `c${String(i)}`, target),
        db
          .prepare(
            "INSERT INTO event_series(id,creator_uid,visibility,title,start_local,time_zone,start_instant,duration_ms,created_at,updated_at) VALUES (?, 'a', 'shared', 'Fixture', ?, 'UTC', ?, 3600000, ?, ?)",
          )
          .bind(`e${String(i)}`, startLocal, target, created, created),
      ]);
    }
    const sent: number[] = [];
    let clock = base;
    const worker = createWorker(false, (delivery) => {
      sent.push(clock - Date.parse(delivery.createdAt));
      return Promise.resolve({ outcome: "accepted" });
    });
    const config = {
      ...env,
      DB: db,
      VAPID_PUBLIC_KEY: "fixture",
      VAPID_PRIVATE_KEY: "fixture",
      VAPID_SUBJECT: "fixture",
    } as unknown as Env;
    const timings: number[] = [];
    for (let pass = 0; pass < 20; pass++) {
      clock = base + pass * 60000;
      const start = performance.now();
      await worker.scheduled({ scheduledTime: clock }, config);
      timings.push(performance.now() - start);
      if (sent.length === count * 4) break;
    }
    const pending = await db
      .prepare(
        "SELECT count(*) AS n FROM event_reminder_deliveries WHERE state='pending'",
      )
      .first<{ n: number }>();
    console.log(
      JSON.stringify({
        name,
        taskCount: count,
        eventCount: count,
        passes: timings.length,
        submissions: sent.length,
        maxSubmissionAgeMs: Math.max(...sent),
        wallMs: timings,
        pendingEvents: pending?.n,
      }),
    );
    expect(sent).toHaveLength(count * 4);
  }
});
