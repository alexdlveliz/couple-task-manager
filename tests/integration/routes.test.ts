import { isBucketSnapshot } from "../../src/shared/bucket-list";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import worker from "../../src/worker/local";

const encode = (data: unknown) =>
  btoa(JSON.stringify(data))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
const now = Math.floor(Date.now() / 1000);
const token = `${encode({ alg: "none" })}.${encode({ sub: "a", aud: "demo-shared-task-board", iss: "https://securetoken.google.com/demo-shared-task-board", iat: now, auth_time: now, exp: now + 3600 })}.`;
const local = {
  ...env,
  AUTH_MODE: "emulator" as const,
  ENVIRONMENT: "local",
  FIREBASE_PROJECT_ID: "demo-shared-task-board",
};
const req = (path: string, init: RequestInit = {}) => {
  const headers = new Headers(init.headers);
  if (!headers.has("Authorization"))
    headers.set("Authorization", `Bearer ${token}`);
  return new Request(`https://example.test${path}`, {
    ...init,
    headers,
  });
};

describe("API routes", () => {
  it("validates and handles status-only PATCH on task items", async () => {
    await env.DB.prepare(
      "INSERT OR IGNORE INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)",
    ).run();
    const created = await worker.fetch(
      req("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Completar", assigneeUid: "b" }),
      }),
      local,
    );
    const body: { task: { id: string } } = await created.json();
    const path = `/api/tasks/${body.task.id}`;
    const patch = (data: unknown) =>
      worker.fetch(
        req(path, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }),
        local,
      );
    expect(
      (await worker.fetch(req(path, { method: "GET" }), local)).headers.get(
        "Allow",
      ),
    ).toBe("PUT, PATCH, DELETE");
    for (const data of [
      {},
      { status: "in_progress" },
      { status: "completed", title: "stale" },
    ])
      expect((await patch(data)).status).toBe(400);
    const response = await patch({ status: "completed" });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      task: { id: body.task.id, status: "completed", title: "Completar" },
    });
    const reopened = await patch({ status: "todo" });
    expect(reopened.status).toBe(200);
    expect(await reopened.json()).toMatchObject({
      task: { id: body.task.id, status: "todo" },
    });
    await env.DB.batch([
      env.DB.prepare("DELETE FROM notification_deliveries"),
      env.DB.prepare("DELETE FROM notification_events"),
      env.DB.prepare("DELETE FROM tasks"),
      env.DB.prepare("DELETE FROM partners"),
      env.DB.prepare(
        "UPDATE board_metadata SET revision=0,slot_1_revision=0,slot_2_revision=0 WHERE id=1",
      ),
    ]);
  });
  it("authenticates, validates writes, saves and supports conditional snapshots", async () => {
    await env.DB.prepare(
      "INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)",
    ).run();
    expect(
      (await worker.fetch(new Request("https://example.test/api/tasks"), local))
        .status,
    ).toBe(401);
    const partners = await worker.fetch(req("/api/partners"), local);
    expect(partners.status).toBe(200);
    expect(await partners.json()).toEqual({
      partners: [
        { uid: "a", displayName: "Ana" },
        { uid: "b", displayName: "Bea" },
      ],
    });
    expect(partners.headers.get("Cache-Control")).toBe("no-store");
    const created = await worker.fetch(
      req("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: " Uno ", assigneeUid: "b" }),
      }),
      local,
    );
    expect(created.status).toBe(201);
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion -- Response.json is unknown under typecheck.
    const createdBody = (await created.json()) as {
      task: { id: string; title: string };
    };
    expect(createdBody.task.title).toBe("Uno");
    const snapshot = await worker.fetch(req("/api/tasks"), local);
    expect(snapshot.status).toBe(200);
    expect(snapshot.headers.get("ETag")).toBe('"board-r1"');
    const unchanged = await worker.fetch(
      req("/api/tasks", { headers: { "If-None-Match": '"board-r1"' } }),
      local,
    );
    expect(unchanged.status).toBe(304);
    expect(unchanged.headers.get("Cache-Control")).toBe("no-store");
    const statements: string[] = [];
    const tracked = {
      ...local,
      DB: {
        prepare: (query: string) => {
          statements.push(query);
          return env.DB.prepare(query);
        },
        batch: env.DB.batch.bind(env.DB),
      } as unknown as D1Database,
    };
    expect(
      (
        await worker.fetch(
          req("/api/tasks", { headers: { "If-None-Match": '"board-r1"' } }),
          tracked,
        )
      ).status,
    ).toBe(304);
    expect(statements.some((query) => /FROM tasks/i.test(query))).toBe(false);
    const deleted = await worker.fetch(
      req(`/api/tasks/${createdBody.task.id}`, { method: "DELETE" }),
      local,
    );
    expect(deleted.status).toBe(200);
    expect(await deleted.json()).toEqual({ revision: 2 });
    expect(await (await worker.fetch(req("/api/tasks"), local)).json()).toEqual(
      { revision: 2, tasks: [] },
    );
    expect(
      (
        await worker.fetch(
          req(`/api/tasks/${createdBody.task.id}`, { method: "DELETE" }),
          local,
        )
      ).status,
    ).toBe(404);
    expect(
      (await worker.fetch(req("/api/tasks", { method: "DELETE" }), local))
        .status,
    ).toBe(405);
    expect(
      (
        await worker.fetch(
          req("/api/tasks", { method: "POST", body: "x" }),
          local,
        )
      ).status,
    ).toBe(415);
    const broken = {
      ...local,
      DB: {
        prepare: () => {
          throw new Error("D1_ERROR: local failure");
        },
      } as unknown as D1Database,
    };
    expect((await worker.fetch(req("/api/tasks"), broken)).status).toBe(503);
    await env.DB.prepare("UPDATE partners SET enabled=0 WHERE uid='a'").run();
    expect(
      (
        await worker.fetch(
          req("/api/tasks", { headers: { "If-None-Match": '"board-r1"' } }),
          local,
        )
      ).status,
    ).toBe(403);
  });
});

