import { browserTestURL } from "./environment";
import { test, expect } from "./fixtures";
import type { Browser, Page } from "@playwright/test";

interface MockTask {
  visibility: "shared" | "private";
  id: string;
  title: string;
  assigneeUid: string;
  status: "todo" | "completed";
  deadline: string | null;
  createdAt: string;
  updatedAt: string;
}

function dateKey(day: number, offsetMonths = 0): string {
  const now = new Date();
  const date = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offsetMonths, day, 12),
  );
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

function expectedMonthLabel(key: string): string {
  const [year, month] = key.split("-").map(Number);
  const label = new Intl.DateTimeFormat("es", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
  return label.charAt(0).toLocaleUpperCase("es") + label.slice(1);
}

function mockTask(id: string, title: string, deadline: string): MockTask {
  return {
    visibility: "shared",
    id,
    title,
    assigneeUid: "a",
    status: "todo",
    deadline,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  };
}

async function login(page: Page) {
  await page.goto(browserTestURL);
  await page.getByLabel("Correo electrónico").fill("partner-a@example.test");
  await page.getByLabel("Contraseña").fill("local-demo-password-a");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("button", { name: "Nueva tarea" })).toBeVisible();
}

async function mockBoard(page: Page, initialTasks: MockTask[]) {
  let tasks = initialTasks;
  let revision = 1;
  await page.route("**/api/partners", (route) =>
    route.fulfill({
      json: {
        partners: [
          { uid: "a", displayName: "Persona A" },
          { uid: "b", displayName: "Persona B" },
        ],
      },
    }),
  );
  await page.route("**/api/tasks**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const tag = `"board-r${String(revision)}"`;
    if (url.pathname === "/api/tasks" && request.method() === "GET") {
      if (request.headers()["if-none-match"] === tag)
        return route.fulfill({ status: 304, headers: { ETag: tag } });
      return route.fulfill({
        json: { revision, tasks },
        headers: { ETag: tag },
      });
    }
    const id = decodeURIComponent(url.pathname.split("/").pop() ?? "");
    const index = tasks.findIndex((task) => task.id === id);
    if (index === -1)
      return route.fulfill({
        status: 404,
        json: { error: { message: "No encontrada" } },
      });
    const body = request.postDataJSON() as Partial<MockTask>;
    const updated = {
      ...tasks[index],
      ...body,
      updatedAt: new Date().toISOString(),
    };
    tasks = tasks.map((task, position) =>
      position === index ? updated : task,
    );
    revision += 1;
    return route.fulfill({ json: { revision, task: updated } });
  });
}

async function calendarContext(browser: Browser) {
  return browser.newContext({
    serviceWorkers: "block",
    timezoneId: "UTC",
    viewport: { width: 1280, height: 900 },
  });
}

test("cancels back to the exact inline entry and reveals crowded dates with focus", async ({
  browser,
}) => {
  const key = dateKey(12);
  const suffix = `${String(Date.now())} ${Math.random().toString(36).slice(2)}`;
  const first = mockTask(
    "calendar-focus-a",
    `Foco A ${suffix}`,
    `${key}T09:00:00Z`,
  );
  const second = mockTask(
    "calendar-focus-b",
    `Foco B ${suffix}`,
    `${key}T10:00:00Z`,
  );
  const third = mockTask(
    "calendar-focus-c",
    `Foco C ${suffix}`,
    `${key}T11:00:00Z`,
  );
  const context = await calendarContext(browser);
  try {
    const page = await context.newPage();
    await mockBoard(page, [first, second, third]);
    await login(page);
    await page.getByRole("button", { name: "Calendario", exact: true }).click();
    const heading = page.locator("#calendar-heading");
    await expect(heading).toHaveText(expectedMonthLabel(key));
    await expect(heading).toHaveCSS("text-transform", "none");

    const inlineEntries = page.locator(
      `#calendar-entries-${key} .calendar-entry`,
    );
    await expect(inlineEntries).toHaveCount(2);

    const inlineFirst = page.locator(
      `#calendar-entry-inline-${key}-${first.id}`,
    );
    await inlineFirst.click();
    await expect(page.getByLabel("Título", { exact: true })).toHaveValue(
      first.title,
    );
    await page.getByRole("button", { name: "Cancelar" }).click();
    await expect(inlineFirst).toBeFocused();

    await page.locator(`#calendar-more-${key}`).click();
    const dayHeading = page.locator(`#calendar-day-heading-${key}`);
    await expect(dayHeading).toBeFocused();
    await expect(inlineEntries).toHaveCount(2);
    await expect(
      page.locator(`#calendar-day-list-${key} .calendar-entry`),
    ).toHaveCount(3);

    const selectedThird = page.locator(
      `#calendar-entry-selected-${key}-${third.id}`,
    );
    await selectedThird.click();
    await expect(page.getByLabel("Título", { exact: true })).toHaveValue(
      third.title,
    );
    await page.getByRole("button", { name: "Cancelar" }).click();
    await expect(selectedThird).toBeFocused();
  } finally {
    await context.close();
  }
});

