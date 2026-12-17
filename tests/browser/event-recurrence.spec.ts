import { browserTestURL } from "./environment";
import { test, expect } from "./fixtures";

test.use({ serviceWorkers: "block" });

for (const frequency of ["daily", "monthly", "yearly"]) {
  test(`creates a ${frequency} series with no end`, async ({ partnerA }) => {
    const page = await partnerA.newPage();
    await page.goto(browserTestURL);
    await page.getByLabel("Correo electrónico").fill("partner-a@example.test");
    await page.getByLabel("Contraseña").fill("local-demo-password-a");
    await page.getByRole("button", { name: "Entrar" }).click();
    await page.getByRole("button", { name: "Eventos", exact: true }).click();
    await page.getByRole("button", { name: "Nuevo evento" }).click();
    await page.getByLabel("Título").fill(`Serie ${crypto.randomUUID()}`);
    await page.getByLabel("Inicio", { exact: true }).fill("2026-12-16T10:00");
    await page.getByLabel("Fin", { exact: true }).fill("2026-12-16T11:00");
    await page.getByLabel("Repetir").selectOption(frequency);
    await page.getByLabel("Intervalo").fill("2");
    await page.getByLabel("Si una hora futura no existe").selectOption("skip");
    await page
      .getByLabel("Si una hora futura se repite")
      .selectOption("earlier");
    const saved = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/events") &&
        response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Guardar evento" }).click();
    expect(await (await saved).json()).toMatchObject({
      event: {
        recurrence: { frequency, interval: 2, ending: { type: "never" } },
      },
    });
    await expect(
      page.getByRole("dialog", { name: "Nuevo evento" }),
    ).toHaveCount(0);
  });
}

test("creates a weekly series with a count and displays its next occurrence", async ({
  partnerA,
}) => {
  const page = await partnerA.newPage();
  await page.goto(browserTestURL);
  await page.getByLabel("Correo electrónico").fill("partner-a@example.test");
  await page.getByLabel("Contraseña").fill("local-demo-password-a");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByRole("button", { name: "Eventos", exact: true }).click();
  const today = new Date();
  const date = (d: Date) =>
    `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const next = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() + 7,
  );
  const title = `Repetición ${crypto.randomUUID()}`;
  await page.getByRole("button", { name: "Nuevo evento" }).click();
  await page.getByLabel("Título").fill(title);
  await page.getByLabel("Inicio", { exact: true }).fill(`${date(today)}T10:00`);
  await page.getByLabel("Fin", { exact: true }).fill(`${date(today)}T11:00`);
  await page.getByLabel("Repetir").selectOption("weekly");
  await page.getByLabel("Finalizar").selectOption("count");
  await page.getByLabel("Número de ocurrencias").fill("2");
  await page.getByLabel("Si una hora futura no existe").selectOption("skip");
  await page.getByLabel("Si una hora futura se repite").selectOption("later");
  await page.getByRole("button", { name: "Guardar evento" }).click();
  await expect(page.getByRole("dialog", { name: "Nuevo evento" })).toHaveCount(
    0,
  );
  if (next.getMonth() !== today.getMonth())
    await page.getByRole("button", { name: "Mes siguiente" }).click();
  const day = new Intl.DateTimeFormat("es", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(
    new Date(Date.UTC(next.getFullYear(), next.getMonth(), next.getDate())),
  );
  await page.getByRole("button", { name: new RegExp(day) }).click();
  await expect(page.locator(".events-agenda").getByText(title)).toBeVisible();
});

test("saves selected weekdays, an inclusive ending and DST choices", async ({
  partnerA,
}) => {
  const page = await partnerA.newPage();
  await page.goto(browserTestURL);
  await page.getByLabel("Correo electrónico").fill("partner-a@example.test");
  await page.getByLabel("Contraseña").fill("local-demo-password-a");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByRole("button", { name: "Eventos", exact: true }).click();
  await page.getByRole("button", { name: "Nuevo evento" }).click();
  await page.getByLabel("Título").fill(`Semana ${crypto.randomUUID()}`);
  await page.getByLabel("Inicio", { exact: true }).fill("2026-12-16T10:00");
  await page.getByLabel("Fin", { exact: true }).fill("2026-12-16T11:00");
  await page.getByLabel("Repetir").selectOption("weekly");
  const weekdayTarget = page.getByLabel("Viernes", { exact: true });
  const bounds = await weekdayTarget.evaluate((input) => ({
    input: input.getBoundingClientRect().width,
    label: input.parentElement?.getBoundingClientRect().height ?? 0,
  }));
  expect(bounds.input).toBeLessThan(40);
  expect(bounds.label).toBeGreaterThanOrEqual(44);
  await weekdayTarget.check();
  await expect(page.getByText(/Se repite cada/)).toContainText(
    "Miércoles, Viernes",
  );
  await page.getByLabel("Intervalo").fill("2");
  await page.getByLabel("Finalizar").selectOption("until");
  await page.getByLabel("Fecha final").fill("2027-01-15");
  await page.getByLabel("Si una hora futura no existe").selectOption("forward");
  await page.getByLabel("Si una hora futura se repite").selectOption("earlier");
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/events") &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Guardar evento" }).click();
  const response = await saved;
  expect(response.status()).toBe(201);
  expect(await response.json()).toMatchObject({
    event: {
      recurrence: {
        frequency: "weekly",
        interval: 2,
        weekdays: [3, 5],
        ending: { type: "until", untilDate: "2027-01-15" },
      },
      dstPolicy: { gap: "forward", overlap: "earlier" },
    },
  });
});

test("retains entered fields when the recurrence ending is invalid", async ({
  partnerA,
}) => {
  const page = await partnerA.newPage();
  await page.goto(browserTestURL);
  await page.getByLabel("Correo electrónico").fill("partner-a@example.test");
  await page.getByLabel("Contraseña").fill("local-demo-password-a");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByRole("button", { name: "Eventos", exact: true }).click();
  await page.getByRole("button", { name: "Nuevo evento" }).click();
  await page.getByLabel("Título").fill("Plan conservado");
  await page.getByLabel("Inicio", { exact: true }).fill("2026-12-16T10:00");
  await page.getByLabel("Fin", { exact: true }).fill("2026-12-16T11:00");
  await page.getByLabel("Repetir").selectOption("daily");
  await page.getByLabel("Finalizar").selectOption("until");
  await page.getByLabel("Fecha final").fill("2026-12-15");
  await page.getByLabel("Si una hora futura no existe").selectOption("skip");
  await page.getByLabel("Si una hora futura se repite").selectOption("earlier");
  await page.getByRole("button", { name: "Guardar evento" }).click();
  await expect(page.getByRole("alert")).toContainText("Revisa la repetición");
  await expect(page.getByLabel("Título")).toHaveValue("Plan conservado");
  await expect(page.getByLabel("Fecha final")).toHaveValue("2026-12-15");
});