it("keeps private writes out of the other partner's conditional board", async () => {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM notification_deliveries"),
    env.DB.prepare("DELETE FROM notification_events"),
    env.DB.prepare("DELETE FROM tasks"),
    env.DB.prepare("DELETE FROM partners"),
    env.DB.prepare(
      "UPDATE board_metadata SET revision=0,slot_1_revision=0,slot_2_revision=0 WHERE id=1",
    ),
  ]);
  await env.DB.prepare(
    "INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)",
  ).run();
  const partnerBToken = `${encode({ alg: "none" })}.${encode({ sub: "b", aud: "demo-shared-task-board", iss: "https://securetoken.google.com/demo-shared-task-board", iat: now, auth_time: now, exp: now + 3600 })}.`;
  const bHeaders = { Authorization: `Bearer ${partnerBToken}` };
  const before = await worker.fetch(
    req("/api/tasks", { headers: bHeaders }),
    local,
  );
  const etag = before.headers.get("ETag");
  const created = await worker.fetch(
    req("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Secreta", visibility: "private" }),
    }),
    local,
  );
  expect(created.status).toBe(201);
  const body: { task: { id: string } } = await created.json();
  if (!etag) throw new Error("Expected an ETag");
  const unchanged = await worker.fetch(
    req("/api/tasks", { headers: { ...bHeaders, "If-None-Match": etag } }),
    local,
  );
  expect(unchanged.status).toBe(304);
  const hidden = await worker.fetch(
    req(`/api/tasks/${body.task.id}`, { method: "DELETE", headers: bHeaders }),
    local,
  );
  const missing = await worker.fetch(
    req("/api/tasks/missing", { method: "DELETE", headers: bHeaders }),
    local,
  );
  expect(hidden.status).toBe(404);
  expect(await hidden.json()).toEqual(await missing.json());
  const board = await worker.fetch(
    req("/api/tasks", { headers: bHeaders }),
    local,
  );
  expect(await board.json()).toMatchObject({ tasks: [] });
});

