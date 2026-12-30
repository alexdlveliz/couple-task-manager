import { test, expect } from "./shopping-fixtures";

test.use({ serviceWorkers: "block" });

test("both partners share templates, copy all details unchecked and keep lists independent", async ({
  shoppingA: a,
  shoppingB: b,
}) => {
  const start = Date.now();
  for (const page of [a, b])
    await page.getByRole("button", { name: "Compras", exact: true }).click();
  const name = `Mercado ${crypto.randomUUID()}`;
  const templateName = `Plantilla ${crypto.randomUUID()}`;
  const copyName = `Copia ${crypto.randomUUID()}`;
  await a.getByRole("button", { name: "Nueva lista" }).click();
  await a.getByLabel("Nombre").fill(name);
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByRole("button", { name: new RegExp(name) })).toBeVisible({
    timeout: 10000,
  });
  await b.getByRole("button", { name: new RegExp(name) }).click();
  await a.getByRole("button", { name: new RegExp(name) }).click();
  for (const [product, quantity, measure, custom, note] of [
    ["Leche", "2", "Litros", "", "Fría"],
    ["Pan", "", "Otro", "bolsa", ""],
  ]) {
    await a.getByRole("button", { name: "Añadir producto" }).click();
    await a.getByLabel("Nombre").fill(product);
    if (quantity) await a.getByLabel("Cantidad").fill(quantity);
    await a.getByLabel("Medida", { exact: true }).selectOption(measure);
    if (custom) await a.getByLabel("Otra medida").fill(custom);
    if (note) await a.getByLabel("Nota").fill(note);
    await a.getByRole("button", { name: "Guardar", exact: true }).click();
  }
  await expect(b.getByRole("checkbox", { name: "Comprado: Pan" })).toBeVisible({
    timeout: 10000,
  });
  await a.getByRole("checkbox", { name: "Comprado: Pan" }).check();
  await expect(b.getByRole("checkbox", { name: "Comprado: Pan" })).toBeChecked({
    timeout: 10000,
  });
  await a.getByRole("button", { name: "Guardar como plantilla" }).click();
  await a.getByLabel("Nombre").fill(templateName);
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await b.getByRole("button", { name: "Todas las listas" }).click();
  await expect(b.getByRole("button", { name: /^Plantillas\b/ })).toBeVisible();
  await b.getByRole("button", { name: /^Plantillas\b/ }).click();
  await expect(
    b.getByRole("button", { name: new RegExp(templateName) }),
  ).toBeVisible({ timeout: 10000 });
  await b.getByRole("button", { name: "Volver a las listas" }).click();
  await b.getByRole("button", { name: "Nueva lista" }).click();
  await b.getByLabel("Plantilla").selectOption({ label: templateName });
  await b.getByLabel("Nombre").fill(copyName);
  await b.getByRole("button", { name: "Guardar", exact: true }).click();
  await a.getByRole("button", { name: "Todas las listas" }).click();
  await expect(
    a.getByRole("button", { name: new RegExp(copyName) }),
  ).toBeVisible({
    timeout: 10000,
  });
  await a.getByRole("button", { name: new RegExp(copyName) }).click();
  await expect(a.getByText("2 · Litros · Fría")).toBeVisible();
  await expect(a.getByText("bolsa")).toBeVisible();
  await expect(
    a.getByRole("checkbox", { name: "Comprado: Pan" }),
  ).not.toBeChecked();
  await expect(
    a.getByRole("checkbox", { name: "Comprado: Leche" }),
  ).not.toBeChecked();
  await expect(
    a.getByRole("status").filter({ hasText: "2 pendientes" }),
  ).toBeVisible();
  // Template edits do not affect the copied list.
  await b.getByRole("button", { name: /^Plantillas\b/ }).click();
  await b.getByRole("button", { name: new RegExp(templateName) }).click();
  await expect(b.getByText("2 · Litros · Fría")).toBeVisible();
  await b.getByRole("button", { name: "Editar Leche" }).click();
  await b.getByLabel("Cantidad").fill("4");
  await b.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(a.getByText("2 · Litros · Fría")).toBeVisible();
  await expect(b.getByText("4 · Litros · Fría")).toBeVisible();
  // Explicit confirmation explains the item count and list independence.
  await b.getByRole("button", { name: "Eliminar plantilla" }).click();
  const dialog = b.getByRole("alertdialog");
  await expect(dialog).toContainText(templateName);
  await expect(dialog).toContainText("2 productos");
  await expect(dialog).toContainText(/listas creadas desde esta plantilla/i);
  await dialog.getByRole("button", { name: "Volver a la plantilla" }).click();
  await expect(dialog).toHaveCount(0);
  await b.getByRole("button", { name: "Eliminar plantilla" }).click();
  await b
    .getByRole("alertdialog")
    .getByRole("button", { name: "Eliminar plantilla" })
    .click();
  await expect(
    b.getByRole("button", { name: new RegExp(templateName) }),
  ).toHaveCount(0);
  await a.getByRole("button", { name: "Todas las listas" }).click();
  await expect(a.getByRole("button", { name: /^Plantillas\b/ })).toBeVisible();
  await a.getByRole("button", { name: /^Plantillas\b/ }).click();
  await expect(
    a.getByRole("button", { name: new RegExp(templateName) }),
  ).toHaveCount(0, { timeout: 10000 });
  await a.getByRole("button", { name: "Volver a las listas" }).click();
  await expect(
    a.getByRole("button", { name: new RegExp(copyName) }),
  ).toBeVisible();
  expect(Date.now() - start).toBeLessThan(120000);
});

