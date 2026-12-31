import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  cleanupShopping,
  setupShoppingPartners,
  shoppingFetch,
} from "./shopping-fixtures";

const json = (body: unknown) => ({
  method: "POST",
  body: JSON.stringify(body),
});
describe("finish shopping lists", () => {
  beforeEach(setupShoppingPartners);
  afterEach(cleanupShopping);
  it("guards versions and unchecked items, cascades only the list, and consumes later checks", async () => {
    const list: { id: string } = await (
      await shoppingFetch("shopping-a", "/lists", json({ name: "Compra" }))
    ).json();
    const template: { id: string } = await (
      await shoppingFetch(
        "shopping-a",
        "/templates",
        json({ name: "Plantilla" }),
      )
    ).json();
    const item: { id: string } = await (
      await shoppingFetch(
        "shopping-b",
        `/lists/${list.id}/items`,
        json({
          name: "Pan",
          quantity: null,
          measure: null,
          customMeasure: null,
          note: null,
        }),
      )
    ).json();
    const finish = (version: number, confirmIncomplete: boolean) =>
      shoppingFetch(
        "shopping-a",
        `/lists/${list.id}/finish`,
        json({ version, confirmIncomplete }),
      );
    expect((await finish(1, false)).status).toBe(409);
    const incomplete = await finish(2, false);
    expect(incomplete.status).toBe(409);
    expect(await incomplete.json()).toMatchObject({
      error: { code: "INCOMPLETE" },
    });
    expect(
      (
        await shoppingFetch(
          "outsider",
          `/lists/${list.id}/finish`,
          json({ version: 2, confirmIncomplete: true }),
        )
      ).status,
    ).toBe(403);
    expect((await finish(2, true)).status).toBe(200);
    expect((await finish(2, true)).status).toBe(404);
    const snapshot = await (await shoppingFetch("shopping-b")).json();
    expect(snapshot).toMatchObject({
      collections: [{ id: template.id, kind: "template" }],
    });
    const replay = await shoppingFetch(
      "shopping-a",
      `/lists/${list.id}/items/${item.id}/checked`,
      {
        method: "PUT",
        body: JSON.stringify({
          checked: true,
          streamId: crypto.randomUUID(),
          sequence: 1,
        }),
      },
    );
    expect(await replay.json()).toMatchObject({ outcome: "missing" });
  });
});
