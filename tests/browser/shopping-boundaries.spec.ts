import { test, expect } from "./shopping-fixtures";
import type { Locator } from "@playwright/test";

test.use({ serviceWorkers: "allow" });

test("visiting shopping preserves the read-only task board offline", async ({
  shoppingA: page,
}) => {
  await expect(page.getByText("Actualizado", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Compras", exact: true }).click();
  const name = `Límite ${crypto.randomUUID()}`;
  await page.getByRole("button", { name: "Nueva lista" }).click();
  await page.getByLabel("Nombre").fill(name);
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    page.getByRole("button", { name: new RegExp(name) }),
  ).toBeVisible();
  await page.context().setOffline(true);
  try {
    await page.getByRole("button", { name: "Tablero", exact: true }).click();
    await expect(
      page.getByText("Sin conexión. Los datos pueden estar desactualizados."),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Nueva tarea" }),
    ).toBeDisabled();
  } finally {
    await page.context().setOffline(false);
  }
});

test("shopping core flow works with keyboard controls", async ({
  shoppingA: page,
}, testInfo) => {
  const tabKey = ["webkit", "mobile-safari"].includes(testInfo.project.name)
    ? "Alt+Tab"
    : "Tab";
  const focus = async (target: Locator) => {
    await expect(target).toBeVisible();
    for (let i = 0; i < 80; i++) {
      if (
        await target.evaluate((element) => element === document.activeElement)
      )
        return;
      await page.keyboard.press(tabKey);
    }
    throw new Error("Keyboard focus did not reach the control");
  };
  const focusButton = (name: string | RegExp) =>
    focus(page.getByRole("button", { name, exact: typeof name === "string" }));
  await focusButton("Compras");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Compras", level: 2 }),
  ).toBeVisible();
  await focusButton("Nueva lista");
  await page.keyboard.press("Enter");
  const name = `Teclado ${crypto.randomUUID()}`;
  await focus(page.getByLabel("Nombre"));
  await page.keyboard.type(name);
  await focusButton("Guardar");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: new RegExp(name) }),
  ).toBeVisible();
  await focusButton(new RegExp(name));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name, level: 3 })).toBeVisible();
  await focusButton("Añadir producto");
  await page.keyboard.press("Enter");
  await focus(page.getByLabel("Nombre"));
  await page.keyboard.type("Pan");
  await focusButton("Guardar");
  await page.keyboard.press("Enter");
  const checkbox = page.getByRole("checkbox", { name: "Comprado: Pan" });
  await expect(checkbox).toBeVisible();
  for (
    let i = 0;
    i < 80 &&
    !(await checkbox.evaluate((element) => element === document.activeElement));
    i++
  )
    await page.keyboard.press(tabKey);
  await expect(checkbox).toBeFocused();
  await page.keyboard.press("Space");
  await expect(checkbox).toBeChecked();
  await expect(
    page.getByRole("heading", { name: "Comprados", level: 4 }),
  ).toBeVisible();
});