test("keeps the month and restores logical focus after moving and clearing a deadline", async ({
  browser,
}) => {
  const firstKey = dateKey(12);
  const nextKey = dateKey(18);
  const suffix = `${String(Date.now())} ${Math.random().toString(36).slice(2)}`;
  const task = mockTask(
    "calendar-move",
    `Mover fecha ${suffix}`,
    `${firstKey}T09:00:00Z`,
  );
  const context = await calendarContext(browser);
  try {
    const page = await context.newPage();
    await mockBoard(page, [task]);
    await login(page);
    await page.getByRole("button", { name: "Calendario", exact: true }).click();
    const heading = page.locator("#calendar-heading");
    const month = await heading.textContent();
    expect(month).toBe(expectedMonthLabel(firstKey));

    const firstInline = page.locator(
      `#calendar-entry-inline-${firstKey}-${task.id}`,
    );
    await firstInline.click();
    await page.getByLabel("Fecha límite").fill(nextKey);
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(heading).toBeFocused();
    await expect(heading).toHaveText(month ?? "");
    await expect(firstInline).toHaveCount(0);

    const movedInline = page.locator(
      `#calendar-entry-inline-${nextKey}-${task.id}`,
    );
    await expect(movedInline).toBeVisible();
    await page.locator(`#calendar-day-${nextKey}`).click();
    const selected = page.locator(
      `#calendar-entry-selected-${nextKey}-${task.id}`,
    );
    await selected.click();
    await page.getByRole("button", { name: "Quitar fecha límite" }).click();
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page.locator(`#calendar-day-heading-${nextKey}`),
    ).toBeFocused();
    await expect(heading).toHaveText(month ?? "");
    await expect(movedInline).toHaveCount(0);
    await expect(page.getByText(task.title)).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("browses cached calendar months and days offline without editing", async ({
  partnerA,
}) => {
  test.setTimeout(60_000);
  const title = `Calendario sin conexión ${String(Date.now())} ${Math.random().toString(36).slice(2)}`;
  const page = await partnerA.newPage();
  await login(page);
  const key = await page.evaluate(() => {
    const now = new Date();
    const date = new Date(now.getFullYear(), now.getMonth(), 15, 12);
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");
  });
  await page.getByRole("button", { name: "Nueva tarea" }).click();
  await page.getByLabel("Título").fill(title);
  await page
    .getByLabel("Responsable", { exact: true })
    .selectOption({ label: "Persona A" });
  await page.getByLabel("Fecha límite").fill(key);
  await page.getByLabel("Hora límite").fill("09:00");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByText(title)).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect
    .poll(() =>
      page.evaluate(
        (expectedTitle) =>
          new Promise<boolean>((resolve) => {
            const open = indexedDB.open("shared-task-board");
            open.onsuccess = () => {
              const request = open.result
                .transaction("snapshots")
                .objectStore("snapshots")
                .getAll();
              request.onsuccess = () => {
                resolve(
                  request.result.some(
                    (record: {
                      snapshot?: { tasks: Array<{ title: string }> };
                    }) =>
                      record.snapshot?.tasks.some(
                        (task) => task.title === expectedTitle,
                      ) ?? false,
                  ),
                );
              };
              request.onerror = () => {
                resolve(false);
              };
            };
            open.onerror = () => {
              resolve(false);
            };
          }),
        title,
      ),
    )
    .toBe(true);

  await partnerA.setOffline(true);
  await page.reload();
  await expect(
    page.getByText("Sin conexión. Los datos pueden estar desactualizados."),
  ).toBeVisible({ timeout: 20_000 });
  await expect(
    page.getByText("Necesitas conexión para guardar cambios."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Calendario", exact: true }).click();
  const heading = page.locator("#calendar-heading");
  const month = await heading.textContent();
  await page.locator(`#calendar-day-${key}`).click();
  const cachedEntry = page
    .locator(`#calendar-day-list-${key}`)
    .getByRole("button", { name: `Editar tarea: ${title}` });
  await expect(cachedEntry).toBeVisible();
  await expect(cachedEntry).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Nueva tarea" }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Mes anterior" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Mes anterior" }).click();
  await expect(heading).not.toHaveText(month ?? "");
  await page.getByRole("button", { name: "Mes siguiente" }).click();
  await expect(heading).toHaveText(month ?? "");
  await page.getByRole("button", { name: "Hoy", exact: true }).click();
  await expect(heading).toHaveText(month ?? "");
});
