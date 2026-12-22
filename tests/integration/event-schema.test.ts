import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

describe("event schema", () => {
  it("requires an authorized creator and valid event fields", async () => {
    await env.DB.prepare(
      "INSERT INTO partners (slot,uid,display_name,enabled) VALUES (1,'event-a','Ana',1)",
    ).run();
    await env.DB.prepare(
      "INSERT INTO partners (slot,uid,display_name,enabled) VALUES (2,'event-b','Bea',0)",
    ).run();
    const insert = env.DB.prepare(`INSERT INTO event_series
      (id,creator_uid,visibility,title,start_local,time_zone,start_instant,duration_ms,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?)`);
    const values = [
      "event-1",
      "event-a",
      "shared",
      "Dinner",
      "2026-12-16T18:00",
      "America/Guatemala",
      "2026-12-17T00:00:00Z",
      3600000,
      "2026-12-16T00:00:00Z",
      "2026-12-16T00:00:00Z",
    ] as const;
    await expect(insert.bind(...values).run()).resolves.toBeDefined();
    await expect(
      insert.bind("event-2", "missing", ...values.slice(2)).run(),
    ).rejects.toThrow();
    await expect(
      insert.bind("event-disabled", "event-b", ...values.slice(2)).run(),
    ).rejects.toThrow();
    await expect(
      insert
        .bind("event-3", "event-a", "shared", " ", ...values.slice(4))
        .run(),
    ).rejects.toThrow();
    await expect(
      insert
        .bind("event-4", ...values.slice(1, 7), 0, ...values.slice(8))
        .run(),
    ).rejects.toThrow();
  });

  it("prevents duplicate exception identities and invalid viewer revisions", async () => {
    await env.DB.prepare(
      "INSERT OR IGNORE INTO partners (slot,uid,display_name,enabled) VALUES (1,'event-a','Ana',1)",
    ).run();
    await env.DB.prepare(
      `INSERT INTO event_series
      (id,creator_uid,visibility,title,start_local,time_zone,start_instant,duration_ms,created_at,updated_at)
      VALUES ('event-5','event-a','private','Dinner','2026-12-16T18:00','America/Guatemala','2026-12-17T00:00:00Z',3600000,'created','updated')`,
    ).run();
    await env.DB.prepare(
      "INSERT INTO event_exceptions (series_id,original_start,state) VALUES ('event-5','2026-12-16T18:00','cancelled')",
    ).run();
    await expect(
      env.DB.prepare(
        "INSERT INTO event_exceptions (series_id,original_start,state) VALUES ('event-5','2026-12-16T18:00','cancelled')",
      ).run(),
    ).rejects.toThrow();
    await expect(
      env.DB.prepare(
        "INSERT INTO event_viewer_revisions (partner_uid,revision) VALUES ('event-a',-1)",
      ).run(),
    ).rejects.toThrow();
  });
});
