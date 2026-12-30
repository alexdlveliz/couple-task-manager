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
type ShoppingItem = {
  id: string;
  name: string;
  quantity: string | null;
  measure: string | null;
  customMeasure: string | null;
  note: string | null;
  checked: boolean | null;
  detailVersion: number;
};
type ShoppingCollection = {
  id: string;
  kind: "list" | "template";
  name: string;
  nameVersion: number;
  version: number;
  items: ShoppingItem[];
};
type Snapshot = { revision: number; collections: ShoppingCollection[] };
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const read = async (uid: string): Promise<Snapshot> =>
  (await shoppingFetch(uid)).json();
const details = (name: string, extra: Partial<ShoppingItem> = {}) => ({
  name,
  quantity: extra.quantity ?? null,
  measure: extra.measure ?? null,
  customMeasure: extra.customMeasure ?? null,
  note: extra.note ?? null,
});
describe("shopping templates and copies", () => {
  beforeEach(setupShoppingPartners);
  afterEach(cleanupShopping);

  it("supports independent template CRUD with name and detail version guards", async () => {
    const created = await shoppingFetch(
      "shopping-a",
      "/templates",
      json("POST", { name: " Plantilla semanal " }),
    );
    expect(created.status).toBe(201);
    const createdBody: { id: string } = await created.json();
    const { id } = createdBody;
    const first = await shoppingFetch(
      "shopping-b",
      `/templates/${id}/items`,
      json("POST", details("Leche", { quantity: "2", measure: "Litros" })),
    );
    expect(first.status).toBe(201);
    const firstBody: { id: string } = await first.json();
    const { id: milkId } = firstBody;
    const second = await shoppingFetch(
      "shopping-a",
      `/templates/${id}/items`,
      json("POST", details("Pan", { measure: "Otro", customMeasure: "bolsa" })),
    );
    expect(second.status).toBe(201);
    const secondBody: { id: string } = await second.json();
    const { id: breadId } = secondBody;
    const before = (await read("shopping-b")).collections.find(
      (c) => c.id === id,
    );
    expect(before).toMatchObject({
      kind: "template",
      name: "Plantilla semanal",
      nameVersion: 1,
    });
    expect(before?.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: "Leche",
          checked: null,
          detailVersion: 1,
        }),
        expect.objectContaining({
          name: "Pan",
          customMeasure: "bolsa",
          checked: null,
          detailVersion: 1,
        }),
      ]),
    );
    const rename = await shoppingFetch(
      "shopping-b",
      `/templates/${id}`,
      json("PATCH", { name: "Semanal", nameVersion: 1 }),
    );
    expect(rename.status).toBe(200);
    expect(
      (
        await shoppingFetch(
          "shopping-a",
          `/templates/${id}`,
          json("PATCH", { name: "Atrasada", nameVersion: 1 }),
        )
      ).status,
    ).toBe(409);
    // A name change alone must not block an item edit using the original detail version.
    expect(
      (
        await shoppingFetch(
          "shopping-a",
          `/templates/${id}/items/${milkId}`,
          json("PATCH", {
            ...details("Leche", { note: "Sin lactosa" }),
            detailVersion: 1,
          }),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await shoppingFetch(
          "shopping-b",
          `/templates/${id}/items/${milkId}`,
          json("PATCH", {
            ...details("Leche", { note: "Entera" }),
            detailVersion: 1,
          }),
        )
      ).status,
    ).toBe(409);
    // An item change alone must not block a rename using the original name version.
    expect(
      (
        await shoppingFetch(
          "shopping-a",
          `/templates/${id}`,
          json("PATCH", { name: "Semanal grande", nameVersion: 2 }),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await shoppingFetch("shopping-b", `/templates/${id}/items/${breadId}`, {
          method: "DELETE",
          headers: { "If-Match": '"1"' },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await shoppingFetch("shopping-a", `/templates/${id}/items/${breadId}`, {
          method: "DELETE",
          headers: { "If-Match": '"1"' },
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await shoppingFetch(
          "shopping-b",
          `/templates/${id}/items/${milkId}/checked`,
          json("PUT", {
            checked: true,
            streamId: crypto.randomUUID(),
            sequence: 1,
          }),
        )
      ).status,
    ).toBe(404);
    const template = (await read("shopping-a")).collections.find(
      (c) => c.id === id,
    );
    expect(template?.items).toEqual([
      expect.objectContaining({
        name: "Leche",
        note: "Sin lactosa",
        detailVersion: 2,
      }),
    ]);
    const staleDelete = await shoppingFetch("shopping-a", `/templates/${id}`, {
      method: "DELETE",
      headers: { "If-Match": '"1"' },
    });
    expect(staleDelete.status).toBe(409);
    expect(
      (
        await shoppingFetch("shopping-b", `/templates/${id}`, {
          method: "DELETE",
          headers: { "If-Match": `"${String(template?.version ?? 1)}"` },
        })
      ).status,
    ).toBe(200);
    expect((await read("shopping-a")).collections).toEqual([]);
  });

  it("copies all details from a mixed-status list to a template and back unchecked", async () => {
    const created = await shoppingFetch(
      "shopping-a",
      "/lists",
      json("POST", { name: "Mercado" }),
    );
    const createdBody: { id: string } = await created.json();
    const { id: listId } = createdBody;
    const milk: { id: string } = await (
      await shoppingFetch(
        "shopping-a",
        `/lists/${listId}/items`,
        json(
          "POST",
          details("Leche", { quantity: "2", measure: "Litros", note: "Fría" }),
        ),
      )
    ).json();
    const bread: { id: string } = await (
      await shoppingFetch(
        "shopping-b",
        `/lists/${listId}/items`,
        json(
          "POST",
          details("Pan", { measure: "Otro", customMeasure: "bolsa" }),
        ),
      )
    ).json();
    expect(
      (
        await shoppingFetch(
          "shopping-a",
          `/lists/${listId}/items/${bread.id}/checked`,
          json("PUT", {
            checked: true,
            streamId: crypto.randomUUID(),
            sequence: 1,
          }),
        )
      ).status,
    ).toBe(200);
    const list = (await read("shopping-b")).collections.find(
      (c) => c.id === listId,
    );
    expect(list).toBeDefined();
    const templateRes = await shoppingFetch(
      "shopping-b",
      "/templates",
      json("POST", {
        name: "Plantilla mercado",
        sourceId: listId,
        sourceVersion: list?.version,
      }),
    );
    expect(templateRes.status).toBe(201);
    const templateBody: { id: string } = await templateRes.json();
    const { id: templateId } = templateBody;
    const snapshot = await read("shopping-a");
    const template = snapshot.collections.find((c) => c.id === templateId);
    expect(template).toMatchObject({
      kind: "template",
      name: "Plantilla mercado",
      nameVersion: 1,
      version: 1,
    });
    expect(template?.items.every((i) => uuid.test(i.id))).toBe(true);
    expect(
      template?.items
        .map((i) => ({
          name: i.name,
          quantity: i.quantity,
          measure: i.measure,
          customMeasure: i.customMeasure,
          note: i.note,
          checked: i.checked,
          detailVersion: i.detailVersion,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    ).toEqual([
      {
        name: "Leche",
        quantity: "2",
        measure: "Litros",
        customMeasure: null,
        note: "Fría",
        checked: null,
        detailVersion: 1,
      },
      {
        name: "Pan",
        quantity: null,
        measure: "Otro",
        customMeasure: "bolsa",
        note: null,
        checked: null,
        detailVersion: 1,
      },
    ]);
    expect(
      template?.items.some((i) => i.id === milk.id || i.id === bread.id),
    ).toBe(false);
    const copyRes = await shoppingFetch(
      "shopping-a",
      "/lists",
      json("POST", {
        name: "Nuevo mercado",
        sourceId: templateId,
        sourceVersion: template?.version,
      }),
    );
    expect(copyRes.status).toBe(201);
    const copyBody: { id: string } = await copyRes.json();
    const { id: copyId } = copyBody;
    const copied = (await read("shopping-b")).collections.find(
      (c) => c.id === copyId,
    );
    expect(copied).toMatchObject({
      kind: "list",
      name: "Nuevo mercado",
      nameVersion: 1,
      version: 1,
    });
    expect(
      copied?.items
        .map((i) => ({
          name: i.name,
          checked: i.checked,
          detailVersion: i.detailVersion,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    ).toEqual([
      { name: "Leche", checked: false, detailVersion: 1 },
      { name: "Pan", checked: false, detailVersion: 1 },
    ]);
    expect(
      copied?.items.some((i) => template?.items.some((t) => t.id === i.id)),
    ).toBe(false);
    // Editing and deleting the template leaves the copied list untouched.
    expect(
      (
        await shoppingFetch(
          "shopping-a",
          `/templates/${templateId}/items/${template?.items.find((i) => i.name === "Leche")?.id ?? ""}`,
          json("PATCH", {
            ...details("Leche", {
              quantity: "4",
              measure: "Litros",
              note: "Fría",
            }),
            detailVersion: 1,
          }),
        )
      ).status,
    ).toBe(200);
    const freshTemplate = (await read("shopping-b")).collections.find(
      (c) => c.id === templateId,
    );
    expect(
      (
        await shoppingFetch("shopping-b", `/templates/${templateId}`, {
          method: "DELETE",
          headers: { "If-Match": `"${String(freshTemplate?.version ?? 1)}"` },
        })
      ).status,
    ).toBe(200);
    const final = await read("shopping-a");
    expect(final.collections.find((c) => c.id === templateId)).toBeUndefined();
    expect(
      final.collections
        .find((c) => c.id === copyId)
        ?.items.find((i) => i.name === "Leche"),
    ).toMatchObject({
      name: "Leche",
      quantity: "2",
      checked: false,
      detailVersion: 1,
    });
    expect(
      final.collections
        .find((c) => c.id === listId)
        ?.items.some((i) => i.checked),
    ).toBe(true);
  });

  it("rejects stale or invalid copies atomically and enforces authorization", async () => {
    const list: { id: string } = await (
      await shoppingFetch(
        "shopping-a",
        "/lists",
        json("POST", { name: "Origen" }),
      )
    ).json();
    await shoppingFetch(
      "shopping-a",
      `/lists/${list.id}/items`,
      json("POST", details("Café")),
    );
    const before = await read("shopping-a");
    expect(
      (
        await shoppingFetch(
          "shopping-b",
          "/templates",
          json("POST", {
            name: "Atrasada",
            sourceId: list.id,
            sourceVersion: 1,
          }),
        )
      ).status,
    ).toBe(409);
    expect(
      (
        await shoppingFetch(
          "shopping-a",
          "/templates",
          json("POST", {
            name: "Inexistente",
            sourceId: crypto.randomUUID(),
            sourceVersion: 1,
          }),
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await shoppingFetch(
          "shopping-b",
          "/lists",
          json("POST", {
            name: "Cruzada",
            sourceId: list.id,
            sourceVersion: 2,
          }),
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await shoppingFetch(
          "shopping-a",
          "/templates",
          json("POST", { name: "Incompleta", sourceId: list.id }),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await shoppingFetch(
          "shopping-a",
          "/templates",
          json("POST", {
            name: "Extra",
            sourceId: list.id,
            sourceVersion: 2,
            extra: 1,
          }),
        )
      ).status,
    ).toBe(400);
    expect(await read("shopping-b")).toEqual(before);
    const forbidden = [
      shoppingFetch("outsider", "/templates", json("POST", { name: "No" })),
      shoppingFetch("outsider", "/templates", {
        method: "DELETE",
        headers: { "If-Match": '"1"' },
      }),
      shoppingFetch(
        "outsider",
        `/lists/${list.id}/items`,
        json("POST", details("No")),
      ),
    ];
    for (const response of await Promise.all(forbidden))
      expect(response.status).toBe(403);
  });
});
