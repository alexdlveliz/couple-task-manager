import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it } from "vitest";
import { createEvent, readEvents } from "../../src/worker/events-store";
import {
  mutateOccurrence,
  mutateSeries,
} from "../../src/worker/event-mutations";
import { parseCreateEvent } from "../../src/shared/event-validation";
import { fanOutEventReminders } from "../../src/worker/event-reminders";
import { dispatchEventReminderDeliveries } from "../../src/worker/notification-delivery";
import worker from "../../src/worker/local";

const encode = (data: unknown) =>
  btoa(JSON.stringify(data))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
function request(uid: string, path: string, method: string, body: unknown) {
  const now = Math.floor(Date.now() / 1000);
  const token = `${encode({ alg: "none" })}.${encode({ sub: uid, aud: "demo-shared-task-board", iss: "https://securetoken.google.com/demo-shared-task-board", iat: now, auth_time: now, exp: now + 3600 })}.`;
  return new Request(`https://example.test${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

afterEach(async () => {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM event_series"),
    env.DB.prepare("DELETE FROM event_viewer_revisions"),
    env.DB.prepare("DELETE FROM partners"),
  ]);
});

describe("series management", () => {
  it("persists duration changes for a series and a single occurrence", async () => {
    await env.DB.prepare(
      "INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)",
    ).run();
    const fields = {
      title: "Duración",
      visibility: "shared",
      startLocal: "2099-01-01T18:00",
      durationMs: 90000000,
      timeZone: "UTC",
    };
    const event = (await createEvent(env.DB, "a", parseCreateEvent(fields)))
      .event;
    expect(event.durationMs).toBe(90000000);
    await mutateSeries(env.DB, "a", event.id, "PATCH", {
      version: 1,
      fields: { ...fields, durationMs: 5400000 },
    });
    expect((await readEvents(env.DB, "a")).series[0].durationMs).toBe(5400000);
    await mutateOccurrence(
      env.DB,
      "a",
      event.id,
      "2099-01-01T18:00:00",
      "PATCH",
      { version: 2, fields: { ...fields, durationMs: 60000 } },
    );
    const exception = (await readEvents(env.DB, "a")).exceptions[0];
    expect(exception.type).toBe("override");
    if (exception.type === "override")
      expect(exception.occurrence.durationMs).toBe(60000);
  });
  it("allows only one concurrent edit at the same version", async () => {
    await env.DB.prepare(
      "INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)",
    ).run();
    const fields = {
      title: "Carrera",
      visibility: "shared",
      startLocal: "2099-01-01T18:00",
      endLocal: "2099-01-01T19:00",
      timeZone: "UTC",
    };
    const event = (await createEvent(env.DB, "a", parseCreateEvent(fields)))
      .event;
    const results = await Promise.allSettled([
      mutateSeries(env.DB, "a", event.id, "PATCH", {
        version: 1,
        fields: { ...fields, title: "Uno" },
      }),
      mutateSeries(env.DB, "b", event.id, "PATCH", {
        version: 1,
        fields: { ...fields, title: "Dos" },
      }),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === "rejected"),
    ).toHaveLength(1);
    expect((await readEvents(env.DB, "a")).series[0].version).toBe(2);
  });
  it("exposes authenticated version-checked mutation routes", async () => {
    await env.DB.prepare(
      "INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)",
    ).run();
    const fields = {
      title: "Ruta",
      visibility: "shared",
      startLocal: "2099-01-01T18:00",
      endLocal: "2099-01-01T19:00",
      timeZone: "UTC",
    };
    const event = (await createEvent(env.DB, "a", parseCreateEvent(fields)))
      .event;
    const local = {
      ...env,
      AUTH_MODE: "emulator" as const,
      ENVIRONMENT: "local",
      FIREBASE_PROJECT_ID: "demo-shared-task-board",
    };
    const path = `/api/events/${event.id}/occurrences/${encodeURIComponent("2099-01-01T18:00:00")}`;
    expect(
      (
        await worker.fetch(
          request("b", path, "PATCH", {
            version: 1,
            fields: { ...fields, title: "Cambio" },
          }),
          local,
        )
      ).status,
    ).toBe(200);
    expect(
      (await worker.fetch(request("a", path, "DELETE", { version: 1 }), local))
        .status,
    ).toBe(409);
    expect(
      (
        await worker.fetch(
          request("a", `/api/events/${event.id}`, "DELETE", { version: 2 }),
          local,
        )
      ).status,
    ).toBe(200);
  });
  it("replaces exceptions, advances both audiences, rejects stale and unauthorized writes, and deletes", async () => {
    await env.DB.prepare(
      "INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)",
    ).run();
    const input = {
      title: "Cena",
      visibility: "shared",
      startLocal: "2027-01-01T18:00",
      endLocal: "2027-01-01T19:00",
      timeZone: "UTC",
    };
    const event = (await createEvent(env.DB, "a", parseCreateEvent(input)))
      .event;
    await env.DB.prepare(
      "INSERT INTO event_exceptions(series_id,original_start,state) VALUES (?,?,'cancelled')",
    )
      .bind(event.id, event.startLocal)
      .run();
    await mutateSeries(env.DB, "b", event.id, "PATCH", {
      version: 1,
      fields: { ...input, title: "Nueva", visibility: "private" },
    });
    expect(await readEvents(env.DB, "a")).toMatchObject({
      revision: 2,
      series: [{ title: "Nueva", version: 2 }],
      exceptions: [],
    });
    expect(await readEvents(env.DB, "b")).toMatchObject({
      revision: 2,
      series: [],
    });
    await expect(
      mutateSeries(env.DB, "b", event.id, "DELETE", { version: 2 }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      mutateSeries(env.DB, "a", event.id, "DELETE", { version: 1 }),
    ).rejects.toMatchObject({ status: 409 });
    await mutateSeries(env.DB, "a", event.id, "DELETE", { version: 2 });
    expect((await readEvents(env.DB, "a")).series).toEqual([]);
  });
  it("moves one occurrence, preserves unrelated reminders and hides a private replacement", async () => {
    await env.DB.prepare(
      "INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)",
    ).run();
    const input = {
      title: "Cena",
      visibility: "shared",
      startLocal: "2099-01-01T18:00",
      endLocal: "2099-01-01T19:00",
      timeZone: "UTC",
      recurrence: {
        frequency: "daily",
        interval: 1,
        ending: { type: "count", count: 3 },
      },
      dstPolicy: { gap: "skip", overlap: "earlier" },
    };
    const event = (await createEvent(env.DB, "a", parseCreateEvent(input)))
      .event;
    await env.DB.prepare(
      "INSERT INTO event_reminder_jobs(id,series_id,series_version,original_start,point,recipient_uid,target_at,generated_at) VALUES ('old',?,1,'2099-01-02T18:00:00','start','b','2099-01-02T18:00:00.000Z','2098-12-01T00:00:00.000Z')",
    )
      .bind(event.id)
      .run();
    const fields = {
      title: "Privado",
      visibility: "private",
      startLocal: "2099-01-05T18:00:00",
      endLocal: "2099-01-05T19:00",
      timeZone: "UTC",
    };
    await mutateOccurrence(
      env.DB,
      "b",
      event.id,
      "2099-01-01T18:00:00",
      "PATCH",
      { version: 1, fields },
    );
    expect(await readEvents(env.DB, "b")).toMatchObject({
      revision: 2,
      exceptions: [{ type: "suppression" }],
    });
    expect(await readEvents(env.DB, "a")).toMatchObject({
      exceptions: [
        {
          type: "override",
          occurrence: { title: "Privado", startLocal: "2099-01-05T18:00:00" },
        },
      ],
    });
    expect(
      await env.DB.prepare(
        "SELECT series_version FROM event_reminder_jobs WHERE id='old'",
      ).first(),
    ).toEqual({ series_version: 2 });
    expect(
      await env.DB.prepare(
        "SELECT recipient_uid,point FROM event_reminder_jobs WHERE original_start='2099-01-01T18:00:00' ORDER BY point",
      ).all(),
    ).toMatchObject({
      results: [
        { recipient_uid: "a", point: "advance" },
        { recipient_uid: "a", point: "start" },
      ],
    });
    await expect(
      mutateOccurrence(env.DB, "b", event.id, "2099-01-01T18:00:00", "DELETE", {
        version: 2,
      }),
    ).rejects.toMatchObject({ status: 404 });
    await mutateOccurrence(
      env.DB,
      "a",
      event.id,
      "2099-01-01T18:00:00",
      "DELETE",
      { version: 2 },
    );
    expect(
      await env.DB.prepare(
        "SELECT id FROM event_reminder_jobs WHERE original_start='2099-01-01T18:00:00'",
      ).all(),
    ).toMatchObject({ results: [] });
  });
  it("delivers only the effective shared override title to eligible partners", async () => {
    await env.DB.prepare(
      "INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)",
    ).run();
    await env.DB.prepare(
      "INSERT INTO notification_registrations(id,partner_uid,endpoint,p256dh,auth,created_at,updated_at) VALUES ('r','b','https://example.test/b','key','auth','2026-01-01','2026-01-01')",
    ).run();
    const input = {
      title: "Secreto",
      visibility: "private",
      startLocal: "2099-01-01T18:00",
      endLocal: "2099-01-01T19:00",
      timeZone: "UTC",
    };
    const event = (await createEvent(env.DB, "a", parseCreateEvent(input)))
      .event;
    await mutateOccurrence(
      env.DB,
      "a",
      event.id,
      "2099-01-01T18:00:00",
      "PATCH",
      {
        version: 1,
        fields: {
          ...input,
          title: "Visible",
          visibility: "shared",
          startLocal: "2099-01-05T18:00:00",
          endLocal: "2099-01-05T19:00",
        },
      },
    );
    const now = new Date("2099-01-04T18:00:00Z");
    await fanOutEventReminders(env.DB, now);
    const payloads: string[] = [];
    await dispatchEventReminderDeliveries(env.DB, {
      now,
      transport: (delivery) => {
        payloads.push(delivery.payload);
        return Promise.resolve({ outcome: "accepted" });
      },
    });
    expect(payloads).toHaveLength(1);
    expect(JSON.parse(payloads[0])).toMatchObject({
      title: "Evento mañana",
      body: "Visible",
    });
    expect(payloads[0]).not.toContain("Secreto");
    await env.DB.prepare(
      "DELETE FROM notification_registrations WHERE id='r'",
    ).run();
  });
  it("permits a shared occurrence of a private series without revealing or granting access to its parent", async () => {
    await env.DB.prepare(
      "INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)",
    ).run();
    const privateFields = {
      title: "Padre privado",
      visibility: "private",
      startLocal: "2099-01-01T18:00",
      endLocal: "2099-01-01T19:00",
      timeZone: "UTC",
    };
    const event = (
      await createEvent(env.DB, "a", parseCreateEvent(privateFields))
    ).event;
    const sharedFields = {
      ...privateFields,
      title: "Ocurrencia compartida",
      visibility: "shared",
    };
    await mutateOccurrence(
      env.DB,
      "a",
      event.id,
      "2099-01-01T18:00:00",
      "PATCH",
      { version: 1, fields: sharedFields },
    );
    const b = await readEvents(env.DB, "b");
    expect(b.series).toEqual([]);
    expect(b.sharedOccurrences).toMatchObject([
      { title: "Ocurrencia compartida", recurrence: null },
    ]);
    expect(JSON.stringify(b)).not.toContain("Padre privado");
    await expect(
      mutateSeries(env.DB, "b", event.id, "DELETE", { version: 2 }),
    ).rejects.toMatchObject({ status: 404 });
    await mutateOccurrence(
      env.DB,
      "b",
      event.id,
      "2099-01-01T18:00:00",
      "DELETE",
      { version: 2 },
    );
    expect((await readEvents(env.DB, "b")).sharedOccurrences).toEqual([]);
  });
});
