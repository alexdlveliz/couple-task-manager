import { browserTestURL } from "./environment";
import { test, expect } from "./fixtures";

test.use({ serviceWorkers: "block" });

test("lets partners choose a preset and adjust a precise duration", async ({
  partnerA,
}) => {
  const page = await partnerA.newPage();
  await page.goto(browserTestURL);
  await page.getByLabel("Correo electrónico").fill("partner-a@example.test");
  await page.getByLabel("Contraseña").fill("local-demo-password-a");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByRole("button", { name: "Eventos", exact: true }).click();
  await page.getByRole("button", { name: "Nuevo evento" }).click();
  await page.getByRole("button", { name: "30 minutos", exact: true }).click();
  await expect(page.getByLabel("Horas", { exact: true })).toHaveValue("0");
  await expect(page.getByLabel("Minutos", { exact: true })).toHaveValue("30");
  await page.getByLabel("Horas", { exact: true }).press("ArrowUp");
  await page.getByLabel("Minutos", { exact: true }).press("ArrowDown");
  await expect(page.getByLabel("Horas", { exact: true })).toHaveValue("1");
  await expect(page.getByLabel("Minutos", { exact: true })).toHaveValue("29");
  await page.getByLabel("Horas", { exact: true }).fill("25");
  await expect(page.getByLabel("Horas", { exact: true })).toHaveValue("25");
  await page.getByLabel("Minutos", { exact: true }).press("ArrowUp");
  await expect(page.getByLabel("Minutos", { exact: true })).toHaveValue("30");
  await page.getByRole("button", { name: "2 horas", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "2 horas", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Horas", { exact: true })).toHaveValue("2");
  await expect(page.getByLabel("Minutos", { exact: true })).toHaveValue("0");
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
});

test("partners see shared events and only their own private events", async ({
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
    await page.getByRole("button", { name: "Eventos", exact: true }).click();
  }
  const shared = `Compartido ${crypto.randomUUID()}`;
  const privateTitle = `Privado ${crypto.randomUUID()}`;
  const now = new Date();
  const localDate = `${String(now.getFullYear())}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  for (const [title, visibility] of [
    [shared, "Compartido"],
    [privateTitle, "Privado"],
  ] as const) {
    await a.getByRole("button", { name: "Nuevo evento" }).click();
    await a.getByLabel("Título").fill(title);
    await a.getByLabel("Inicio", { exact: true }).fill(`${localDate}T10:00`);
    await a.getByRole("button", { name: "1 hora", exact: true }).click();
    if (visibility === "Privado") await a.getByLabel(/Privado/).check();
    await a.getByRole("button", { name: "Guardar evento" }).click();
    await expect(a.getByRole("dialog", { name: "Nuevo evento" })).toHaveCount(
      0,
    );
  }
  await b.getByRole("button", { name: "Tablero", exact: true }).click();
  await b.getByRole("button", { name: "Eventos", exact: true }).click();
  await expect(b.locator(".events-agenda").getByText(shared)).toBeVisible();
  await expect(b.getByText(privateTitle)).toHaveCount(0);
  await b.getByRole("button", { name: "Mes siguiente" }).click();
  await b.getByRole("button", { name: "Hoy", exact: true }).click();
  await expect(b.locator(".events-agenda").getByText(shared)).toBeVisible();
  const entry = b
    .locator(".events-agenda")
    .getByRole("button", { name: new RegExp(shared) });
  await entry.click();
  await expect(
    b.getByRole("dialog", { name: "Detalles del evento" }),
  ).toBeVisible();
  await b.getByRole("button", { name: "Cerrar", exact: true }).click();
  await expect(entry).toBeFocused();
  await partnerA.setOffline(true);
  await expect(a.getByText(/Sin conexión/).first()).toBeVisible();
  await expect(a.getByRole("button", { name: "Nuevo evento" })).toBeDisabled();
  await partnerA.setOffline(false);
  await a.getByRole("button", { name: "Cerrar sesión" }).click();
  await a.getByLabel("Correo electrónico").fill("partner-b@example.test");
  await a.getByLabel("Contraseña").fill("local-demo-password-b");
  await a.getByRole("button", { name: "Entrar" }).click();
  await a.getByRole("button", { name: "Eventos", exact: true }).click();
  await expect(a.locator(".events-agenda").getByText(shared)).toBeVisible();
  await expect(a.getByText(privateTitle)).toHaveCount(0);
});

test("places a multi-day event on overlapping dates but excludes its midnight end", async ({
  partnerA,
}) => {
  const page = await partnerA.newPage();
  await page.goto(browserTestURL);
  await page.getByLabel("Correo electrónico").fill("partner-a@example.test");
  await page.getByLabel("Contraseña").fill("local-demo-password-a");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByRole("button", { name: "Eventos", exact: true }).click();
  const today = new Date();
  const localDate = (d: Date) =>
    `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const tomorrow = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() + 1,
  );
  const after = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() + 2,
  );
  const dayLabel = (d: Date) =>
    new Intl.DateTimeFormat("es", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())));
  const title = `Viaje ${crypto.randomUUID()}`;
  await page.getByRole("button", { name: "Nuevo evento" }).click();
  await page.getByLabel("Título").fill(title);
  await page
    .getByLabel("Inicio", { exact: true })
    .fill(`${localDate(today)}T23:00`);
  await page.getByLabel("Horas", { exact: true }).fill("25");
  await expect(page.getByLabel("Fin", { exact: true })).toHaveCount(0);
  await page.getByLabel("Horas", { exact: true }).fill("0");
  await page.getByRole("button", { name: "Guardar evento" }).click();
  await expect(page.getByText(/Revisa la duración del evento/)).toBeVisible();
  await page.getByLabel("Horas", { exact: true }).fill("25");
  await page
    .getByLabel("Inicio", { exact: true })
    .fill(`${localDate(today)}T22:00`);
  await expect(page.getByLabel("Horas", { exact: true })).toHaveValue("25");
  await page
    .getByLabel("Inicio", { exact: true })
    .fill(`${localDate(today)}T23:00`);
  await page.getByRole("button", { name: "Guardar evento" }).click();
  await expect(page.locator(".events-agenda").getByText(title)).toBeVisible();
  const tomorrowButton = page.getByRole("button", {
    name: new RegExp(dayLabel(tomorrow)),
  });
  if (!(await tomorrowButton.count()))
    await page.getByRole("button", { name: "Mes siguiente" }).click();
  await tomorrowButton.click();
  await expect(page.locator(".events-agenda").getByText(title)).toBeVisible();
  const afterButton = page.getByRole("button", {
    name: new RegExp(dayLabel(after)),
  });
  if (!(await afterButton.count()))
    await page.getByRole("button", { name: "Mes siguiente" }).click();
  await afterButton.click();
  await expect(page.locator(".events-agenda").getByText(title)).toHaveCount(0);
});

