import { browserTestURL } from "./environment";
import { test, expect } from "./fixtures";

test("first offline visit to events stops loading when no snapshot exists", async ({
  partnerA,
}) => {
  const page = await partnerA.newPage();
  await page.goto(browserTestURL);
  await page.getByLabel("Correo electrónico").fill("partner-a@example.test");
  await page.getByLabel("Contraseña").fill("local-demo-password-a");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(
    page.getByRole("button", { name: "Eventos", exact: true }),
  ).toBeVisible();
  await partnerA.setOffline(true);
  await page.getByRole("button", { name: "Eventos", exact: true }).click();
  await expect(page.getByText("Cargando eventos…")).toHaveCount(0);
  await expect(
    page.getByText("No se pudieron cargar los eventos."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Nuevo evento" }),
  ).toBeDisabled();
});
