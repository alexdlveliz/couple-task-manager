import { test, expect } from "./shopping-fixtures";

test.use({ serviceWorkers: "block" });
test("partners see list and item changes without navigation", async ({
  shoppingA: a,
  shoppingB: b,
}) => {
  for (const page of [a, b])
    await page.getByRole("button", { name: "Compras", exact: true }).click();
  const name = `Compras ${"larga ".repeat(12)}${crypto.randomUUID()}`;
  await a.getByRole("button", { name: "Nueva lista" }).click();
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(a.getByText("Escribe un nombre.")).toBeVisible();
  await a.getByLabel("Nombre").fill(name);
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByRole("button", { name: new RegExp(name) })).toBeVisible({
    timeout: 10000,
  });
  await a.getByRole("button", { name: new RegExp(name) }).click();
  await b.getByRole("button", { name: new RegExp(name) }).click();
  await expect(
    a.getByText("Añade productos para comenzar tu lista."),
  ).toBeVisible();
  await a.getByRole("button", { name: "Añadir producto" }).click();
  await a.getByLabel("Nombre").fill("Pan");
  await a.getByLabel("Medida", { exact: true }).selectOption("Otro");
  await a.getByLabel("Nota").fill("Conservar este borrador");
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(a.getByLabel("Nota")).toHaveValue("Conservar este borrador");
  await expect(a.getByRole("alert")).toBeVisible();
  await a.getByLabel("Otra medida").fill("bolsa");
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByRole("checkbox", { name: "Comprado: Pan" })).toBeVisible({
    timeout: 10000,
  });
  await a.getByRole("checkbox", { name: "Comprado: Pan" }).check();
  await expect(
    a.getByRole("checkbox", { name: "Comprado: Pan" }),
  ).toBeFocused();
  await expect(b.getByRole("checkbox", { name: "Comprado: Pan" })).toBeChecked({
    timeout: 10000,
  });
  await expect(
    b.getByRole("status").filter({ hasText: "0 pendientes · 1 comprado" }),
  ).toBeVisible();
  await b.getByRole("checkbox", { name: "Comprado: Pan" }).uncheck();
  await expect(
    a.getByRole("checkbox", { name: "Comprado: Pan" }),
  ).not.toBeChecked({ timeout: 10000 });
  await expect(
    a.getByRole("status").filter({ hasText: "1 pendiente · 0 comprados" }),
  ).toBeVisible();
});

test("both partners can create separate lists and edit their items", async ({
  shoppingA: a,
  shoppingB: b,
}) => {
  const start = Date.now();
  for (const page of [a, b])
    await page.getByRole("button", { name: "Compras", exact: true }).click();
  for (const [page, label] of [
    [a, "A"],
    [b, "B"],
  ] as const) {
    const name = `Lista ${label} ${crypto.randomUUID()}`;
    await page.getByRole("button", { name: "Nueva lista" }).click();
    await page.getByLabel("Nombre").fill(name);
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await page.getByRole("button", { name: new RegExp(name) }).click();
    for (const product of ["Leche", "Arroz", "Café"]) {
      await page.getByRole("button", { name: "Añadir producto" }).click();
      await page.getByLabel("Nombre").fill(product);
      await page.getByRole("button", { name: "Guardar", exact: true }).click();
      await expect(
        page.getByRole("checkbox", { name: `Comprado: ${product}` }),
      ).toBeVisible();
    }
    await page.getByRole("button", { name: "Editar Leche" }).click();
    await page.getByLabel("Cantidad").fill("2");
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(page.getByText("2", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Eliminar Café" }).click();
    await expect(
      page.getByRole("checkbox", { name: "Comprado: Café" }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Todas las listas" }).click();
  }
  expect(Date.now() - start).toBeLessThan(120000);
});

test("stale item edits preserve the draft and require an explicit retry", async ({
  shoppingA: a,
  shoppingB: b,
}) => {
  for (const page of [a, b])
    await page.getByRole("button", { name: "Compras", exact: true }).click();
  const name = `Conflicto ${crypto.randomUUID()}`;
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
  await expect(b.getByRole("button", { name: "Editar Pan" })).toBeVisible({
    timeout: 10000,
  });
  for (const page of [a, b])
    await page.getByRole("button", { name: "Editar Pan" }).click();
  await a.getByLabel("Cantidad").fill("2");
  await b.getByLabel("Nota").fill("Integral");
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByText(/Valores guardados: Pan · 2/)).toBeVisible({
    timeout: 10000,
  });
  await b.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByLabel("Nota")).toHaveValue("Integral");
  await expect(b.getByText(/cambiaron/i).first()).toBeVisible();
  await b.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByLabel("Nota")).toHaveCount(0);
  await expect(a.getByText(/Integral/)).toBeVisible({ timeout: 10000 });
});

test("an uncertain create is reconciled before another create can be sent", async ({
  shoppingA: a,
}) => {
  await a.getByRole("button", { name: "Compras", exact: true }).click();
  const name = `Incierta ${crypto.randomUUID()}`;
  let attempts = 0;
  await a.route("**/api/shopping/lists", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    attempts++;
    await route.fetch();
    await route.fulfill({
      status: 503,
      json: { error: { message: "No disponible." } },
    });
  });
  await a.getByRole("button", { name: "Nueva lista" }).click();
  await a.getByLabel("Nombre").fill(name);
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(a.getByText(/No se confirmó si se guardó/)).toBeVisible();
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(a.getByText(/Revisa la lista actualizada/)).toBeVisible();
  expect(attempts).toBe(1);
  await a.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(a.getByRole("button", { name: new RegExp(name) })).toHaveCount(
    1,
  );
});

test("a removed item reports its missing check without hiding the message after later checks", async ({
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
  for (const product of ["Pan", "Leche"]) {
    await a.getByRole("button", { name: "Añadir producto" }).click();
    await a.getByLabel("Nombre").fill(product);
    await a.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(
      b.getByRole("button", { name: `Eliminar ${product}` }),
    ).toBeVisible({ timeout: 10000 });
  }
  let entered!: () => void;
  let release!: () => void;
  const intercepted = new Promise<void>((resolve) => {
    entered = resolve;
  });
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await a.route(
    "**/api/shopping/lists/*/items/*/checked",
    async (route) => {
      entered();
      await gate;
      await route.continue();
    },
    { times: 1 },
  );
  const checking = a.getByRole("checkbox", { name: "Comprado: Pan" }).check();
  await intercepted;
  await b.getByRole("button", { name: "Eliminar Pan" }).click();
  await expect(b.getByRole("checkbox", { name: "Comprado: Pan" })).toHaveCount(
    0,
  );
  release();
  await checking;
  await expect(
    a.getByRole("alert").filter({ hasText: "El producto ya no existe" }),
  ).toBeVisible();
  await a.getByRole("checkbox", { name: "Comprado: Leche" }).check();
  await expect(
    b.getByRole("checkbox", { name: "Comprado: Leche" }),
  ).toBeChecked({ timeout: 10000 });
  await expect(
    a.getByRole("alert").filter({ hasText: "El producto ya no existe" }),
  ).toBeVisible();
});
