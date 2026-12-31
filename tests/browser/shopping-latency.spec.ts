import { test, expect } from "./shopping-fixtures";

test.use({ serviceWorkers: "block" });
test.skip(
  process.env.SHOPPING_LATENCY !== "1",
  "Run explicitly for latency characterization",
);
test("measures 40 partner check updates", async ({
  shoppingA: a,
  shoppingB: b,
}) => {
  test.setTimeout(200_000);
  for (const page of [a, b])
    await page.getByRole("button", { name: "Compras", exact: true }).click();
  const name = `Latencia ${crypto.randomUUID()}`;
  await a.getByRole("button", { name: "Nueva lista" }).click();
  await a.getByLabel("Nombre").fill(name);
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByRole("button", { name: new RegExp(name) })).toBeVisible({
    timeout: 10000,
  });
  for (const page of [a, b])
    await page.getByRole("button", { name: new RegExp(name) }).click();
  await a.getByRole("button", { name: "Añadir producto" }).click();
  await a.getByLabel("Nombre").fill("Pan");
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByRole("checkbox", { name: "Comprado: Pan" })).toBeVisible({
    timeout: 10000,
  });
  const elapsed: number[] = [];
  const feedback: number[] = [];
  for (let i = 0; i < 40; i++) {
    const [sender, receiver] = i % 2 === 0 ? [a, b] : [b, a];
    const checked = i % 2 === 0;
    const box = sender.getByRole("checkbox", { name: "Comprado: Pan" });
    const target = receiver.getByRole("checkbox", { name: "Comprado: Pan" });
    const response = sender.waitForResponse(
      (r) =>
        r.request().method() === "PUT" &&
        r.url().endsWith("/checked") &&
        r.status() === 200,
    );
    const started = Date.now();
    await box.click();
    await expect(box).toHaveJSProperty("checked", checked);
    feedback.push(Date.now() - started);
    await response;
    const commitObserved = Date.now();
    await expect(target).toHaveJSProperty("checked", checked, {
      timeout: 10000,
    });
    elapsed.push(Date.now() - commitObserved);
  }
  console.log(
    JSON.stringify({
      changes: elapsed.length,
      within3s: elapsed.filter((n) => n <= 3000).length,
      maxPartnerMs: Math.max(...elapsed),
      partnerMs: elapsed,
      maxFeedbackMs: Math.max(...feedback),
      feedbackMs: feedback,
    }),
  );
  expect(elapsed.filter((n) => n <= 3000).length).toBeGreaterThanOrEqual(38);
});