test("preserves form values on server validation without time zone controls", async ({
  partnerA,
}) => {
  const page = await partnerA.newPage();
  await page.goto(browserTestURL);
  await page.getByLabel("Correo electrónico").fill("partner-a@example.test");
  await page.getByLabel("Contraseña").fill("local-demo-password-a");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByRole("button", { name: "Eventos", exact: true }).click();
  await page.getByRole("button", { name: "Nuevo evento" }).click();
  await expect(page.getByLabel("Zona horaria")).toHaveCount(0);
  await expect(page.getByText(/horario de verano/)).toHaveCount(0);
  await page.getByLabel("Título").fill("Evento de prueba");
  await page.getByLabel("Inicio", { exact: true }).fill("2026-12-16T09:00");
  await page.getByRole("button", { name: "2 horas", exact: true }).click();
  await page.route("**/api/events", async (route) => {
    if (route.request().method() === "POST")
      await route.fulfill({
        status: 400,
        json: {
          error: {
            code: "VALIDATION_ERROR",
            message: "Revisa los datos.",
            fields: { title: "Revisa el título." },
          },
        },
      });
    else await route.continue();
  });
  await page.getByRole("button", { name: "Guardar evento" }).click();
  await expect(page.getByRole("alert")).toContainText("Revisa el título.");
  await expect(page.getByLabel("Título")).toHaveValue("Evento de prueba");
  await expect(page.getByLabel("Título")).toHaveAttribute(
    "aria-describedby",
    "event-form-error",
  );
});

