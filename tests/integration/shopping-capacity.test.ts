import { env } from "cloudflare:workers";
import { afterEach, beforeEach, expect, it } from "vitest";
import worker from "../../src/worker/local";
import {
  cleanupShopping,
  setupShoppingPartners,
  shoppingFetch,
  shoppingRequest,
  shoppingEnv,
} from "./shopping-fixtures";

beforeEach(setupShoppingPartners);
afterEach(cleanupShopping);

it("characterizes local shopping reads and 200 checks on the planned dataset", async () => {
  const ids = Array.from({ length: 20 }, () => crypto.randomUUID());
  const items = Array.from({ length: 20 }, () =>
    Array.from({ length: 50 }, () => crypto.randomUUID()),
  );
  for (const [i, id] of ids.entries()) {
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO shopping_collections (id,kind,name) VALUES (?, ?, ?)",
      ).bind(id, i < 10 ? "list" : "template", `Fixture ${String(i)}`),
      ...items[i].map((item, n) =>
        env.DB.prepare(
          "INSERT INTO shopping_items (id,collection_id,name,checked) VALUES (?, ?, ?, ?)",
        ).bind(item, id, `Producto ${String(n)}`, i < 10 ? 0 : null),
      ),
    ]);
  }
  const queries = await env.DB.batch([
    env.DB.prepare(
      "SELECT revision FROM shopping_revision WHERE singleton = 1",
    ),
    env.DB.prepare(
      "SELECT id, kind, name, name_version AS nameVersion, version FROM shopping_collections ORDER BY id",
    ),
    env.DB.prepare(
      "SELECT id, collection_id AS collectionId, name, quantity, measure, custom_measure AS customMeasure, note, checked, detail_version AS detailVersion FROM shopping_items ORDER BY id",
    ),
  ]);
  const first = await shoppingFetch("shopping-a");
  expect(first.status).toBe(200);
  const bytes = new TextEncoder().encode(await first.text()).byteLength;
  const streams = [crypto.randomUUID(), crypto.randomUUID()];
  const latencies: number[] = [];
  let mutationRowsRead = 0;
  let mutationRowsWritten = 0;
  const measuredDb = new Proxy(env.DB, {
    get(target, property) {
      if (property === "batch")
        return async (statements: D1PreparedStatement[]) => {
          const results = await target.batch(statements);
          for (const result of results) {
            mutationRowsRead += result.meta.rows_read;
            mutationRowsWritten += result.meta.rows_written;
          }
          return results;
        };
      const value: unknown = Reflect.get(target, property, target);
      return typeof value === "function"
        ? (value.bind(target) as unknown)
        : value;
    },
  });
  for (let n = 0; n < 200; n++) {
    const account = n % 2;
    const start = performance.now();
    const response = await worker.fetch(
      shoppingRequest(
        account ? "shopping-b" : "shopping-a",
        `/lists/${ids[0]}/items/${items[0][0]}/checked`,
        {
          method: "PUT",
          body: JSON.stringify({
            checked: n % 2 === 0,
            streamId: streams[account],
            sequence: Math.floor(n / 2) + 1,
          }),
        },
      ),
      { ...shoppingEnv, DB: measuredDb },
    );
    expect(response.status).toBe(200);
    latencies.push(performance.now() - start);
  }
  const latest = await shoppingFetch("shopping-b");
  const tag = latest.headers.get("ETag");
  expect(tag).not.toBeNull();
  const unchanged = await shoppingFetch("shopping-b", "", {
    headers: { "If-None-Match": tag ?? "" },
  });
  expect(unchanged.status).toBe(304);
  const sorted = [...latencies].sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      dataset: { lists: 10, templates: 10, items: 1000 },
      snapshotBytes: bytes,
      queryMeta: queries.map((q) => q.meta),
      checks: latencies.length,
      mutationRowsRead,
      mutationRowsWritten,
      checkP50Ms: sorted[99],
      checkP95Ms: sorted[189],
      checkMaxMs: sorted[199],
      unchangedStatus: unchanged.status,
    }),
  );
});
