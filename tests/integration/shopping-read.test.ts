import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import {
  cleanupShopping,
  setupShoppingPartners,
  shoppingFetch,
} from "./shopping-fixtures";

describe("shopping reads", () => {
  beforeEach(setupShoppingPartners);
  afterEach(cleanupShopping);
  it("authorizes both partners and returns conditional snapshots", async () => {
    const a = await shoppingFetch("shopping-a");
    expect(a.status).toBe(200);
    expect(await a.json()).toEqual({ revision: 0, collections: [] });
    expect(a.headers.get("cache-control")).toContain("no-store");
    expect(
      (
        await shoppingFetch("shopping-b", "", {
          headers: { "If-None-Match": '"shopping-r0"' },
        })
      ).status,
    ).toBe(304);
    const denied = await shoppingFetch("outsider");
    expect(denied.status).toBe(403);
    expect(denied.headers.get("cache-control")).toBe("private, no-store");
  });
  it("returns a revision and complete contents in stable ID order", async () => {
    await env.DB.prepare(
      "INSERT INTO shopping_collections (id,kind,name) VALUES ('z','list','Z'),('a','list','A')",
    ).run();
    await env.DB.prepare(
      "INSERT INTO shopping_items (id,collection_id,name,checked) VALUES ('y','a','Y',0),('b','a','B',1)",
    ).run();
    const response = await shoppingFetch("shopping-a");
    expect(response.headers.get("ETag")).toBe('"shopping-r4"');
    expect(await response.json()).toMatchObject({
      revision: 4,
      collections: [
        {
          id: "a",
          items: [
            { id: "b", checked: true },
            { id: "y", checked: false },
          ],
        },
        { id: "z", items: [] },
      ],
    });
  });
});
