import { test, expect } from "@playwright/test";

test.use({ serviceWorkers: "block" });

test("explains blocked notifications and saves an event without permission", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: { permission: "denied" },
    });
    Object.defineProperty(window, "PushManager", {
      configurable: true,
      value: function PushManagerMock() {},
    });
  });
  await page.route("**/api/notifications/config", (route) =>
    route.fulfill({
      json: { available: true, publicKey: "test", problem: null },
    }),
  );
  await page.goto("/");
  await page.getByLabel("Correo electrónico").fill("partner-a@example.test");
  await page.getByLabel("Contraseña").fill("local-demo-password-a");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByRole("button", { name: "Eventos", exact: true }).click();
  await expect(
    page.getByText(/24 horas antes y al inicio de cada evento/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Estado de notificaciones" }).click();
  await expect(page.getByText(/permiso está bloqueado/i)).toBeVisible();
  await expect(
    page.getByText(/Puedes guardar eventos sin activar notificaciones/),
  ).toBeVisible();
  await page
    .getByRole("dialog", { name: "Notificaciones" })
    .getByRole("button", { name: "Cerrar" })
    .click();
  await page.getByRole("button", { name: "Nuevo evento" }).click();
  const title = `Sin permiso ${crypto.randomUUID()}`;
  await page.getByLabel("Título").fill(title);
  const date = new Date();
  const day = `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  await page.getByLabel("Inicio", { exact: true }).fill(`${day}T10:00`);
  await page.getByRole("button", { name: "1 hora", exact: true }).click();
  await page.getByRole("button", { name: "Guardar evento" }).click();
  await expect(page.getByRole("dialog", { name: "Nuevo evento" })).toHaveCount(
    0,
  );
  await expect(page.locator(".events-agenda").getByText(title)).toBeVisible();
});

test("explains when notifications are unavailable from the events view", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: undefined,
    });
  });
  await page.goto("/");
  await page.getByLabel("Correo electrónico").fill("partner-a@example.test");
  await page.getByLabel("Contraseña").fill("local-demo-password-a");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByRole("button", { name: "Eventos", exact: true }).click();
  await page.getByRole("button", { name: "Estado de notificaciones" }).click();
  await expect(page.getByText(/no admite notificaciones/i)).toBeVisible();
  await expect(page.getByText(/iPhone.*pantalla de inicio/i)).toBeVisible();
});
