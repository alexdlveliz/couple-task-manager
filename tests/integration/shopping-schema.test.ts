import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

describe("shopping schema", () => {
  it("enforces valid collections and isolates cascading items", async () => {
    await env.DB.prepare(
      "INSERT INTO shopping_collections (id,kind,name) VALUES ('list-a','list','Compras'),('list-b','list','Compras')",
    ).run();
    await expect(
      env.DB.prepare(
        "INSERT INTO shopping_collections (id,kind,name) VALUES ('bad','list',' ')",
      ).run(),
    ).rejects.toThrow();
    await env.DB.prepare(
      "INSERT INTO shopping_items (id,collection_id,name,checked) VALUES ('item-a','list-a','Pan',0),('item-b','list-b','Pan',0)",
    ).run();
    const before = await env.DB.prepare(
      "SELECT revision FROM shopping_revision WHERE singleton=1",
    ).first<{ revision: number }>();
    await env.DB.prepare(
      "DELETE FROM shopping_collections WHERE id='list-a'",
    ).run();
    const after = await env.DB.prepare(
      "SELECT revision FROM shopping_revision WHERE singleton=1",
    ).first<{ revision: number }>();
    expect(after?.revision).toBe((before?.revision ?? 0) + 1);
    const rows = await env.DB.prepare(
      "SELECT id FROM shopping_items ORDER BY id",
    ).all<{ id: string }>();
    expect(rows.results).toEqual([{ id: "item-b" }]);
    await env.DB.prepare("DELETE FROM shopping_collections").run();
  });
});

it("enforces item kind, custom measures and stream cursor constraints", async () => {
  await env.DB.prepare(
    "INSERT INTO shopping_collections (id,kind,name) VALUES ('template','template','Plantilla'),('list','list','Lista')",
  ).run();
  try {
    await expect(
      env.DB.prepare(
        "INSERT INTO shopping_items (id,collection_id,name,checked) VALUES ('bad-template','template','Pan',0)",
      ).run(),
    ).rejects.toThrow();
    await expect(
      env.DB.prepare(
        "INSERT INTO shopping_items (id,collection_id,name,checked) VALUES ('bad-list','list','Pan',NULL)",
      ).run(),
    ).rejects.toThrow();
    await expect(
      env.DB.prepare(
        "INSERT INTO shopping_items (id,collection_id,name,checked,measure) VALUES ('bad-other','list','Pan',0,'Otro')",
      ).run(),
    ).rejects.toThrow();
    await env.DB.prepare(
      "INSERT INTO shopping_items (id,collection_id,name,checked,measure,custom_measure) VALUES ('good','list','Pan',0,'Otro','bolsa')",
    ).run();
    await expect(
      env.DB.prepare(
        "INSERT INTO shopping_streams (partner_uid,stream_id,last_sequence) VALUES ('a','s',-1)",
      ).run(),
    ).rejects.toThrow();
    await env.DB.prepare(
      "INSERT INTO shopping_streams (partner_uid,stream_id) VALUES ('a','s')",
    ).run();
    await env.DB.prepare(
      "DELETE FROM shopping_collections WHERE id='list'",
    ).run();
    expect(
      await env.DB.prepare(
        "SELECT last_sequence FROM shopping_streams WHERE partner_uid='a' AND stream_id='s'",
      ).first(),
    ).toEqual({ last_sequence: 0 });
  } finally {
    await env.DB.prepare(
      "DELETE FROM shopping_collections WHERE id IN ('list','template')",
    ).run();
    await env.DB.prepare(
      "DELETE FROM shopping_streams WHERE partner_uid='a' AND stream_id='s'",
    ).run();
  }
});

it("applies shopping migrations to a populated board without changing existing tasks", async () => {
  await env.DB.prepare(
    "INSERT INTO partners (slot,uid,display_name,enabled) VALUES (1,'migration-a','Ana',1)",
  ).run();
  await env.DB.prepare(
    "INSERT INTO tasks (id,title,assignee_uid,status,created_at,updated_at) VALUES ('migration-task','Tarea','migration-a','todo','2026-01-01','2026-01-01')",
  ).run();
  await env.DB.batch([
    env.DB.prepare("DROP TABLE shopping_streams"),
    env.DB.prepare("DROP TABLE shopping_items"),
    env.DB.prepare("DROP TABLE shopping_collections"),
    env.DB.prepare("DROP TABLE shopping_revision"),
  ]);
  for (const name of ["0012_shopping.sql", "0013_shopping_streams.sql"]) {
    const migration = env.TEST_MIGRATIONS.find((m) => m.name === name);
    if (!migration) throw new Error(`Missing ${name}`);
    await env.DB.batch(migration.queries.map((query) => env.DB.prepare(query)));
  }
  expect(
    await env.DB.prepare(
      "SELECT title FROM tasks WHERE id='migration-task'",
    ).first(),
  ).toEqual({ title: "Tarea" });
  expect(
    await env.DB.prepare(
      "SELECT revision FROM shopping_revision WHERE singleton=1",
    ).first(),
  ).toEqual({ revision: 0 });
  await env.DB.prepare("DELETE FROM tasks WHERE id='migration-task'").run();
  await env.DB.prepare("DELETE FROM partners WHERE uid='migration-a'").run();
});
