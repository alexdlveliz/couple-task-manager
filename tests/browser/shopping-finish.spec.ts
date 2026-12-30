import { test, expect } from "./shopping-fixtures";

test.use({ serviceWorkers: "block" });
test("incomplete lists require confirmation and stale prompts close", async ({
  shoppingA: a,
  shoppingB: b,
}) => {
  for (const page of [a, b])
    await page.getByRole("button", { name: "Compras", exact: true }).click();
  const name = `Finalizar ${crypto.randomUUID()}`;
  await a.getByRole("button", { name: "Nueva lista" }).click();
  await a.getByLabel("Nombre").fill(name);
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByRole("button", { name: new RegExp(name) })).toBeVisible({
    timeout: 10000,
  });
  for (const page of [a, b])
    await page.getByRole("button", { name: new RegExp(name) }).click();
  await a.getByRole("button", { name: "Añadir producto" }).click();
  await a.getByLabel("Nombre").fill("Pan");
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByRole("checkbox", { name: "Comprado: Pan" })).toBeVisible({
    timeout: 10000,
  });
  await a.getByRole("button", { name: "Finalizar lista" }).click();
  const dialog = a.getByRole("alertdialog");
  await expect(dialog).toContainText("sin marcar");
  await expect(
    dialog.getByRole("button", { name: "Volver a la lista" }),
  ).toBeFocused();
  await dialog.getByRole("button", { name: "Volver a la lista" }).click();
  await expect(dialog).toHaveCount(0);
  await a.getByRole("button", { name: "Finalizar lista" }).click();
  await b.getByRole("button", { name: "Añadir producto" }).click();
  await b.getByLabel("Nombre").fill("Leche");
  await b.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(dialog).toHaveCount(0, { timeout: 10000 });
  await a.getByRole("button", { name: "Finalizar lista" }).click();
  await dialog.getByRole("button", { name: "Finalizar lista" }).click();
  await expect(
    a.getByRole("heading", { name: "Todas las listas" }),
  ).toBeVisible();
  await expect(b.getByText("Esta lista ya no está disponible.")).toBeVisible({
    timeout: 10000,
  });
});

test("pending checks block finishing until replay, then a complete list finishes immediately", async ({
  shoppingA: a,
  shoppingB: b,
}) => {
  for (const page of [a, b])
    await page.getByRole("button", { name: "Compras", exact: true }).click();
  const name = `Pendiente ${crypto.randomUUID()}`;
  await a.getByRole("button", { name: "Nueva lista" }).click();
  await a.getByLabel("Nombre").fill(name);
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByRole("button", { name: new RegExp(name) })).toBeVisible({
    timeout: 10000,
  });
  for (const page of [a, b])
    await page.getByRole("button", { name: new RegExp(name) }).click();
  await a.getByRole("button", { name: "Añadir producto" }).click();
  await a.getByLabel("Nombre").fill("Pan");
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByRole("checkbox", { name: "Comprado: Pan" })).toBeVisible({
    timeout: 10000,
  });
  await a.route("**/api/shopping/lists/*/items/*/checked", async (route) => {
    await route.abort();
  });
  await a.getByRole("checkbox", { name: "Comprado: Pan" }).check();
  await expect(
    a.getByRole("status").filter({ hasText: /pendiente de sincronizar/ }),
  ).toBeVisible();
  await a.getByRole("button", { name: "Finalizar lista" }).click();
  await expect(a.getByRole("alert")).toContainText("cambios pendientes");
  await a.unroute("**/api/shopping/lists/*/items/*/checked");
  await a.getByRole("button", { name: "Reintentar" }).click();
  await expect(b.getByRole("checkbox", { name: "Comprado: Pan" })).toBeChecked({
    timeout: 10000,
  });
  await expect(
    a.getByRole("status").filter({ hasText: /pendiente de sincronizar/ }),
  ).toHaveCount(0);
  await a.getByRole("button", { name: "Finalizar lista" }).click();
  await expect(
    a.getByRole("heading", { name: "Todas las listas" }),
  ).toBeVisible();
  await expect(a.getByRole("alertdialog")).toHaveCount(0);
});

test("empty lists finish without confirmation", async ({ shoppingA: a }) => {
  await a.getByRole("button", { name: "Compras", exact: true }).click();
  const name = `Vacía ${crypto.randomUUID()}`;
  await a.getByRole("button", { name: "Nueva lista" }).click();
  await a.getByLabel("Nombre").fill(name);
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await a.getByRole("button", { name: new RegExp(name) }).click();
  await a.getByRole("button", { name: "Finalizar lista" }).click();
  await expect(
    a.getByRole("heading", { name: "Todas las listas" }),
  ).toBeVisible();
  await expect(a.getByRole("alertdialog")).toHaveCount(0);
});

test("a queued check against a remotely finished list is consumed without resurrection", async ({
  shoppingA: a,
  shoppingB: b,
}) => {
  for (const page of [a, b])
    await page.getByRole("button", { name: "Compras", exact: true }).click();
  const name = `Eliminada ${crypto.randomUUID()}`;
  await a.getByRole("button", { name: "Nueva lista" }).click();
  await a.getByLabel("Nombre").fill(name);
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByRole("button", { name: new RegExp(name) })).toBeVisible({
    timeout: 10000,
  });
  for (const page of [a, b])
    await page.getByRole("button", { name: new RegExp(name) }).click();
  await a.getByRole("button", { name: "Añadir producto" }).click();
  await a.getByLabel("Nombre").fill("Pan");
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByRole("checkbox", { name: "Comprado: Pan" })).toBeVisible({
    timeout: 10000,
  });
  await a.route("**/api/shopping/lists/*/items/*/checked", async (route) => {
    await route.abort();
  });
  await a.getByRole("checkbox", { name: "Comprado: Pan" }).check();
  await expect(
    a.getByRole("status").filter({ hasText: /pendiente de sincronizar/ }),
  ).toBeVisible();
  await b.getByRole("button", { name: "Finalizar lista" }).click();
  await b
    .getByRole("alertdialog")
    .getByRole("button", { name: "Finalizar lista" })
    .click();
  await expect(a.getByText("Esta lista ya no está disponible.")).toBeVisible({
    timeout: 10000,
  });
  await a.unroute("**/api/shopping/lists/*/items/*/checked");
  await a.getByRole("button", { name: "Reintentar" }).click();
  await expect(a.getByRole("alert")).toContainText("ya no existe", {
    timeout: 10000,
  });
  await expect(a.getByRole("button", { name: new RegExp(name) })).toHaveCount(
    0,
  );
});
