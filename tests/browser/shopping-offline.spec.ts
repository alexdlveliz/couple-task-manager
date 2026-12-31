import { deleteShoppingItem, expect, test } from "./shopping-fixtures";
import type { BrowserContext, Page } from "@playwright/test";

test.use({ serviceWorkers: "allow" });

async function setOffline(
  context: BrowserContext,
  offline: boolean,
): Promise<void> {
  await context.setOffline(offline);
}

async function ensureServiceWorkerReady(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => {
        navigator.serviceWorker.addEventListener(
          "controllerchange",
          () => {
            resolve();
          },
          { once: true },
        );
      });
    }
  });
}

async function openList(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: "Compras", exact: true }).click();
  const heading = page.getByRole("heading", { name, exact: true });
  if (await heading.isVisible()) return;
  const back = page.getByRole("button", {
    name: "Todas las listas",
    exact: true,
  });
  if (await back.isVisible()) await back.click();
  await page.getByRole("button", { name: new RegExp(name) }).click({
    timeout: 10_000,
  });
}

function pendingSummary(page: Page) {
  return page
    .getByRole("status")
    .filter({ hasText: /cambios? pendientes? de sincronizar/ });
}

test("offline checks persist across reload and sync after reconnect", async ({
  shoppingA: a,
  shoppingB: b,
}) => {
  for (const page of [a, b])
    await page.getByRole("button", { name: "Compras", exact: true }).click();
  const name = `Offline ${crypto.randomUUID()}`;
  await a.getByRole("button", { name: "Nueva lista" }).click();
  await a.getByLabel("Nombre").fill(name);
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByRole("button", { name: new RegExp(name) })).toBeVisible({
    timeout: 10000,
  });
  await a.getByRole("button", { name: new RegExp(name) }).click();
  await b.getByRole("button", { name: new RegExp(name) }).click();
  for (const product of ["Pan", "Leche", "Café"]) {
    await a.getByRole("button", { name: "Añadir producto" }).click();
    await a.getByLabel("Nombre").fill(product);
    await a.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(
      b.getByRole("checkbox", { name: `Comprado: ${product}` }),
    ).toBeVisible({ timeout: 10000 });
    await expect(
      a.getByRole("checkbox", { name: `Comprado: ${product}` }),
    ).toBeVisible();
  }

  await ensureServiceWorkerReady(a);
  await setOffline(a.context(), true);

  // Toggle Leche twice and check another item (Pan).
  await a.getByRole("checkbox", { name: "Comprado: Leche" }).check();
  await a.getByRole("checkbox", { name: "Comprado: Leche" }).uncheck();
  await a.getByRole("checkbox", { name: "Comprado: Pan" }).check();

  await expect(pendingSummary(a)).toContainText(
    "3 cambios pendientes de sincronizar",
  );
  await expect(
    a.getByText("Los datos pueden estar desactualizados."),
  ).toBeVisible();
  await expect(
    a.getByText(/Las demás acciones necesitan conexión/),
  ).toBeVisible();
  for (const control of ["Añadir producto", "Editar Pan", "Eliminar Pan"])
    await expect(
      a.getByRole("button", { name: control, exact: true }),
    ).toBeDisabled();

  await a.reload();
  await a.getByRole("button", { name: "Compras", exact: true }).click();
  await a.getByRole("button", { name: new RegExp(name) }).click();

  await expect(
    a.getByRole("checkbox", { name: "Comprado: Pan" }),
  ).toBeChecked();
  await expect(
    a.getByRole("checkbox", { name: "Comprado: Leche" }),
  ).not.toBeChecked();
  await expect(
    a.getByRole("checkbox", { name: "Comprado: Café" }),
  ).not.toBeChecked();
  await expect(pendingSummary(a)).toContainText(
    "3 cambios pendientes de sincronizar",
  );
  await expect(
    a.getByText("Los datos pueden estar desactualizados."),
  ).toBeVisible();
  await expect(
    a.getByRole("button", { name: "Añadir producto" }),
  ).toBeDisabled();
  await expect(a.getByRole("button", { name: "Editar Pan" })).toBeDisabled();

  await setOffline(a.context(), false);
  await expect(b.getByRole("checkbox", { name: "Comprado: Pan" })).toBeChecked({
    timeout: 10000,
  });
  await expect(
    b.getByRole("checkbox", { name: "Comprado: Leche" }),
  ).not.toBeChecked({
    timeout: 10000,
  });
  await expect(pendingSummary(a)).toHaveCount(0, { timeout: 10000 });
});

