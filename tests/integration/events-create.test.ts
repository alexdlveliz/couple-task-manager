import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import worker from "../../src/worker/local";

const encode = (data: unknown) =>
  btoa(JSON.stringify(data))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
const request = (uid: string, init: RequestInit = {}, path = "/api/events") => {
  const now = Math.floor(Date.now() / 1000);
  const token = `${encode({ alg: "none" })}.${encode({ sub: uid, aud: "demo-shared-task-board", iss: "https://securetoken.google.com/demo-shared-task-board", iat: now, auth_time: now, exp: now + 3600 })}.`;
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body) headers.set("Content-Type", "application/json");
  return new Request(`https://example.test${path}`, { ...init, headers });
};
const local = {
  ...env,
  AUTH_MODE: "emulator" as const,
  ENVIRONMENT: "local",
  FIREBASE_PROJECT_ID: "demo-shared-task-board",
};
const fields = {
  title: "Cena",
  visibility: "shared",
  startLocal: "2026-12-16T18:00",
  endLocal: "2026-12-16T19:00",
  timeZone: "America/Guatemala",
};

describe("event collection", () => {
  it("persists a recurrence and its DST policy in the authorized snapshot", async () => {
    await env.DB.prepare(
      "INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)",
    ).run();
    const recurrence = {
      frequency: "weekly",
      interval: 2,
      weekdays: [3, 5],
      ending: { type: "count", count: 5 },
    };
    const dstPolicy = { gap: "skip", overlap: "later" };
    for (const invalid of [
      { recurrence: { ...recurrence, weekdays: [5] }, dstPolicy },
      { recurrence: { ...recurrence, interval: 0 }, dstPolicy },
      {
        recurrence: {
          ...recurrence,
          ending: { type: "until", untilDate: "2026-12-15" },
        },
        dstPolicy,
      },
    ]) {
      expect(
        (
          await worker.fetch(
            request("a", {
              method: "POST",
              body: JSON.stringify({ ...fields, ...invalid }),
            }),
            local,
          )
        ).status,
      ).toBe(400);
    }
    const response = await worker.fetch(
      request("a", {
        method: "POST",
        body: JSON.stringify({ ...fields, recurrence, dstPolicy }),
      }),
      local,
    );
    expect(response.status).toBe(201);
    const snapshot = await worker.fetch(request("b"), local);
    expect(await snapshot.json()).toMatchObject({
      series: [
        {
          recurrence: { ...recurrence, weekdays: [4, 6] },
          dstPolicy: { gap: "forward", overlap: "earlier" },
          timeZone: "UTC",
          startLocal: "2026-12-17T00:00:00",
        },
      ],
    });
    const privateResponse = await worker.fetch(
      request("a", {
        method: "POST",
        body: JSON.stringify({
          ...fields,
          title: "Solo yo",
          visibility: "private",
          recurrence,
          dstPolicy,
        }),
      }),
      local,
    );
    expect(privateResponse.status).toBe(201);
    const otherSnapshot: { series: { title: string }[] } = await (
      await worker.fetch(request("b"), local)
    ).json();
    expect(otherSnapshot.series.map((event) => event.title)).toEqual(["Cena"]);
    const ownSnapshot: { series: { title: string }[] } = await (
      await worker.fetch(request("a"), local)
    ).json();
    expect(ownSnapshot.series.map((event) => event.title)).toContain("Solo yo");
    await env.DB.batch([
      env.DB.prepare("DELETE FROM event_series"),
      env.DB.prepare("DELETE FROM event_viewer_revisions"),
      env.DB.prepare("DELETE FROM partners"),
    ]);
  });
  it("filters private events, tracks per-viewer revisions and rejects untrusted input", async () => {
    await env.DB.prepare(
      "INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)",
    ).run();
    const create = (body: unknown) =>
      worker.fetch(
        request("a", { method: "POST", body: JSON.stringify(body) }),
        local,
      );
    expect((await create({ ...fields, creatorUid: "b" })).status).toBe(400);
    expect((await create({ ...fields, title: " " })).status).toBe(400);
    expect(
      (
        await worker.fetch(
          new Request("https://example.test/api/events"),
          local,
        )
      ).status,
    ).toBe(401);
    expect((await create(fields)).status).toBe(201);
    const privateResponse = await create({
      ...fields,
      title: "Privado",
      visibility: "private",
    });
    expect(privateResponse.status).toBe(201);
    const privateBody: { event: { id: string } } = await privateResponse.json();
    const hidden = await worker.fetch(
      request("b", {}, `/api/events/${privateBody.event.id}`),
      local,
    );
    const missing = await worker.fetch(
      request("b", {}, "/api/events/nonexistent"),
      local,
    );
    expect(hidden.status).toBe(404);
    expect(await hidden.json()).toEqual(await missing.json());
    expect(missing.status).toBe(404);
    const a = await worker.fetch(request("a"), local);
    const b = await worker.fetch(request("b"), local);
    expect(a.headers.get("Cache-Control")).toBe("no-store");
    expect(await a.json()).toMatchObject({
      revision: 2,
      exceptions: [],
      sharedOccurrences: [],
      series: expect.arrayContaining([
        expect.objectContaining({ title: "Cena" }) as unknown,
        expect.objectContaining({ title: "Privado" }) as unknown,
      ]) as unknown,
    });
    expect(await b.json()).toMatchObject({
      revision: 1,
      series: [{ title: "Cena" }],
    });
    const conditional = await worker.fetch(
      request("b", {
        headers: { "If-None-Match": b.headers.get("ETag") ?? "" },
      }),
      local,
    );
    expect(conditional.status).toBe(304);
    expect((await worker.fetch(request("outsider"), local)).status).toBe(403);
    await env.DB.prepare("UPDATE partners SET enabled=0 WHERE uid='b'").run();
    const response = await worker.fetch(
      request("a", { method: "POST", body: JSON.stringify(fields) }),
      local,
    );
    expect(response.status).toBe(201);
    await env.DB.prepare("UPDATE partners SET enabled=1 WHERE uid='b'").run();
    const snapshot = await worker.fetch(request("b"), local);
    expect(snapshot.headers.get("ETag")).toBe('"events-r2"');
    expect(await snapshot.json()).toMatchObject({ revision: 2 });
    const createB = (body: unknown) =>
      worker.fetch(
        request("b", { method: "POST", body: JSON.stringify(body) }),
        local,
      );
    expect(
      (await createB({ ...fields, title: "Plan compartido de B" })).status,
    ).toBe(201);
    expect(
      (
        await createB({
          ...fields,
          title: "Plan privado de B",
          visibility: "private",
        })
      ).status,
    ).toBe(201);
    const aSnapshot: {
      revision: number;
      series: { title: string; creatorUid: string }[];
    } = await (await worker.fetch(request("a"), local)).json();
    expect(aSnapshot.revision).toBe(4);
    expect(aSnapshot.series).toContainEqual(
      expect.objectContaining({
        title: "Plan compartido de B",
        creatorUid: "b",
      }),
    );
    expect(
      aSnapshot.series.some((entry) => entry.title === "Plan privado de B"),
    ).toBe(false);
    const bSnapshot: { revision: number; series: { title: string }[] } = await (
      await worker.fetch(request("b"), local)
    ).json();
    expect(bSnapshot.revision).toBe(4);
    expect(
      bSnapshot.series.some((entry) => entry.title === "Plan privado de B"),
    ).toBe(true);
  });
});