it("shares bucket ideas, handles retries and isolates the board", async () => {
  await env.DB.prepare(
    "INSERT OR IGNORE INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)",
  ).run();
  const path = "/api/bucket-list";
  const tokenFor = (sub: string) =>
    `${encode({ alg: "none" })}.${encode({ sub, aud: "demo-shared-task-board", iss: "https://securetoken.google.com/demo-shared-task-board", iat: now, auth_time: now, exp: now + 3600 })}.`;
  const call = (suffix = "", method = "GET", body?: unknown, sub = "a") =>
    worker.fetch(
      req(path + suffix, {
        method,
        headers: {
          Authorization: `Bearer ${tokenFor(sub)}`,
          "Content-Type": "application/json",
        },
        body: body === undefined ? null : JSON.stringify(body),
      }),
      local,
    );
  const boardBefore: unknown = await (
    await worker.fetch(req("/api/tasks"), local)
  ).json();
  const notificationCounts = () =>
    env.DB.batch([
      env.DB.prepare("SELECT count(*) AS count FROM notification_events"),
      env.DB.prepare("SELECT count(*) AS count FROM notification_deadlines"),
    ]);
  const notificationsBefore = (await notificationCounts()).map(
    ({ results }) => results,
  );
  const id = crypto.randomUUID();
  const idea = {
    title: " Antigua ",
    category: "comida",
    budget: "Q150 por persona",
    links: [{ url: "https://example.org" }],
  };
  expect((await call("", "GET", undefined, "outsider")).status).toBe(403);
  for (const [suffix, method, body] of [
    [`/${id}`, "PUT", idea],
    [`/${id}/completion`, "PUT", { completed: true }],
    [`/${id}`, "DELETE", undefined],
  ] as const) {
    expect((await call(suffix, method, body, "outsider")).status).toBe(403);
    expect(
      (
        await worker.fetch(
          new Request(`https://example.test${path}${suffix}`, { method }),
          local,
        )
      ).status,
    ).toBe(401);
    expect((await call(suffix, method, body)).status).toBe(404);
  }
  expect(
    (
      await call("", "POST", {
        id,
        ...idea,
        links: [{ url: "javascript:alert(1)" }],
      })
    ).status,
  ).toBe(400);
  expect((await call("", "POST", { id, ...idea })).status).toBe(201);
  expect(
    (await call(`/${id}`, "PUT", { ...idea, title: " " }, "b")).status,
  ).toBe(400);
  expect(
    (await call(`/${id}/completion`, "PUT", { completed: "yes" }, "b")).status,
  ).toBe(400);
  expect(await (await call("", "POST", { id, ...idea })).json()).toEqual({
    revision: 1,
  });
  const snapshot = await call("", "GET", undefined, "b");
  expect(snapshot.headers.get("ETag")).toBe('"bucket-r1"');
  expect(await snapshot.json()).toMatchObject({
    entries: [{ id, title: "Antigua", completedAt: null }],
  });
  expect(
    (
      await worker.fetch(
        req(path, { headers: { "If-None-Match": '"bucket-r1"' } }),
        local,
      )
    ).status,
  ).toBe(304);
  expect(
    await (
      await call(`/${id}/completion`, "PUT", { completed: true }, "b")
    ).json(),
  ).toEqual({ revision: 2 });
  expect(
    await (await call(`/${id}/completion`, "PUT", { completed: true })).json(),
  ).toEqual({ revision: 2 });
  const completed: unknown = await (await call()).json();
  if (!isBucketSnapshot(completed))
    throw new Error("Expected a bucket snapshot");
  const completedAt = completed.entries[0].completedAt;
  const createdAt = completed.entries[0].createdAt;
  expect(
    (await call(`/${id}`, "PUT", { ...idea, links: [] }, "b")).status,
  ).toBe(200);
  const edited: unknown = await (await call()).json();
  expect(edited).toMatchObject({ entries: [{ links: [] }] });
  if (!isBucketSnapshot(edited)) throw new Error("Expected a bucket snapshot");
  expect(typeof edited.entries[0].completedAt).toBe("string");
  expect(edited.entries[0].completedAt).toBe(completedAt);
  expect(edited.entries[0].createdAt).toBe(createdAt);
  expect(
    await (await call(`/${id}`, "PUT", { ...idea, links: [] }, "b")).json(),
  ).toEqual({ revision: 3 });
  expect(
    (await call(`/${id}/completion`, "PUT", { completed: false })).status,
  ).toBe(200);
  expect(
    await (
      await call(`/${id}/completion`, "PUT", { completed: false }, "b")
    ).json(),
  ).toEqual({ revision: 4 });
  expect((await call(`/${id}`, "DELETE", undefined, "b")).status).toBe(200);
  expect((await call("", "POST", { id, ...idea })).status).toBe(404);
  expect(await (await call()).json()).toEqual({ revision: 5, entries: [] });
  expect(await (await worker.fetch(req("/api/tasks"), local)).json()).toEqual(
    boardBefore,
  );
  expect((await notificationCounts()).map(({ results }) => results)).toEqual(
    notificationsBefore,
  );
});