test("template creation, stale conflicts and connectivity feedback", async ({
  shoppingA: a,
  shoppingB: b,
}) => {
  for (const page of [a, b])
    await page.getByRole("button", { name: "Compras", exact: true }).click();
  const name = `Base ${crypto.randomUUID()}`;
  await a.getByRole("button", { name: /^Plantillas\b/ }).click();
  await a.getByRole("button", { name: "Nueva plantilla" }).click();
  await a.getByLabel("Nombre").fill(name);
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByRole("button", { name: /^Plantillas\b/ })).toBeVisible();
  await b.getByRole("button", { name: /^Plantillas\b/ }).click();
  await expect(b.getByRole("button", { name: new RegExp(name) })).toBeVisible({
    timeout: 10000,
  });
  for (const page of [a, b])
    await page.getByRole("button", { name: new RegExp(name) }).click();
  await a.getByRole("button", { name: "Añadir producto" }).click();
  await a.getByLabel("Nombre").fill("Café");
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByRole("button", { name: "Editar Café" })).toBeVisible({
    timeout: 10000,
  });
  for (const page of [a, b])
    await page.getByRole("button", { name: "Editar Café" }).click();
  await a.getByLabel("Cantidad").fill("2");
  await b.getByLabel("Nota").fill("Molido");
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByText(/Valores guardados: Café · 2/)).toBeVisible({
    timeout: 10000,
  });
  await b.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByLabel("Nota")).toHaveValue("Molido");
  await expect(b.getByRole("alert").first()).toContainText(/cambiaron/i);
  await b.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByLabel("Nota")).toHaveCount(0);
  await expect(a.getByText(/Molido/)).toBeVisible({ timeout: 10000 });
  for (const page of [a, b])
    await page.getByRole("button", { name: "Renombrar" }).click();
  await a.getByLabel("Nombre").fill(`${name} A`);
  await b.getByLabel("Nombre").fill(`${name} B`);
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByText(`Nombre guardado: ${name} A`)).toBeVisible({
    timeout: 10000,
  });
  await b.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByLabel("Nombre")).toHaveValue(`${name} B`);
  await b.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(a.getByRole("heading", { name: `${name} B` })).toBeVisible({
    timeout: 10000,
  });
});

test("template controls require a connection", async ({ shoppingA: a }) => {
  await a.getByRole("button", { name: "Compras", exact: true }).click();
  await a.getByRole("button", { name: /^Plantillas\b/ }).click();
  const name = `Sin conexión ${crypto.randomUUID()}`;
  await a.getByRole("button", { name: "Nueva plantilla" }).click();
  await a.getByLabel("Nombre").fill(name);
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await a.getByRole("button", { name: new RegExp(name) }).click();
  await a.context().setOffline(true);
  await expect(a.getByText(/Las plantillas necesitan conexión/i)).toBeVisible();
  await expect(a.getByRole("button", { name: "Renombrar" })).toBeDisabled();
  await expect(
    a.getByRole("button", { name: "Añadir producto" }),
  ).toBeDisabled();
  await expect(
    a.getByRole("button", { name: "Eliminar plantilla" }),
  ).toBeDisabled();
  await a.context().setOffline(false);
});

for (const partner of ["A", "B"] as const) {
  test(`partner ${partner} saves a mixed list and starts an unchecked copy`, async ({
    shoppingA,
    shoppingB,
  }) => {
    const b = partner === "A" ? shoppingA : shoppingB;
    const start = Date.now();
    await b.getByRole("button", { name: "Compras", exact: true }).click();
    const name = `Origen B ${crypto.randomUUID()}`;
    const template = `Plantilla B ${crypto.randomUUID()}`;
    const copy = `Copia B ${crypto.randomUUID()}`;
    await b.getByRole("button", { name: "Nueva lista" }).click();
    await b.getByLabel("Nombre").fill(name);
    await b.getByRole("button", { name: "Guardar", exact: true }).click();
    await b.getByRole("button", { name: new RegExp(name) }).click();
    for (const product of ["Pan", "Leche"]) {
      await b.getByRole("button", { name: "Añadir producto" }).click();
      await b.getByLabel("Nombre").fill(product);
      await b.getByRole("button", { name: "Guardar", exact: true }).click();
      await expect(
        b.getByRole("checkbox", { name: `Comprado: ${product}` }),
      ).toBeVisible();
    }
    const savedCheck = b.waitForResponse(
      (response) =>
        response.request().method() === "PUT" &&
        response.url().endsWith("/checked") &&
        response.status() === 200,
    );
    await b.getByRole("checkbox", { name: "Comprado: Pan" }).check();
    await savedCheck;
    await expect(
      b.getByRole("status").filter({ hasText: /pendiente de sincronizar/ }),
    ).toHaveCount(0);
    await b.getByRole("button", { name: "Guardar como plantilla" }).click();
    await b.getByLabel("Nombre").fill(template);
    await b.getByRole("button", { name: "Guardar", exact: true }).click();
    await b.getByRole("button", { name: "Todas las listas" }).click();
    await b.getByRole("button", { name: "Nueva lista" }).click();
    await b.getByLabel("Plantilla").selectOption({ label: template });
    await b.getByLabel("Nombre").fill(copy);
    await b.getByRole("button", { name: "Guardar", exact: true }).click();
    await b.getByRole("button", { name: new RegExp(copy) }).click();
    for (const product of ["Pan", "Leche"])
      await expect(
        b.getByRole("checkbox", { name: `Comprado: ${product}` }),
      ).not.toBeChecked();
    expect(Date.now() - start).toBeLessThan(120_000);
  });
}
