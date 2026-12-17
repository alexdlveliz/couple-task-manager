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
  await page.getByLabel("Fin", { exact: true }).fill(`${date}T11:00`);
  await page.getByLabel("Repetir").selectOption("daily");
  await page.getByLabel("Finalizar").selectOption("count");
  await page.getByLabel("Número de ocurrencias").fill("2");
  await page.getByLabel("Si una hora futura no existe").selectOption("skip");
  await page.getByLabel("Si una hora futura se repite").selectOption("earlier");
  await page.getByRole("button", { name: "Guardar evento" }).click();
  const entry = page
    .locator(".events-agenda")
    .getByRole("button", { name: new RegExp(title) });
  await entry.click();
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  await page.getByLabel("Solo esta ocurrencia").check();
  await page.getByRole("button", { name: "Continuar" }).click();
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
    page.getByText(/se reemplazarán todos los cambios/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Volver" }).click();
  await page.getByRole("button", { name: "Eliminar", exact: true }).click();
  await page.getByLabel("Toda la serie").check();
  await expect(page.getByText(/Confirmas que quieres eliminar/)).toBeVisible();
  await page.getByRole("button", { name: "Confirmar eliminación" }).click();
  await expect(edited).toHaveCount(0);
  await expect(page.locator(".events-date[aria-pressed='true']")).toBeFocused();
});
