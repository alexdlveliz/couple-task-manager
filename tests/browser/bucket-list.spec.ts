import { browserTestURL } from "./environment";
import { test, expect } from "./fixtures";

test.describe("controlled bucket-list responses", () => {
  test.use({ serviceWorkers: "block" });

  test("partners edit, complete, reopen and delete ideas", async ({
    partnerA,
    partnerB,
    browserName,
  }) => {
    test.slow(
      browserName === "webkit",
      "WebKit can take longer to complete the two-partner flow.",
    );
    const a = await partnerA.newPage();
    const b = await partnerB.newPage();
    for (const [page, partner] of [
      [a, "a"],
      [b, "b"],
    ] as const) {
      await page.goto(browserTestURL);
      await page
        .getByLabel("Correo electrónico")
        .fill(`partner-${partner}@example.test`);
      await page
        .getByLabel("Contraseña")
        .fill(`local-demo-password-${partner}`);
      await page.getByRole("button", { name: "Entrar" }).click();
      await page.getByRole("button", { name: "Lista de deseos" }).click();
    }
    const title = `Plan ${crypto.randomUUID()}`;
    await a.getByRole("button", { name: "+ Nueva idea" }).click();
    await a.getByLabel("Título").fill(title);
    await a.getByLabel("Categoría", { exact: true }).selectOption("planes");
    await a.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(
      a.getByRole("button", { name: new RegExp(title) }),
    ).toBeVisible();
    await b.getByRole("button", { name: "Tablero", exact: true }).click();
    await b.getByRole("button", { name: "Lista de deseos" }).click();
    await b.getByRole("button", { name: new RegExp(title) }).click();
    await b.getByRole("button", { name: "Editar", exact: true }).click();
    await b.getByLabel("Descripción (opcional)").fill("Un plan compartido");
    await b.getByRole("button", { name: "Añadir enlace" }).click();
    await b.getByLabel("Dirección").fill("https://example.org/plan");
    await b.getByLabel("Etiqueta (opcional)").fill("Detalles");
    await b.route(
      "**/api/bucket-list/*",
      async (route) => {
        if (route.request().method() === "PUT") {
          await route.fulfill({
            status: 500,
            json: { error: { message: "Inténtalo de nuevo." } },
          });
        } else await route.continue();
      },
      { times: 1 },
    );
    await b.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(b.getByRole("alert")).toContainText("Inténtalo de nuevo.");
    await expect(b.getByLabel("Descripción (opcional)")).toHaveValue(
      "Un plan compartido",
    );
    await expect(b.getByLabel("Dirección")).toHaveValue(
      "https://example.org/plan",
    );
    await b.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(b.getByText("Cambios guardados.")).toBeVisible();
    await b.getByRole("button", { name: "Planes", exact: true }).click();
    await b.getByRole("button", { name: new RegExp(title) }).click();
    await expect(b.getByRole("link", { name: "Detalles" })).toHaveAttribute(
      "href",
      "https://example.org/plan",
    );
    await b.getByRole("button", { name: "Marcar como completada" }).click();
    const second = `Otra idea ${crypto.randomUUID()}`;
    await b.getByRole("button", { name: "+ Nueva idea" }).click();
    await b.getByLabel("Título").fill(second);
    await b.getByLabel("Categoría", { exact: true }).selectOption("comida");
    await b.getByRole("button", { name: "Guardar", exact: true }).click();
    await b.getByRole("button", { name: new RegExp(second) }).click();
    await b.getByRole("button", { name: "Marcar como completada" }).click();
    await b.getByRole("button", { name: "Planes", exact: true }).click();
    await b.getByRole("button", { name: "Completados", exact: true }).click();
    const rows = b.locator(".bucket-row");
    await expect(
      b.getByRole("button", { name: new RegExp(title) }),
    ).toBeVisible();
    await expect(
      b.getByRole("button", { name: new RegExp(second) }),
    ).toBeVisible();
    const completedTitles = await rows.allTextContents();
    expect(
      completedTitles.findIndex((row) => row.includes(second)),
    ).toBeLessThan(completedTitles.findIndex((row) => row.includes(title)));
    await b.getByRole("button", { name: new RegExp(second) }).click();
    await b.getByRole("button", { name: "Editar", exact: true }).click();
    await b.getByRole("button", { name: "Eliminar", exact: true }).click();
    await b.getByRole("button", { name: "Cancelar" }).click();
    await b.getByRole("button", { name: "Editar", exact: true }).click();
    await b.getByRole("button", { name: "Eliminar", exact: true }).click();
    await b.getByRole("button", { name: "Eliminar permanentemente" }).click();
    await expect(
      b.getByRole("button", { name: new RegExp(second) }),
    ).toHaveCount(0);
    await b.getByRole("button", { name: new RegExp(title) }).click();
    await b.getByRole("button", { name: "Editar", exact: true }).click();
    await b.getByRole("button", { name: "Eliminar", exact: true }).click();
    await expect(b.getByRole("dialog")).toContainText(title);
    await b.getByRole("button", { name: "Cancelar" }).click();
    await b.getByRole("button", { name: "Reabrir" }).click();
    await b.getByRole("button", { name: "Pendientes", exact: true }).click();
    await expect(
      b.getByRole("button", { name: "Planes", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await b.getByRole("button", { name: new RegExp(title) }).click();
    await b.getByRole("button", { name: "Editar", exact: true }).click();
    await b.getByRole("button", { name: "Eliminar", exact: true }).click();
    await b.getByRole("button", { name: "Eliminar permanentemente" }).click();
    await expect(b.getByText("Idea eliminada.")).toBeVisible();
  });

  test("shows Spanish empty and validation states", async ({ partnerA }) => {
    const page = await partnerA.newPage();
    await page.route("**/api/bucket-list", async (route) => {
      await route.fulfill({
        json: { revision: 0, entries: [] },
        headers: { ETag: '"bucket-r0"' },
      });
    });
    await page.goto(browserTestURL);
    await page.getByLabel("Correo electrónico").fill("partner-a@example.test");
    await page.getByLabel("Contraseña").fill("local-demo-password-a");
    await page.getByRole("button", { name: "Entrar" }).click();
    await page.getByRole("button", { name: "Lista de deseos" }).click();
    await expect(
      page.getByText("Todavía no hay ideas pendientes."),
    ).toBeVisible();
    await page
      .getByRole("group", { name: "Categorías" })
      .getByRole("button", { name: "Compras", exact: true })
      .click();
    await expect(
      page.getByText("No hay ideas pendientes en esta categoría."),
    ).toBeVisible();
    const newIdea = page.getByRole("button", { name: "+ Nueva idea" });
    await newIdea.press("Enter");
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(page.getByRole("alert")).toHaveText("Escribe un título.");
    await page.getByLabel("Título").fill("Idea");
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(page.getByRole("alert")).toHaveText(
      "Selecciona una categoría.",
    );
    await page.getByRole("button", { name: "Cancelar" }).click();
    await expect(newIdea).toBeFocused();
  });

  test("refreshes again when focus returns during an in-flight read", async ({
    partnerA,
  }) => {
    const page = await partnerA.newPage();
    let release: (() => void) | undefined;
    let reads = 0;
    await page.route("**/api/bucket-list", async (route) => {
      if (route.request().method() !== "GET") return route.continue();
      const listIsOpen = await page
        .getByRole("button", { name: "Lista de deseos" })
        .getAttribute("aria-current");
      if (listIsOpen !== "page") return route.continue();
      reads += 1;
      if (reads === 1)
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      await route.continue();
    });
    await page.goto(browserTestURL);
    await page.getByLabel("Correo electrónico").fill("partner-a@example.test");
    await page.getByLabel("Contraseña").fill("local-demo-password-a");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.locator(".wish-summary")).not.toContainText(
      "Cargando ideas…",
    );
    await page.getByRole("button", { name: "Lista de deseos" }).click();
    await expect.poll(() => reads).toBe(1);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    if (!release) throw new Error("Expected a pending read");
    release();
    await expect.poll(() => reads).toBeGreaterThan(1);
  });
});

test("both partners create and browse ideas online", async ({
  partnerA,
  partnerB,
  browserName,
}) => {
  test.slow(
    browserName === "webkit",
    "WebKit can take longer to complete the two-partner flow.",
  );
  const a = await partnerA.newPage();
  const b = await partnerB.newPage();
  for (const [page, partner] of [
    [a, "a"],
    [b, "b"],
  ] as const) {
    await page.goto(browserTestURL);
    await page
      .getByLabel("Correo electrónico")
      .fill(`partner-${partner}@example.test`);
    await page.getByLabel("Contraseña").fill(`local-demo-password-${partner}`);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(
      page.getByRole("button", { name: "Tablero", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await page.getByRole("button", { name: "Lista de deseos" }).click();
    await expect(
      page.getByRole("button", { name: "Pendientes", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByRole("button", { name: "Todas", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
  }
  const first = `Viaje ${crypto.randomUUID()}`;
  const second = `Cena ${crypto.randomUUID()}`;
  await a.getByRole("button", { name: "+ Nueva idea" }).click();
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(a.getByRole("alert")).toContainText("Escribe un título.");
  await a.getByLabel("Título").fill(first);
  await a.getByLabel("Categoría", { exact: true }).selectOption("viajes");
  await a.getByRole("button", { name: "Añadir enlace" }).click();
  await a.getByLabel("Dirección").fill("https://example.org");
  await a.getByLabel("Etiqueta (opcional)").fill("Más información");
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    a.getByRole("button", { name: new RegExp(first) }),
  ).toBeVisible();
  await b.getByRole("button", { name: "Tablero", exact: true }).click();
  await b.getByRole("button", { name: "Lista de deseos" }).click();
  await expect(
    b.getByRole("button", { name: new RegExp(first) }),
  ).toBeVisible();
  await b.getByRole("button", { name: "+ Nueva idea" }).click();
  await b.getByLabel("Título").fill(second);
  await b.getByLabel("Categoría", { exact: true }).selectOption("comida");
  await b.getByRole("button", { name: "Añadir enlace" }).click();
  await b.getByLabel("Dirección").fill("https://example.com");
  await b.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.locator(".bucket-row").first()).toContainText(second);
  await b.getByRole("button", { name: "Viajes", exact: true }).click();
  await expect(b.getByRole("button", { name: new RegExp(second) })).toHaveCount(
    0,
  );
  await b.getByRole("button", { name: new RegExp(first) }).click();
  await expect(
    b.getByRole("link", { name: "Más información" }),
  ).toHaveAttribute("href", "https://example.org");
  await b
    .getByRole("button", { name: "‹ Lista de deseos", exact: true })
    .click();
  await a.getByRole("button", { name: "Tablero", exact: true }).click();
  await a.getByRole("button", { name: "Lista de deseos" }).click();
  await a.getByRole("button", { name: new RegExp(second) }).click();
  await expect(
    a.getByRole("link", { name: "https://example.com" }),
  ).toHaveAttribute("href", "https://example.com");
  await a
    .getByRole("button", { name: "‹ Lista de deseos", exact: true })
    .click();
  await a.getByRole("button", { name: "Tablero", exact: true }).click();
  await expect(a.getByRole("button", { name: "Nueva tarea" })).toBeVisible();
});

test("shares ideas and preserves a read-only copy offline", async ({
  partnerA,
  partnerB,
}) => {
  const a = await partnerA.newPage();
  const b = await partnerB.newPage();
  for (const [page, partner] of [
    [a, "a"],
    [b, "b"],
  ] as const) {
    await page.goto(browserTestURL);
    await page
      .getByLabel("Correo electrónico")
      .fill(`partner-${partner}@example.test`);
    await page.getByLabel("Contraseña").fill(`local-demo-password-${partner}`);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(
      page.getByRole("button", { name: "Tablero", exact: true }),
    ).toHaveAttribute("aria-current", "page");
  }
  const title = `Desayuno ${crypto.randomUUID()}`;
  await a.getByRole("button", { name: "Lista de deseos" }).click();
  await a.getByRole("button", { name: "+ Nueva idea" }).click();
  await a.getByLabel("Título").fill(title);
  await a.getByLabel("Categoría", { exact: true }).selectOption("comida");
  await a.getByLabel("Presupuesto (opcional)").fill("Q150 por persona");
  await a.getByRole("button", { name: "Añadir enlace" }).click();
  await a.getByLabel("Dirección").fill("https://example.org");
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    a.getByRole("button", { name: new RegExp(title) }),
  ).toBeVisible();

  await b.getByRole("button", { name: "Lista de deseos" }).click();
  const row = b.getByRole("button", { name: new RegExp(title) });
  await b.getByRole("button", { name: "Viajes", exact: true }).click();
  await expect(row).toHaveCount(0);
  await b.getByRole("button", { name: "Comida", exact: true }).click();
  await row.click();
  await expect(
    b.getByRole("link", { name: "https://example.org" }),
  ).toHaveAttribute("href", "https://example.org");
  await b.getByRole("button", { name: "Marcar como completada" }).click();
  await expect(b.getByText("Idea completada.")).toBeVisible();
  await expect(row).toHaveCount(0);
  await b.getByRole("button", { name: "Completados", exact: true }).click();
  await row.click();
  await b.getByRole("button", { name: "Editar", exact: true }).click();
  await b.getByRole("button", { name: "Eliminar", exact: true }).click();
  await b.getByRole("button", { name: "Cancelar" }).click();
  await expect(b.getByRole("heading", { name: title })).toBeVisible();
  await b
    .getByRole("button", { name: "‹ Lista de deseos", exact: true })
    .click();

  await partnerB.setOffline(true);
  await b.getByRole("button", { name: "Tablero", exact: true }).click();
  await b.getByRole("button", { name: "Lista de deseos" }).click();
  await b.getByRole("button", { name: "Completados", exact: true }).click();
  await expect(
    b.getByRole("region").getByText("Los datos pueden estar desactualizados."),
  ).toBeVisible();
  await row.click();
  await expect(b.getByRole("button", { name: "Reabrir" })).toBeDisabled();
  await partnerB.setOffline(false);
  await b.getByRole("button", { name: "Reabrir" }).click();
  await expect(b.getByText("Idea reabierta.")).toBeVisible();
  await b.getByRole("button", { name: "Pendientes" }).click();
  await row.click();
  await b.getByRole("button", { name: "Editar", exact: true }).click();
  await b.getByRole("button", { name: "Eliminar", exact: true }).click();
  await b.getByRole("button", { name: "Eliminar permanentemente" }).click();
  await expect(b.getByText("Idea eliminada.")).toBeVisible();
  await expect(row).toHaveCount(0);
});

test("explains an unavailable first list and recovers after reconnecting", async ({
  partnerA,
}) => {
  const page = await partnerA.newPage();
  await page.goto(browserTestURL);
  await page.getByLabel("Correo electrónico").fill("partner-a@example.test");
  await page.getByLabel("Contraseña").fill("local-demo-password-a");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(
    page.getByRole("button", { name: "Lista de deseos" }),
  ).toBeVisible();
  await partnerA.setOffline(true);
  await page.getByRole("button", { name: "Lista de deseos" }).click();
  await expect(
    page.getByText("Conéctate para cargar la lista de deseos."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "+ Nueva idea" }),
  ).toBeDisabled();
  await partnerA.setOffline(false);
  await expect(
    page.getByText("Conéctate para cargar la lista de deseos."),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "+ Nueva idea" }),
  ).toBeEnabled();
});

test("clears the saved list and another open tab on sign-out", async ({
  partnerA,
}) => {
  const first = await partnerA.newPage();
  await first.goto(browserTestURL);
  await first.getByLabel("Correo electrónico").fill("partner-a@example.test");
  await first.getByLabel("Contraseña").fill("local-demo-password-a");
  await first.getByRole("button", { name: "Entrar" }).click();
  await expect(first.getByText("Actualizado", { exact: true })).toBeVisible();
  await first.getByRole("button", { name: "Lista de deseos" }).click();
  await expect(
    first.getByRole("button", { name: "+ Nueva idea" }),
  ).toBeEnabled();
  const second = await partnerA.newPage();
  await second.goto(browserTestURL);
  await second.getByRole("button", { name: "Lista de deseos" }).click();
  await expect(
    second.getByRole("button", { name: "+ Nueva idea" }),
  ).toBeEnabled();
  await first.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(
    second.getByRole("heading", { name: "Iniciar sesión" }),
  ).toBeVisible();
  await partnerA.setOffline(true);
  await second.reload();
  await expect(
    second.getByRole("button", { name: "Lista de deseos" }),
  ).toHaveCount(0);
});

test.describe("failed refresh", () => {
  test.use({ serviceWorkers: "block" });

  test("keeps the last list read-only after a failed refresh and recovers", async ({
    partnerA,
    partnerB,
  }) => {
    const a = await partnerA.newPage();
    const b = await partnerB.newPage();
    for (const [page, partner] of [
      [a, "a"],
      [b, "b"],
    ] as const) {
      await page.goto(browserTestURL);
      await page
        .getByLabel("Correo electrónico")
        .fill(`partner-${partner}@example.test`);
      await page
        .getByLabel("Contraseña")
        .fill(`local-demo-password-${partner}`);
      await page.getByRole("button", { name: "Entrar" }).click();
      await page.getByRole("button", { name: "Lista de deseos" }).click();
      await expect(
        page.getByRole("button", { name: "+ Nueva idea" }),
      ).toBeEnabled();
    }
    const title = `Sincronización ${crypto.randomUUID()}`;
    await a.getByRole("button", { name: "+ Nueva idea" }).click();
    await a.getByLabel("Título").fill(title);
    await a.getByLabel("Categoría", { exact: true }).selectOption("planes");
    await a.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(
      a.getByRole("button", { name: new RegExp(title) }),
    ).toBeVisible();
    let blockedReads = 0;
    await a.route("**/api/bucket-list", (route) => {
      blockedReads++;
      return route.abort();
    });
    await a.bringToFront();
    await a.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect.poll(() => blockedReads).toBeGreaterThan(0);
    await expect(
      a.getByText("Los datos pueden estar desactualizados."),
    ).toBeVisible();
    await expect(
      a.getByRole("button", { name: "+ Nueva idea" }),
    ).toBeDisabled();
    await a.getByRole("button", { name: new RegExp(title) }).click();
    await expect(
      a.getByRole("button", { name: "Editar", exact: true }),
    ).toBeDisabled();
    await a
      .getByRole("button", { name: "‹ Lista de deseos", exact: true })
      .click();
    await b.getByRole("button", { name: "Tablero", exact: true }).click();
    await b.getByRole("button", { name: "Lista de deseos" }).click();
    await b.getByRole("button", { name: new RegExp(title) }).click();
    await b.getByRole("button", { name: "Marcar como completada" }).click();
    await a.unroute("**/api/bucket-list");
    await a.getByRole("button", { name: "Actualizar lista" }).click();
    await expect(
      a.getByText("Los datos pueden estar desactualizados."),
    ).toHaveCount(0);
    await expect(a.getByRole("button", { name: "+ Nueva idea" })).toBeEnabled();
    await expect(
      a.getByRole("button", { name: new RegExp(title) }),
    ).toHaveCount(0);
    await a.getByRole("button", { name: "Completados", exact: true }).click();
    await expect(
      a.getByRole("button", { name: new RegExp(title) }),
    ).toBeVisible();
  });
});
