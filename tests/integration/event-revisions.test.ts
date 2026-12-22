import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import {
  createEvent,
  readEvents,
  replaceEventFields,
} from "../../src/worker/events-store";
import { parseCreateEvent } from "../../src/shared/event-validation";

describe("event audience revisions", () => {
  it("updates both audiences atomically and rejects stale or unauthorized edits", async () => {
    await env.DB.prepare(
      "INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)",
    ).run();
    const shared = parseCreateEvent({
      title: "Cena",
      visibility: "shared",
      startLocal: "2026-12-16T18:00",
      endLocal: "2026-12-16T19:00",
      timeZone: "America/Guatemala",
    });
    const created = await createEvent(env.DB, "a", shared);
    await replaceEventFields(env.DB, "a", created.event.id, 1, {
      ...shared,
      visibility: "private",
    });
    expect((await readEvents(env.DB, "a")).revision).toBe(2);
    expect(await readEvents(env.DB, "b")).toMatchObject({
      revision: 2,
      series: [],
    });
    await expect(
      replaceEventFields(env.DB, "a", created.event.id, 1, shared),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      replaceEventFields(env.DB, "b", created.event.id, 2, shared),
    ).rejects.toMatchObject({ status: 404 });
    expect((await readEvents(env.DB, "a")).revision).toBe(2);
    await replaceEventFields(env.DB, "a", created.event.id, 2, shared);
    expect(await readEvents(env.DB, "b")).toMatchObject({
      revision: 3,
      series: [{ title: "Cena" }],
    });
  });
  it("returns a suppression for a cancelled occurrence", async () => {
    const event = (await readEvents(env.DB, "a")).series[0];
    await env.DB.prepare(
      "INSERT INTO event_exceptions (series_id,original_start,state) VALUES (?,?,'cancelled')",
    )
      .bind(event.id, event.startLocal)
      .run();
    expect(await readEvents(env.DB, "a")).toMatchObject({
      exceptions: [
        {
          seriesId: event.id,
          originalStart: event.startLocal,
          type: "suppression",
        },
      ],
    });
  });

  it("rolls back the event when an audience revision overflows", async () => {
    await env.DB.prepare("DELETE FROM event_exceptions").run();
    const fields = parseCreateEvent({
      title: "Prueba",
      visibility: "shared",
      startLocal: "2026-12-16T18:00",
      endLocal: "2026-12-16T19:00",
      timeZone: "America/Guatemala",
    });
    const existing = (await readEvents(env.DB, "a")).series[0];
    await env.DB.prepare(
      "UPDATE event_viewer_revisions SET revision=9007199254740991 WHERE partner_uid='b'",
    ).run();
    await expect(createEvent(env.DB, "a", fields)).rejects.toThrow();
    await expect(
      replaceEventFields(env.DB, "a", existing.id, existing.version, {
        ...fields,
        title: "Cambio",
      }),
    ).rejects.toThrow();
    const snapshot = await readEvents(env.DB, "a");
    expect(snapshot.series).toHaveLength(1);
    expect(snapshot.series[0].title).toBe(existing.title);
    expect(snapshot.series[0].version).toBe(existing.version);
    expect(snapshot.revision).toBe(3);
  });
});
