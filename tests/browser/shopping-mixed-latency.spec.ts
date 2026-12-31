import { test, expect } from "./shopping-fixtures";
import type { Page } from "@playwright/test";

test.use({ serviceWorkers: "block" });
test.skip(
  process.env.SHOPPING_LATENCY !== "1",
  "Run explicitly for latency characterization",
);
test("measures mixed partner updates", async ({
  shoppingA: a,
  shoppingB: b,
}) => {
  test.setTimeout(240_000);
  const token = new Map<Page, string>();
  for (const page of [a, b]) {
    const request = page.waitForRequest((r) =>
      r.url().endsWith("/api/shopping"),
    );
    await page.getByRole("button", { name: "Compras", exact: true }).click();
    token.set(page, (await request).headers().authorization);
  }
  async function call(
    page: Page,
    path: string,
    method = "GET",
    body?: unknown,
  ) {
    return page.evaluate(
      async ({ path, method, body, authorization }) => {
        const response = await fetch(`/api/shopping${path}`, {
          method,
          headers: {
            Authorization: authorization,
            ...(body === undefined
              ? {}
              : { "Content-Type": "application/json" }),
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        });
        if (!response.ok)
          throw new Error(
            `Shopping request returned ${String(response.status)}`,
          );
        const result: unknown = await response.json();
        return result;
      },
      { path, method, body, authorization: token.get(page) ?? "" },
    );
  }
  type Snapshot = {
    collections: {
      id: string;
      version: number;
      items: { id: string; detailVersion: number }[];
    }[];
  };
  const name = `Medición ${crypto.randomUUID()}`;
  const list = (await call(a, "/lists", "POST", { name })) as { id: string };
  const item = (await call(a, `/lists/${list.id}/items`, "POST", {
    name: "Pan",
    quantity: null,
    measure: null,
    customMeasure: null,
    note: null,
  })) as { id: string };
  const initial = (await call(a, "")) as Snapshot;
  const sourceVersion = initial.collections.find(
    (c) => c.id === list.id,
  )?.version;
  const templateName = `Plantilla ${crypto.randomUUID()}`;
  const template = (await call(a, "/templates", "POST", {
    name: templateName,
    sourceId: list.id,
    sourceVersion,
  })) as { id: string };
  for (const page of [a, b]) {
    await expect(
      page.getByRole("button", { name: new RegExp(name) }),
    ).toBeVisible({ timeout: 10000 });
    await page.getByRole("button", { name: new RegExp(name) }).click();
    await expect(
      page.getByRole("checkbox", { name: "Comprado: Pan" }),
    ).toBeVisible({ timeout: 10000 });
  }
  const times: { kind: string; ms: number }[] = [];
  const stream = crypto.randomUUID();
  for (let i = 0; i < 20; i++) {
    const check = i % 2 === 0;
    const sender = check ? a : b;
    const receiver = check ? b : a;
    const number = Math.floor(i / 2);
    if (check) {
      const desired = number % 2 === 0;
      await call(sender, `/lists/${list.id}/items/${item.id}/checked`, "PUT", {
        checked: desired,
        streamId: stream,
        sequence: number + 1,
      });
      const started = Date.now();
      await expect(
        receiver.getByRole("checkbox", { name: "Comprado: Pan" }),
      ).toHaveJSProperty("checked", desired, { timeout: 10000 });
      times.push({ kind: "check", ms: Date.now() - started });
    } else {
      const note = `Nota ${String(number)}`;
      await call(sender, `/lists/${list.id}/items/${item.id}`, "PATCH", {
        name: "Pan",
        quantity: null,
        measure: null,
        customMeasure: null,
        note,
        detailVersion: number + 1,
      });
      const started = Date.now();
      await expect(receiver.getByText(note, { exact: true })).toBeVisible({
        timeout: 10000,
      });
      times.push({ kind: "edit", ms: Date.now() - started });
    }
  }
  for (const page of [a, b])
    await page.getByRole("button", { name: "Todas las listas" }).click();
  for (let i = 0; i < 10; i++) {
    const sender = i % 2 === 0 ? a : b;
    const receiver = i % 2 === 0 ? b : a;
    const snapshot = (await call(sender, "")) as Snapshot;
    const version = snapshot.collections.find(
      (c) => c.id === template.id,
    )?.version;
    const copyName = `Copia ${crypto.randomUUID()}`;
    const copy = (await call(sender, "/lists", "POST", {
      name: copyName,
      sourceId: template.id,
      sourceVersion: version,
    })) as { id: string };
    let started = Date.now();
    const button = receiver.getByRole("button", { name: new RegExp(copyName) });
    await expect(button).toBeVisible({ timeout: 10000 });
    times.push({ kind: "copy", ms: Date.now() - started });
    const copied = (await call(sender, "")) as Snapshot;
    const copyVersion = copied.collections.find(
      (c) => c.id === copy.id,
    )?.version;
    await call(sender, `/lists/${copy.id}/finish`, "POST", {
      version: copyVersion,
      confirmIncomplete: true,
    });
    started = Date.now();
    await expect(button).toHaveCount(0, { timeout: 10000 });
    times.push({ kind: "remove", ms: Date.now() - started });
  }
  console.log(
    JSON.stringify({
      changes: times.length,
      within3s: times.filter((t) => t.ms <= 3000).length,
      maxMs: Math.max(...times.map((t) => t.ms)),
      times,
    }),
  );
  expect(times.filter((t) => t.ms <= 3000).length).toBeGreaterThanOrEqual(38);
});
