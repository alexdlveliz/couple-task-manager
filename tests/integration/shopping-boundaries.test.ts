import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  cleanupShopping,
  setupShoppingPartners,
  shoppingFetch,
  shoppingRequest,
  shoppingEnv,
} from "./shopping-fixtures";
import worker from "../../src/worker/local";

describe("shopping boundaries", () => {
  beforeEach(setupShoppingPartners);
  afterEach(cleanupShopping);

  it("rejects unauthenticated and nonpartner requests across shopping routes without changing data", async () => {
    const id = crypto.randomUUID();
    const routes: [string, string][] = [
      ["", "GET"],
      ["/lists", "POST"],
      [`/lists/${id}`, "PATCH"],
      [`/lists/${id}/items`, "POST"],
      [`/lists/${id}/items/${id}`, "PATCH"],
      [`/lists/${id}/items/${id}`, "DELETE"],
      [`/lists/${id}/items/${id}/checked`, "PUT"],
      [`/lists/${id}/finish`, "POST"],
      ["/templates", "POST"],
      [`/templates/${id}`, "PATCH"],
      [`/templates/${id}`, "DELETE"],
      [`/templates/${id}/items`, "POST"],
      [`/templates/${id}/items/${id}`, "PATCH"],
      [`/templates/${id}/items/${id}`, "DELETE"],
    ];
    for (const [path, method] of routes) {
      expect((await shoppingFetch("outsider", path, { method })).status).toBe(
        403,
      );
      const request = shoppingRequest("shopping-a", path, { method });
      request.headers.delete("Authorization");
      expect((await worker.fetch(request, shoppingEnv)).status).toBe(401);
    }
    expect(await (await shoppingFetch("shopping-a")).json()).toEqual({
      revision: 0,
      collections: [],
    });
  });

  it("does not create notification or reminder records when shopping changes", async () => {
    const tables = [
      "notification_events",
      "notification_deliveries",
      "notification_deadlines",
      "notification_overdue_dedup",
      "event_reminder_jobs",
      "event_reminder_deliveries",
    ];
    const counts = async () =>
      Promise.all(
        tables.map(
          async (table) =>
            (
              await env.DB.prepare(
                `SELECT COUNT(*) AS count FROM ${table}`,
              ).first<{ count: number }>()
            )?.count,
        ),
      );
    const before = await counts();
    const created = await shoppingFetch("shopping-a", "/lists", {
      method: "POST",
      body: JSON.stringify({ name: "Temporal" }),
    });
    expect(created.status).toBe(201);
    const { id }: { id: string } = await created.json();
    expect(
      (
        await shoppingFetch("shopping-b", `/lists/${id}/items`, {
          method: "POST",
          body: JSON.stringify({
            name: "Pan",
            quantity: null,
            measure: null,
            customMeasure: null,
            note: null,
          }),
        })
      ).status,
    ).toBe(201);
    const snapshot: {
      collections: { id: string; version: number; items: { id: string }[] }[];
    } = await (await shoppingFetch("shopping-a")).json();
    const list = snapshot.collections.find((entry) => entry.id === id);
    expect(list).toBeDefined();
    const itemId = list?.items[0]?.id;
    expect(itemId).toBeDefined();
    const checked = await shoppingFetch(
      "shopping-b",
      `/lists/${id}/items/${String(itemId)}/checked`,
      {
        method: "PUT",
        body: JSON.stringify({
          checked: true,
          streamId: crypto.randomUUID(),
          sequence: 1,
        }),
      },
    );
    expect(checked.status).toBe(200);
    const updated: { collections: { id: string; version: number }[] } = await (
      await shoppingFetch("shopping-a")
    ).json();
    const version = updated.collections.find(
      (entry) => entry.id === id,
    )?.version;
    const copied = await shoppingFetch("shopping-a", "/templates", {
      method: "POST",
      body: JSON.stringify({
        name: "Plantilla temporal",
        sourceId: id,
        sourceVersion: version,
      }),
    });
    expect(copied.status).toBe(201);
    const { id: templateId }: { id: string } = await copied.json();
    const finish = await shoppingFetch("shopping-b", `/lists/${id}/finish`, {
      method: "POST",
      body: JSON.stringify({ version, confirmIncomplete: false }),
    });
    expect(finish.status).toBe(200);
    const current: { collections: { id: string; version: number }[] } = await (
      await shoppingFetch("shopping-a")
    ).json();
    const templateVersion = current.collections.find(
      (entry) => entry.id === templateId,
    )?.version;
    expect(
      (
        await shoppingFetch("shopping-a", `/templates/${templateId}`, {
          method: "DELETE",
          headers: { "If-Match": `"${String(templateVersion)}"` },
        })
      ).status,
    ).toBe(200);
    expect(await counts()).toEqual(before);
  });
});