test("shows all events in the selected-day agenda without adding them to other sections", async ({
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
  const prefix = `Agenda ${crypto.randomUUID()}`;
  for (let i = 0; i < 3; i++) {
    await page.getByRole("button", { name: "Nuevo evento" }).click();
    await page.getByLabel("Título").fill(`${prefix} ${String(i)}`);
    await page.getByLabel("Inicio", { exact: true }).fill(`${date}T10:00`);
    await page.getByRole("button", { name: "1 hora", exact: true }).click();
    await page.getByRole("button", { name: "Guardar evento" }).click();
    await expect(
      page.getByRole("dialog", { name: "Nuevo evento" }),
    ).toHaveCount(0);
  }
  for (let i = 0; i < 3; i++)
    await expect(
      page.locator(".events-agenda").getByText(`${prefix} ${String(i)}`),
    ).toBeVisible();
  if ((page.viewportSize()?.width ?? 0) > 600) {
    const selected = page
      .locator(".events-day")
      .filter({ has: page.locator('button[aria-pressed="true"]') });
    const overflow = selected.getByRole("button", { name: /Ver \d+ eventos/ });
    await expect(overflow).toBeVisible();
    await overflow.click();
    await expect(
      page.locator(".events-agenda").getByText(`${prefix} 2`),
    ).toBeVisible();
  }
  await page.getByRole("button", { name: "Tablero", exact: true }).click();
  await expect(page.getByText(prefix)).toHaveCount(0);
  await page
    .getByRole("button", { name: "Lista de deseos", exact: true })
    .click();
  await expect(page.getByText(prefix)).toHaveCount(0);
});

test("calendar date targets remain separate at 320px", async ({ partnerA }) => {
  const page = await partnerA.newPage();
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(browserTestURL);
  await page.getByLabel("Correo electrónico").fill("partner-a@example.test");
  await page.getByLabel("Contraseña").fill("local-demo-password-a");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByRole("button", { name: "Eventos", exact: true }).click();
  const cells = page.locator(".events-day > button:first-child");
  await expect(cells.first()).toBeVisible();
  await expect(page.locator(".events-day-entries").first()).toBeHidden();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  const boxes = await cells.evaluateAll((elements) =>
    elements.slice(0, 7).map((element) => {
      const box = element.getBoundingClientRect();
      return {
        x: box.x,
        right: box.right,
        width: box.width,
        height: box.height,
      };
    }),
  );
  expect(boxes).toHaveLength(7);
  for (const [i, box] of boxes.entries()) {
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    if (i > 0) expect(box.x).toBeGreaterThanOrEqual(boxes[i - 1].right - 0.1);
  }
});

test("shows a shared event in each viewer's device time zone", async ({
  browser,
}) => {
  const guatemala = await browser.newContext({
    timezoneId: "America/Guatemala",
    serviceWorkers: "block",
  });
  const newYork = await browser.newContext({
    timezoneId: "America/New_York",
    serviceWorkers: "block",
  });
  try {
    const a = await guatemala.newPage();
    const b = await newYork.newPage();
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
      await page.getByRole("button", { name: "Eventos", exact: true }).click();
    }
    const date = await a.evaluate(() => {
      const now = new Date();
      return `${String(now.getFullYear())}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    });
    const title = `Zona ${crypto.randomUUID()}`;
    await a.getByRole("button", { name: "Nuevo evento" }).click();
    await a.getByLabel("Título").fill(title);
    await a.getByLabel("Inicio", { exact: true }).fill(`${date}T12:00`);
    await a.getByRole("button", { name: "1 hora", exact: true }).click();
    const saved = a.waitForResponse(
      (response) =>
        response.url().endsWith("/api/events") &&
        response.request().method() === "POST",
    );
    await a.getByRole("button", { name: "Guardar evento" }).click();
    const body = (await (await saved).json()) as {
      event: { timeZone: string; startInstant: string };
    };
    expect(body.event.timeZone).toBe("UTC");
    expect(body.event.startInstant).toBe(`${date}T18:00:00Z`);
    await b.getByRole("button", { name: "Tablero", exact: true }).click();
    await b.getByRole("button", { name: "Eventos", exact: true }).click();
    const eventDay = new Intl.DateTimeFormat("es", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      timeZone: "America/New_York",
    }).format(new Date(body.event.startInstant));
    const eventDate = b.getByRole("button", {
      name: new RegExp(`^${eventDay},`),
    });
    await expect(b.getByRole("button", { name: "Mes anterior" })).toBeVisible();
    if ((await eventDate.count()) === 0)
      await b.getByRole("button", { name: "Mes anterior" }).click();
    await eventDate.click();
    const entry = b
      .locator(".events-agenda")
      .getByRole("button", { name: new RegExp(title) });
    await entry.click();
    const expectedDate = new Intl.DateTimeFormat("es", {
      dateStyle: "long",
      timeZone: "America/New_York",
    }).format(new Date(body.event.startInstant));
    const expectedTime = new Intl.DateTimeFormat("es", {
      timeStyle: "short",
      timeZone: "America/New_York",
    }).format(new Date(body.event.startInstant));
    const details = b.getByRole("dialog", { name: "Detalles del evento" });
    const start = details.getByText(/^Inicio:/);
    await expect(start).toContainText(expectedDate);
    await expect(start).toContainText(expectedTime);
    await expect(
      b.getByRole("dialog", { name: "Detalles del evento" }),
    ).toContainText("America/New_York");
  } finally {
    await guatemala.close();
    await newYork.close();
  }
});