test.describe("intercepted check requests", () => {
  test.use({ serviceWorkers: "block" });

  test("offline checks keep partner detail edits and missing targets are explained", async ({
    shoppingA: a,
    shoppingB: b,
  }) => {
    for (const page of [a, b])
      await page.getByRole("button", { name: "Compras", exact: true }).click();
    const name = `Carrera ${crypto.randomUUID()}`;
    await a.getByRole("button", { name: "Nueva lista" }).click();
    await a.getByLabel("Nombre").fill(name);
    await a.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(b.getByRole("button", { name: new RegExp(name) })).toBeVisible(
      {
        timeout: 10000,
      },
    );
    await a.getByRole("button", { name: new RegExp(name) }).click();
    await b.getByRole("button", { name: new RegExp(name) }).click();
    for (const product of ["Pan", "Queso"]) {
      await a.getByRole("button", { name: "Añadir producto" }).click();
      await a.getByLabel("Nombre").fill(product);
      await a.getByRole("button", { name: "Guardar", exact: true }).click();
      await expect(
        b.getByRole("button", { name: `Editar ${product}` }),
      ).toBeVisible({
        timeout: 10000,
      });
    }

    let entered!: () => void;
    let release!: () => void;
    const intercepted = new Promise<void>((r) => {
      entered = r;
    });
    const gate = new Promise<void>((r) => {
      release = r;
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

    await a.getByRole("checkbox", { name: "Comprado: Queso" }).check();
    await intercepted;
    // Queued behind the unresolved head; sender never overtakes it.
    await a.getByRole("checkbox", { name: "Comprado: Pan" }).check();
    await expect(pendingSummary(a)).toContainText(
      "2 cambios pendientes de sincronizar",
    );

    await b.getByRole("button", { name: "Editar Queso" }).click();
    await b.getByLabel("Nota").fill("Sin sal");
    await b.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(a.getByText(/Sin sal/)).toBeVisible({ timeout: 10000 });

    await deleteShoppingItem(b, "Pan");
    await expect(
      b.getByRole("checkbox", { name: "Comprado: Pan" }),
    ).toHaveCount(0);

    release();
    await expect(
      a.getByRole("alert").filter({ hasText: "El producto ya no existe" }),
    ).toBeVisible({ timeout: 10000 });
    await expect(
      a.getByRole("checkbox", { name: "Comprado: Queso" }),
    ).toBeChecked();
    await expect(
      b.getByRole("checkbox", { name: "Comprado: Queso" }),
    ).toBeChecked({
      timeout: 10000,
    });
    await expect(a.getByText(/Sin sal/)).toBeVisible();
    await expect(
      a.getByRole("checkbox", { name: "Comprado: Pan" }),
    ).toHaveCount(0);
    await expect(
      a.getByRole("alert").filter({ hasText: "El producto ya no existe" }),
    ).toBeVisible();
  });

  test("lost response then partner check does not reverse on retry", async ({
    shoppingA: a,
    shoppingB: b,
  }) => {
    for (const page of [a, b])
      await page.getByRole("button", { name: "Compras", exact: true }).click();
    const name = `Respuesta ${crypto.randomUUID()}`;
    await a.getByRole("button", { name: "Nueva lista" }).click();
    await a.getByLabel("Nombre").fill(name);
    await a.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(b.getByRole("button", { name: new RegExp(name) })).toBeVisible(
      {
        timeout: 10000,
      },
    );
    await a.getByRole("button", { name: new RegExp(name) }).click();
    await b.getByRole("button", { name: new RegExp(name) }).click();
    await a.getByRole("button", { name: "Añadir producto" }).click();
    await a.getByLabel("Nombre").fill("Pan");
    await a.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(
      b.getByRole("checkbox", { name: "Comprado: Pan" }),
    ).toBeVisible({
      timeout: 10000,
    });

    const sequences: number[] = [];
    let drop = true;
    await a.route("**/api/shopping/lists/*/items/*/checked", async (route) => {
      const body = route.request().postDataJSON() as { sequence: number };
      sequences.push(body.sequence);
      if (drop) {
        drop = false;
        await route.fetch();
        await route.abort("failed");
        return;
      }
      await route.continue();
    });
    await a.getByRole("checkbox", { name: "Comprado: Pan" }).check();
    await expect(a.getByRole("button", { name: "Reintentar" })).toBeVisible({
      timeout: 10000,
    });

    // Partner's newer check lands on the server after A's committed-but-unacknowledged check.
    await expect(
      b.getByRole("checkbox", { name: "Comprado: Pan" }),
    ).toBeChecked({
      timeout: 10000,
    });
    await b.getByRole("checkbox", { name: "Comprado: Pan" }).uncheck();
    await expect(
      b.getByRole("checkbox", { name: "Comprado: Pan" }),
    ).not.toBeChecked();

    await a.getByRole("button", { name: "Reintentar" }).click();
    await expect(
      a.getByRole("checkbox", { name: "Comprado: Pan" }),
    ).not.toBeChecked({
      timeout: 10000,
    });
    await expect(
      b.getByRole("checkbox", { name: "Comprado: Pan" }),
    ).not.toBeChecked();
    await expect(pendingSummary(a)).toHaveCount(0, { timeout: 10000 });
    expect(sequences.length).toBeGreaterThanOrEqual(2);
    expect(sequences[1]).toBe(sequences[0]);
  });
});

test("sign-out with pending offline changes can be cancelled or confirmed", async ({
  shoppingA: a,
}) => {
  await a.getByRole("button", { name: "Compras", exact: true }).click();
  const name = `Salir ${crypto.randomUUID()}`;
  await a.getByRole("button", { name: "Nueva lista" }).click();
  await a.getByLabel("Nombre").fill(name);
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await a.getByRole("button", { name: new RegExp(name) }).click();
  await a.getByRole("button", { name: "Añadir producto" }).click();
  await a.getByLabel("Nombre").fill("Pan");
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    a.getByRole("checkbox", { name: "Comprado: Pan" }),
  ).toBeVisible();

  await ensureServiceWorkerReady(a);
  await setOffline(a.context(), true);
  await a.getByRole("checkbox", { name: "Comprado: Pan" }).check();
  await expect(pendingSummary(a)).toBeVisible();

  // Guard also inspects the persisted queue outside Compras.
  await a.getByRole("button", { name: "Tablero", exact: true }).click();
  a.once("dialog", (d) => {
    expect(d.message()).toContain("pendientes de sincronización");
    void d.dismiss();
  });
  await a.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(a.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();

  await openList(a, name);
  await expect(
    a.getByRole("checkbox", { name: "Comprado: Pan" }),
  ).toBeChecked();
  await expect(pendingSummary(a)).toBeVisible();

  await a.getByRole("button", { name: "Tablero", exact: true }).click();
  a.once("dialog", (d) => {
    void d.accept();
  });
  await a.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(a.getByRole("button", { name: "Entrar" })).toBeVisible({
    timeout: 10000,
  });

  // Another account on the same profile neither replays nor inherits A's discarded checks.
  await setOffline(a.context(), false);
  await a.getByLabel("Correo electrónico").fill("partner-b@example.test");
  await a.getByLabel("Contraseña").fill("local-demo-password-b");
  await a.getByRole("button", { name: "Entrar" }).click();
  await openList(a, name);
  await expect(
    a.getByText("Los datos pueden estar desactualizados."),
  ).toHaveCount(0, { timeout: 10_000 });
  await expect(
    a.getByRole("checkbox", { name: "Comprado: Pan" }),
  ).not.toBeChecked();
  await expect(pendingSummary(a)).toHaveCount(0);
});

test("two tabs on the same account share one ordered stream without sequence conflicts", async ({
  shoppingA: a1,
  shoppingB: b,
}) => {
  for (const page of [a1, b])
    await page.getByRole("button", { name: "Compras", exact: true }).click();
  const name = `Pestañas ${crypto.randomUUID()}`;
  await a1.getByRole("button", { name: "Nueva lista" }).click();
  await a1.getByLabel("Nombre").fill(name);
  await a1.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByRole("button", { name: new RegExp(name) })).toBeVisible({
    timeout: 10_000,
  });
  await a1.getByRole("button", { name: new RegExp(name) }).click();
  await b.getByRole("button", { name: new RegExp(name) }).click();
  for (const product of ["Pan", "Leche"]) {
    await a1.getByRole("button", { name: "Añadir producto" }).click();
    await a1.getByLabel("Nombre").fill(product);
    await a1.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(
      b.getByRole("checkbox", { name: `Comprado: ${product}` }),
    ).toBeVisible({ timeout: 10_000 });
  }

  const a2 = await a1.context().newPage();
  try {
    await a2.goto(a1.url());
    await openList(a2, name);

    await ensureServiceWorkerReady(a1);
    await ensureServiceWorkerReady(a2);
    // Ensure both tabs are on the list before checking the shared offline queue.
    await openList(a1, name);
    for (const page of [a1, a2]) {
      await expect(
        page.getByRole("checkbox", { name: "Comprado: Pan" }),
      ).toBeVisible();
      await expect(
        page.getByRole("checkbox", { name: "Comprado: Leche" }),
      ).toBeVisible();
    }

    await setOffline(a1.context(), true);
    await a1.getByRole("checkbox", { name: "Comprado: Pan" }).check();
    await a2.getByRole("checkbox", { name: "Comprado: Leche" }).check();
    await expect(pendingSummary(a1)).toContainText(
      "2 cambios pendientes de sincronizar",
    );

    await setOffline(a1.context(), false);
    await expect(
      b.getByRole("checkbox", { name: "Comprado: Pan" }),
    ).toBeChecked({
      timeout: 10_000,
    });
    await expect(
      b.getByRole("checkbox", { name: "Comprado: Leche" }),
    ).toBeChecked({ timeout: 10_000 });
    await expect(pendingSummary(a1)).toHaveCount(0, { timeout: 10_000 });
    await expect(pendingSummary(a2)).toHaveCount(0, { timeout: 10_000 });
    await expect(a1.getByRole("alert")).toHaveCount(0);
    await expect(a2.getByRole("alert")).toHaveCount(0);
  } finally {
    await setOffline(a1.context(), false);
    await a2.close();
  }
});

test("partner B reloads offline checks and replays them on reconnect", async ({
  shoppingA: a,
  shoppingB: b,
}) => {
  for (const page of [a, b])
    await page.getByRole("button", { name: "Compras", exact: true }).click();
  const name = `Offline B ${crypto.randomUUID()}`;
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
  await ensureServiceWorkerReady(b);
  await setOffline(b.context(), true);
  try {
    await b.getByRole("checkbox", { name: "Comprado: Pan" }).check();
    await b.getByRole("checkbox", { name: "Comprado: Pan" }).uncheck();
    await b.getByRole("checkbox", { name: "Comprado: Pan" }).check();
    await expect(pendingSummary(b)).toContainText("3 cambios pendientes");
    await b.reload();
    await b.getByRole("button", { name: "Compras", exact: true }).click();
    await b.getByRole("button", { name: new RegExp(name) }).click();
    await expect(
      b.getByRole("checkbox", { name: "Comprado: Pan" }),
    ).toBeChecked();
  } finally {
    await setOffline(b.context(), false);
  }
  await expect(a.getByRole("checkbox", { name: "Comprado: Pan" })).toBeChecked({
    timeout: 10000,
  });
  await expect(pendingSummary(b)).toHaveCount(0, { timeout: 10000 });
});
