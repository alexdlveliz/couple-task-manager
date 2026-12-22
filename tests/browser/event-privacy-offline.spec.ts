import { browserTestURL } from "./environment";
import { test, expect } from "./fixtures";

test.use({ serviceWorkers: "block" });

test("refresh removes an event made private while a partner was offline", async ({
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
  const title = `Visibilidad ${crypto.randomUUID()}`;
  const now = new Date();
  const date = `${String(now.getFullYear())}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  await a.getByRole("button", { name: "Nuevo evento" }).click();
  await a.getByLabel("Título").fill(title);
  await a.getByLabel("Inicio", { exact: true }).fill(`${date}T10:00`);
  await a.getByRole("button", { name: "1 hora", exact: true }).click();
  await a.getByRole("button", { name: "Guardar evento" }).click();
  await b.getByRole("button", { name: "Tablero", exact: true }).click();
  await b.getByRole("button", { name: "Eventos", exact: true }).click();
  await expect(b.locator(".events-agenda").getByText(title)).toBeVisible();
  await partnerB.setOffline(true);
  await expect(b.getByText(/Sin conexión/).first()).toBeVisible();
  await a
    .locator(".events-agenda")
    .getByRole("button", { name: new RegExp(title) })
    .click();
  await a.getByRole("button", { name: "Editar", exact: true }).click();
  await a.getByRole("button", { name: "Continuar" }).click();
  await a.getByLabel(/Privado/).check();
  await a.getByRole("button", { name: "Guardar evento" }).click();
  await expect(b.locator(".events-agenda").getByText(title)).toBeVisible();
  await partnerB.setOffline(false);
  await expect(b.locator(".events-agenda").getByText(title)).toHaveCount(0);
});
