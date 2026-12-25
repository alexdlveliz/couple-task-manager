import { browserTestURL } from "./environment";
import { test, expect } from "./fixtures";

test.use({ serviceWorkers: "block" });

test("edits one occurrence, preserves a failed save, and confirms series deletion", async ({
  partnerA,
}) => {
  const page = await partnerA.newPage();
  await page.goto(browserTestURL);
  await page.getByLabel("Correo electrónico").fill("partner-a@example.test");
  await page.getByLabel("Contraseña").fill("local-demo-password-a");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByRole("button", { name: "Eventos", exact: true }).click();
  const now = new Date();
  const date = `${String(now.getFullYear())}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const title = `Gestión ${crypto.randomUUID()}`;
  await page.getByRole("button", { name: "Nuevo evento" }).click();
  await page.getByLabel("Título").fill(title);
  await page.getByLabel("Inicio", { exact: true }).fill(`${date}T10:00`);
  await page.getByRole("button", { name: "1 hora", exact: true }).click();
  await page.getByLabel("Repetir").selectOption("daily");
  await page.getByLabel("Finalizar").selectOption("count");
  await page.getByLabel("Número de ocurrencias").fill("2");
  await page.getByRole("button", { name: "Guardar evento" }).click();
  const entry = page
    .locator(".events-agenda")
    .getByRole("button", { name: new RegExp(title) });
  await entry.click();
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Editar evento" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Guardar evento" }),
  ).toBeDisabled();
  await page.getByLabel("Solo este evento").check();
  await page.getByLabel("Título").fill(`${title} editado`);
  await page.route("**/api/events/**", async (route) => {
    if (route.request().method() === "PATCH")
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: {
            code: "SERVICE_UNAVAILABLE",
            message: "Inténtalo de nuevo.",
          },
        }),
      });
    else await route.continue();
  });
  await page.getByRole("button", { name: "Guardar evento" }).click();
  await expect(page.getByRole("alert")).toContainText("Inténtalo de nuevo");
  await expect(page.getByLabel("Título")).toHaveValue(`${title} editado`);
  await page.unroute("**/api/events/**");
  await page.getByRole("button", { name: "Guardar evento" }).click();
  const edited = page
    .locator(".events-agenda")
    .getByRole("button", { name: new RegExp(`${title} editado`) });
  await edited.click();
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  await page.getByLabel("Toda la serie").check();
  await expect(
    page.getByRole("heading", { name: "Editar evento" }),
  ).toBeVisible();
  await expect(
    page.getByText(/se reemplazarán todos los cambios/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancelar" }).click();
  await page.getByRole("button", { name: "Eliminar", exact: true }).click();
  await page.getByLabel("Toda la serie").check();
  await expect(page.getByText(/Confirmas que quieres eliminar/)).toBeVisible();
  await page.route("**/api/events/**", async (route) => {
    if (route.request().method() === "DELETE")
      await route.fulfill({ status: 503, body: "Unavailable" });
    else await route.continue();
  });
  await page.getByRole("button", { name: "Confirmar eliminación" }).click();
  await expect(page.getByRole("alert")).toContainText("No se pudo eliminar");
  await page.unroute("**/api/events/**");
  await page.getByRole("button", { name: "Confirmar eliminación" }).click();
  await expect(edited).toHaveCount(0);
  await expect(page.locator(".events-date[aria-pressed='true']")).toBeFocused();
});

test("preserves later repeated-hour instants when editing only the title", async ({
  browser,
}) => {
  const context = await browser.newContext({
    timezoneId: "America/New_York",
    serviceWorkers: "block",
  });
  try {
    const page = await context.newPage();
    await page.goto(browserTestURL);
    await page.getByLabel("Correo electrónico").fill("partner-a@example.test");
    await page.getByLabel("Contraseña").fill("local-demo-password-a");
    await page.getByRole("button", { name: "Entrar" }).click();
    await page.getByRole("button", { name: "Eventos", exact: true }).click();
    await page.getByRole("button", { name: "Nuevo evento" }).click();
    const title = `Repetida ${crypto.randomUUID()}`;
    await page.getByLabel("Título").fill(title);
    await page.getByLabel("Inicio", { exact: true }).fill("2026-11-01T01:30");
    await page.getByRole("button", { name: "15 minutos", exact: true }).click();
    await page.route("**/api/events", async (route) => {
      if (route.request().method() === "POST") {
        const data = route.request().postDataJSON() as Record<string, unknown>;
        delete data.durationMs;
        await route.continue({
          postData: JSON.stringify({
            ...data,
            startResolution: "later",
            endLocal: "2026-11-01T01:45:30",
            endResolution: "later",
          }),
        });
      } else await route.continue();
    });
    const created = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/events") &&
        response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Guardar evento" }).click();
    expect(
      ((await (await created).json()) as { event: { startInstant: string } })
        .event.startInstant,
    ).toBe("2026-11-01T06:30:00Z");
    await page.unroute("**/api/events");
    const monthDelta = await page.evaluate(() => {
      const now = new Date();
      return (now.getFullYear() - 2026) * 12 + now.getMonth() - 10;
    });
    for (let i = 0; i < Math.abs(monthDelta); i++)
      await page
        .getByRole("button", {
          name: monthDelta > 0 ? "Mes anterior" : "Mes siguiente",
        })
        .click();
    const label = new Intl.DateTimeFormat("es", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      timeZone: "UTC",
    }).format(new Date("2026-11-01T00:00:00Z"));
    await page.getByRole("button", { name: new RegExp(label) }).click();
    await page
      .locator(".events-agenda")
      .getByRole("button", { name: new RegExp(title) })
      .click();
    await page.getByRole("button", { name: "Editar", exact: true }).click();
    await expect(page.getByLabel("Minutos", { exact: true })).toHaveValue("16");
    await page.getByLabel("Título").fill(`${title} editada`);
    const saved = page.waitForResponse(
      (response) =>
        response.request().method() === "PATCH" &&
        response.url().includes("/api/events/"),
    );
    await page.getByRole("button", { name: "Guardar evento" }).click();
    const body = (await saved).request().postDataJSON() as {
      fields: { startResolution: string; durationMs: number };
    };
    expect(body.fields).toMatchObject({
      startResolution: "later",
      durationMs: 960000,
    });
  } finally {
    await context.close();
  }
});