it("allows each partner to edit, change completion and delete without task side effects", async () => {
  await env.DB.prepare(
    "INSERT OR IGNORE INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)",
  ).run();
  const before = await env.DB.batch([
    env.DB.prepare("SELECT * FROM tasks ORDER BY id"),
    env.DB.prepare("SELECT * FROM notification_events ORDER BY id"),
    env.DB.prepare("SELECT * FROM notification_deadlines ORDER BY task_id"),
    env.DB.prepare(
      "SELECT * FROM notification_overdue_dedup ORDER BY task_id, cycle_id, recipient_uid",
    ),
  ]);
  for (const sub of ["a", "b"]) {
    const id = crypto.randomUUID();
    const bearer = `${encode({ alg: "none" })}.${encode({ sub, aud: "demo-shared-task-board", iss: "https://securetoken.google.com/demo-shared-task-board", iat: now, auth_time: now, exp: now + 3600 })}.`;
    const call = (path: string, method: string, body?: unknown) =>
      worker.fetch(
        req(`/api/bucket-list${path}`, {
          method,
          headers: {
            Authorization: `Bearer ${bearer}`,
            "Content-Type": "application/json",
          },
          body: body === undefined ? null : JSON.stringify(body),
        }),
        local,
      );
    const idea = { id, title: "Idea", category: "planes", links: [] };
    expect((await call("", "POST", idea)).status).toBe(201);
    expect(
      (await call(`/${id}`, "PUT", { ...idea, title: "Editada" })).status,
    ).toBe(200);
    expect(
      (await call(`/${id}/completion`, "PUT", { completed: true })).status,
    ).toBe(200);
    expect(
      (await call(`/${id}/completion`, "PUT", { completed: false })).status,
    ).toBe(200);
    expect((await call(`/${id}`, "DELETE")).status).toBe(200);
    expect((await call("", "POST", idea)).status).toBe(404);
    expect((await call(`/${id}`, "DELETE")).status).toBe(404);
  }
  const after = await env.DB.batch([
    env.DB.prepare("SELECT * FROM tasks ORDER BY id"),
    env.DB.prepare("SELECT * FROM notification_events ORDER BY id"),
    env.DB.prepare("SELECT * FROM notification_deadlines ORDER BY task_id"),
    env.DB.prepare(
      "SELECT * FROM notification_overdue_dedup ORDER BY task_id, cycle_id, recipient_uid",
    ),
  ]);
  expect(after.map(({ results }) => results)).toEqual(
    before.map(({ results }) => results),
  );
});

it("validates bucket creates and returns ordered authenticated snapshots", async () => {
  await env.DB.prepare(
    "INSERT OR IGNORE INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)",
  ).run();
  const path = "/api/bucket-list";
  const auth = (sub: string) =>
    `${encode({ alg: "none" })}.${encode({ sub, aud: "demo-shared-task-board", iss: "https://securetoken.google.com/demo-shared-task-board", iat: now, auth_time: now, exp: now + 3600 })}.`;
  const post = (body: unknown, sub = "a") =>
    worker.fetch(
      req(path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${auth(sub)}`,
        },
        body: JSON.stringify(body),
      }),
      local,
    );
  expect(
    (await worker.fetch(new Request(`https://example.test${path}`), local))
      .status,
  ).toBe(401);
  const first = "00000000-0000-4000-8000-000000000001";
  const second = "00000000-0000-4000-8000-000000000002";
  expect(
    (
      await worker.fetch(
        new Request(`https://example.test${path}`, { method: "POST" }),
        local,
      )
    ).status,
  ).toBe(401);
  expect(
    (
      await post(
        { id: first, title: "Idea", category: "comida", links: [] },
        "outsider",
      )
    ).status,
  ).toBe(403);
  const invalid = await post({
    id: first,
    title: " ",
    category: "comida",
    links: [],
  });
  expect(invalid.status).toBe(400);
  expect(await invalid.json()).toMatchObject({
    error: { message: "Escribe un título." },
  });
  expect(
    (
      await post({
        id: first,
        title: "x".repeat(65536),
        category: "comida",
        links: [],
      })
    ).status,
  ).toBe(413);
  const initialTag = (await worker.fetch(req(path), local)).headers.get("ETag");
  expect(
    (await post({ id: first, title: "Primera", category: "comida", links: [] }))
      .status,
  ).toBe(201);
  const firstTag = (await worker.fetch(req(path), local)).headers.get("ETag");
  expect(firstTag).not.toBe(initialTag);
  expect(
    (
      await post({
        id: first,
        title: "Reemplazo",
        category: "viajes",
        links: [],
      })
    ).status,
  ).toBe(200);
  expect((await worker.fetch(req(path), local)).headers.get("ETag")).toBe(
    firstTag,
  );
  expect(
    (
      await post(
        {
          id: second,
          title: "Segunda",
          category: "viajes",
          links: [],
        },
        "b",
      )
    ).status,
  ).toBe(201);
  expect((await worker.fetch(req(path), local)).headers.get("ETag")).not.toBe(
    firstTag,
  );
  await env.DB.prepare(
    "UPDATE bucket_list_entries SET created_at = ? WHERE id IN (?, ?)",
  )
    .bind("2026-01-01T00:00:00.000Z", first, second)
    .run();
  const response = await worker.fetch(req(path), local);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  const data: unknown = await response.json();
  expect(data).toMatchObject({
    entries: [
      { id: second, title: "Segunda" },
      { id: first, title: "Primera" },
    ],
  });
});
