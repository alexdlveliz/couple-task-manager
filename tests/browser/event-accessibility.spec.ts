import { browserTestURL } from "./environment";
import { test, expect } from "./fixtures";

test.use({ serviceWorkers: "block", reducedMotion: "reduce" });

test("opens and closes the event form by keyboard at enlarged text", async ({
  partnerA,
}) => {
  const page = await partnerA.newPage();
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(browserTestURL);
  await page.getByLabel("Correo electrónico").fill("partner-a@example.test");
  await page.getByLabel("Contraseña").fill("local-demo-password-a");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByRole("button", { name: "Eventos", exact: true }).click();
  await page.locator("html").evaluate((element) => {
    element.style.fontSize = "200%";
  });
  const create = page.getByRole("button", { name: "Nuevo evento" });
  await expect(create).toBeEnabled();
  await create.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Nuevo evento" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Título")).toBeFocused();
  await expect(dialog.getByLabel("Inicio", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(create).toBeFocused();
});
