import { browserTestURL } from "./environment";
import { test, expect } from "./fixtures";

test("a delayed old event snapshot cannot replace a newer saved event", async ({
  browser,
}) => {
  const partnerA = await browser.newContext({ serviceWorkers: "block" });
  const page = await partnerA.newPage();
  await page.goto(browserTestURL);
  await page.getByLabel("Correo electrónico").fill("partner-a@example.test");
  await page.getByLabel("Contraseña").fill("local-demo-password-a");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByRole("button", { name: "Eventos", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Nuevo evento" }),
  ).toBeEnabled();
  let release!: () => void;
  let intercepted!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const started = new Promise<void>((resolve) => {
    intercepted = resolve;
  });
  let capture = true;
  await page.route("**/api/events", async (route) => {
    if (route.request().method() !== "GET" || !capture) return route.continue();
    capture = false;
    const response = await route.fetch({
      headers: { ...route.request().headers(), "if-none-match": "" },
    });
    intercepted();
    await held;
    await route.fulfill({ response });
  });
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
    window.dispatchEvent(new Event("focus"));
  });
  await started;
  const now = new Date();
  const date = `${String(now.getFullYear())}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const title = `Retraso ${crypto.randomUUID()}`;
  await page.getByRole("button", { name: "Nuevo evento" }).click();
  await page.getByLabel("Título").fill(title);
  await page.getByLabel("Inicio", { exact: true }).fill(`${date}T10:00`);
  await page.getByRole("button", { name: "1 hora", exact: true }).click();
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/events") &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Guardar evento" }).click();
  expect((await saved).status()).toBe(201);
  release();
  await expect(page.getByRole("dialog", { name: "Nuevo evento" })).toHaveCount(
    0,
  );
  await expect(page.locator(".events-agenda").getByText(title)).toBeVisible();
  await partnerA.close();
});
