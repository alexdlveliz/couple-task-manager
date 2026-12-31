import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  cleanupShopping,
  setupShoppingPartners,
  shoppingFetch,
} from "./shopping-fixtures";
const json = (method: string, body: unknown) => ({
  method,
  body: JSON.stringify(body),
});
describe("shopping list writes", () => {
  beforeEach(setupShoppingPartners);
  afterEach(cleanupShopping);
  it("rejects non-numeric quantities on list and template item writes", async () => {
    for (const kind of ["lists", "templates"]) {
      const collection = await shoppingFetch(
        "shopping-a",
        `/${kind}`,
        json("POST", { name: "Prueba" }),
      );
      expect(collection.status).toBe(201);
      const { id }: { id: string } = await collection.json();
      const path = `/${kind}/${id}/items`;
      expect(
        (
          await shoppingFetch(
            "shopping-a",
            path,
            json("POST", { name: "Pan", quantity: "2kg" }),
          )
        ).status,
      ).toBe(400);
      const created = await shoppingFetch(
        "shopping-a",
        path,
        json("POST", { name: "Pan", quantity: "12" }),
      );
      expect(created.status).toBe(201);
      const item: { id: string } = await created.json();
      expect(
        (
          await shoppingFetch(
            "shopping-a",
            `${path}/${item.id}`,
            json("PATCH", { name: "Pan", quantity: "1.5", detailVersion: 1 }),
          )
        ).status,
      ).toBe(400);
    }
  });
  it("shares lists and guards item details independently of checks", async () => {
    const created = await shoppingFetch(
      "shopping-a",
      "/lists",
      json("POST", { name: " Mercado " }),
    );
    expect(created.status).toBe(201);
    const createdBody: { id: string } = await created.json();
    const { id } = createdBody;
    const itemResponse = await shoppingFetch(
      "shopping-b",
      `/lists/${id}/items`,
      json("POST", {
        name: "Pan",
        quantity: null,
        measure: null,
        customMeasure: null,
        note: null,
      }),
    );
    expect(itemResponse.status).toBe(201);
    const item: { id: string } = await itemResponse.json();
    const streamId = crypto.randomUUID();
    const check = json("PUT", { checked: true, streamId, sequence: 1 });
    expect(
      (
        await shoppingFetch(
          "shopping-a",
          `/lists/${id}/items/${item.id}/checked`,
          check,
        )
      ).status,
    ).toBe(200);
    const edit = {
      name: "Pan",
      quantity: "2",
      measure: null,
      customMeasure: null,
      note: null,
      detailVersion: 1,
    };
    expect(
      (
        await shoppingFetch(
          "shopping-b",
          `/lists/${id}/items/${item.id}`,
          json("PATCH", edit),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await shoppingFetch(
          "shopping-a",
          `/lists/${id}/items/${item.id}`,
          json("PATCH", edit),
        )
      ).status,
    ).toBe(409);
    expect(
      (
        await shoppingFetch(
          "shopping-a",
          `/lists/${id}/items/${item.id}/checked`,
          check,
        )
      ).status,
    ).toBe(200);
    const snapshot = await (await shoppingFetch("shopping-b")).json();
    expect(snapshot).toMatchObject({
      revision: 4,
      collections: [
        {
          name: "Mercado",
          items: [
            { name: "Pan", quantity: "2", checked: true, detailVersion: 2 },
          ],
        },
      ],
    });
  });
});

it("consumes missing checks and rejects gaps without changing revision", async () => {
  await setupShoppingPartners();
  try {
    const streamId = crypto.randomUUID();
    const listId = crypto.randomUUID();
    const itemId = crypto.randomUUID();
    const path = `/lists/${listId}/items/${itemId}/checked`;
    expect(
      (
        await shoppingFetch(
          "shopping-a",
          path,
          json("PUT", { checked: true, streamId, sequence: 2 }),
        )
      ).status,
    ).toBe(409);
    const missing = await shoppingFetch(
      "shopping-a",
      path,
      json("PUT", { checked: true, streamId, sequence: 1 }),
    );
    expect(await missing.json()).toEqual({
      sequence: 1,
      revision: 0,
      outcome: "missing",
    });
    const retry = await shoppingFetch(
      "shopping-a",
      path,
      json("PUT", { checked: true, streamId, sequence: 1 }),
    );
    expect(await retry.json()).toEqual({
      sequence: 1,
      revision: 0,
      outcome: "missing",
    });
    expect(
      (
        await shoppingFetch(
          "outsider",
          "/lists",
          json("POST", { name: "denegada" }),
        )
      ).status,
    ).toBe(403);
  } finally {
    await cleanupShopping();
  }
});

it("rejects invalid writes and wrong parents and preserves later partner checks on retry", async () => {
  await setupShoppingPartners();
  try {
    expect(
      (await shoppingFetch("shopping-a", "/lists", json("POST", { name: " " })))
        .status,
    ).toBe(400);
    expect(
      (
        await shoppingFetch(
          "shopping-a",
          "/lists",
          json("POST", { name: "Lista", extra: true }),
        )
      ).status,
    ).toBe(400);
    const first: { id: string } = await (
      await shoppingFetch("shopping-a", "/lists", json("POST", { name: "Uno" }))
    ).json();
    const second: { id: string } = await (
      await shoppingFetch("shopping-b", "/lists", json("POST", { name: "Dos" }))
    ).json();
    expect(
      (
        await shoppingFetch(
          "shopping-a",
          `/lists/${first.id}/items`,
          json("POST", { name: "Pan", measure: "Otro", customMeasure: " " }),
        )
      ).status,
    ).toBe(400);
    const item: { id: string } = await (
      await shoppingFetch(
        "shopping-a",
        `/lists/${first.id}/items`,
        json("POST", { name: "Pan" }),
      )
    ).json();
    expect(
      (
        await shoppingFetch(
          "shopping-b",
          `/lists/${second.id}/items/${item.id}`,
          json("PATCH", { name: "Otro", detailVersion: 1 }),
        )
      ).status,
    ).toBe(404);
    const path = `/lists/${first.id}/items/${item.id}/checked`;
    const a = { checked: true, streamId: crypto.randomUUID(), sequence: 1 };
    const b = { checked: false, streamId: crypto.randomUUID(), sequence: 1 };
    expect(
      (
        await shoppingFetch("shopping-a", path, {
          method: "DELETE",
          headers: { "If-Match": '"1"' },
        })
      ).status,
    ).toBe(405);
    expect(
      (await shoppingFetch("shopping-a", path, json("PUT", a))).status,
    ).toBe(200);
    expect(
      (await shoppingFetch("shopping-b", path, json("PUT", b))).status,
    ).toBe(200);
    const beforeNoop: { revision: number } = await (
      await shoppingFetch("shopping-b")
    ).json();
    const noop: { revision: number; outcome: string } = await (
      await shoppingFetch(
        "shopping-b",
        path,
        json("PUT", { ...b, sequence: 2 }),
      )
    ).json();
    expect(noop).toMatchObject({
      revision: beforeNoop.revision,
      outcome: "applied",
    });
    expect(
      (await shoppingFetch("shopping-a", path, json("PUT", a))).status,
    ).toBe(200);
    const snapshot: {
      collections: { id: string; items: { checked: boolean }[] }[];
    } = await (await shoppingFetch("shopping-b")).json();
    expect(
      snapshot.collections.find((c) => c.id === first.id)?.items[0].checked,
    ).toBe(false);
    expect(
      (
        await shoppingFetch(
          "shopping-a",
          `/lists/${first.id}/items/${item.id}`,
          { method: "DELETE", headers: { "If-Match": '"2"' } },
        )
      ).status,
    ).toBe(409);
    expect(
      (
        await shoppingFetch(
          "shopping-a",
          `/lists/${first.id}/items/${item.id}`,
          {
            method: "DELETE",
            headers: { "If-Match": '"1"' },
            body: '{"unexpected":true}',
          },
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await shoppingFetch(
          "shopping-a",
          `/lists/${first.id}/items/${item.id}`,
          { method: "DELETE", headers: { "If-Match": '"1"' } },
        )
      ).status,
    ).toBe(200);
  } finally {
    await cleanupShopping();
  }
});
