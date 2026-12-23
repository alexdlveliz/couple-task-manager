import { browserTestURL } from "./environment";
import { test, expect } from "./fixtures";
import type { BrowserContext } from "@playwright/test";

test("tapping a task title edits and regroups it", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "Touch interaction requires a mobile project.");
  await page.goto("/");
  await page.getByLabel("Correo electrónico").fill("partner-a@example.test");
  await page.getByLabel("Contraseña").fill("local-demo-password-a");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByRole("button", { name: "Nueva tarea" }).click();
  const title = `Edición táctil ${String(Date.now())}`;
  await page.getByLabel("Título", { exact: true }).fill(title);
  await page
    .getByLabel("Responsable", { exact: true })
    .selectOption({ label: "Persona A" });
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  const button = page.getByRole("button", { name: `Editar tarea: ${title}` });
  await expect(button).toBeVisible();
  const activeHeading = page.locator("#active-tasks");
  const activeBefore = Number((await activeHeading.innerText()).split(" ")[0]);
  await button.tap();
  await expect(page.getByLabel("Título", { exact: true })).toHaveValue(title);
  await page.getByLabel("Estado", { exact: true }).selectOption("completed");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    page
      .getByRole("region", { name: /Hechas/ })
      .getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
  await expect(button).toBeFocused();
  await expect(activeHeading).toHaveText(
    new RegExp(`^${String(activeBefore - 1)} tareas? activas?$`),
  );
});

async function login(context: BrowserContext, email: string, password: string) {
  const page = await context.newPage();
  await page.goto(browserTestURL);
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("button", { name: "Nueva tarea" })).toBeVisible();
  return page;
}

test("displays and refreshes a board served with weak ETags", async ({
  browser,
  browserName,
}) => {
  const context = await browser.newContext({ serviceWorkers: "block" });
  const page = await context.newPage();
  await page.route("**/api/tasks", async (route) => {
    // WebKit cannot fulfill a 304 through Playwright routing.
    if (
      browserName !== "webkit" &&
      route.request().headers()["if-none-match"] === '"board-r2"'
    ) {
      await route.fulfill({ status: 304, headers: { ETag: 'W/"board-r2"' } });
      return;
    }
    await route.fulfill({
      json: {
        revision: 2,
        tasks: [
          {
            visibility: "shared",
            id: "weak-etag-task",
            title: "Tarea con ETag débil",
            assigneeUid: "fixture",
            status: "todo",
            deadline: null,
            createdAt: "2026-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
          },
        ],
      },
      headers: { ETag: 'W/"board-r2"' },
    });
  });
  await page.goto(browserTestURL);
  await page.getByLabel("Correo electrónico").fill("partner-a@example.test");
  await page.getByLabel("Contraseña").fill("local-demo-password-a");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText("Tarea con ETag débil")).toBeVisible();
  await page.getByRole("button", { name: "Actualizar" }).click();
  await expect(page.getByText("Actualizado", { exact: true })).toBeVisible();
  await expect(page.getByText("Tarea con ETag débil")).toBeVisible();
});

test("both partners can create, reassign and complete the same task", async ({
  partnerA,
  partnerB,
}) => {
  const a = await login(
    partnerA,
    "partner-a@example.test",
    "local-demo-password-a",
  );
  const b = await login(
    partnerB,
    "partner-b@example.test",
    "local-demo-password-b",
  );
  const title = `Compra ${String(Date.now())} ${Math.random().toString(36).slice(2)}`;
  await a.getByRole("button", { name: "Nueva tarea" }).click();
  await a.getByLabel("Título").fill(title);
  await a
    .getByLabel("Responsable", { exact: true })
    .selectOption({ label: "Persona B" });
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(a.getByText("Cambios guardados.")).toBeVisible();
  await b.getByRole("button", { name: "Actualizar" }).click();
  await expect(b.getByText(title)).toBeVisible();
  await b.getByRole("button", { name: `Editar tarea: ${title}` }).click();
  await b
    .getByLabel("Responsable", { exact: true })
    .selectOption({ label: "Persona A" });
  await b.getByRole("button", { name: "Guardar", exact: true }).click();
  await a.bringToFront();
  await a.getByRole("button", { name: "Actualizar" }).click();
  const completeTask = a.getByRole("button", {
    name: `Completar tarea: ${title}`,
  });
  await expect(completeTask).toBeEnabled();
  await completeTask.focus();
  await expect(completeTask).toBeFocused();
  await completeTask.evaluate((button) => {
    document.addEventListener(
      "click",
      () => {
        // Model the browser reporting focus on the initiating control again.
        queueMicrotask(() =>
          button.dispatchEvent(new FocusEvent("focusin", { bubbles: true })),
        );
      },
      { once: true },
    );
  });
  await a.keyboard.press("Enter");
  await expect(
    a
      .getByRole("article")
      .filter({ hasText: title })
      .getByText("Completada", { exact: true }),
  ).toBeVisible();
  await expect(
    a.getByRole("button", { name: `Editar tarea: ${title}` }),
  ).toBeFocused();
  await expect(a.getByText(`Tarea ${title} movida a Hechas.`)).toBeAttached();
  await a.reload();
  await expect(
    a
      .getByRole("article")
      .filter({ hasText: title })
      .getByText("Completada", { exact: true }),
  ).toBeVisible();
  await b.getByRole("button", { name: "Actualizar" }).click();
  await expect(
    b
      .getByRole("article")
      .filter({ hasText: title })
      .getByText("Completada", { exact: true }),
  ).toBeVisible();
  await b.getByRole("button", { name: `Editar tarea: ${title}` }).click();
  await b.getByLabel("Estado", { exact: true }).selectOption("todo");
  await b.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    b.getByRole("button", { name: `Completar tarea: ${title}` }),
  ).toBeVisible();
});

test("preserves the draft and does not retry an uncertain save", async ({
  browser,
}, testInfo) => {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } =
    testInfo.project.use;
  const partnerA = await browser.newContext({
    serviceWorkers: "block",
    viewport,
    userAgent,
    deviceScaleFactor,
    isMobile,
    hasTouch,
  });
  const page = await login(
    partnerA,
    "partner-a@example.test",
    "local-demo-password-a",
  );
  await page.getByRole("button", { name: "Nueva tarea" }).click();
  await page.getByLabel("Título").fill("Borrador conservado");
  await page
    .getByLabel("Responsable", { exact: true })
    .selectOption({ label: "Persona B" });
  let posts = 0;
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() === "POST") {
      posts++;
      await route.fulfill({
        status: 503,
        contentType: "text/html",
        body: "Unavailable",
      });
    } else await route.continue();
  });
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    page
      .getByRole("dialog")
      .getByText(
        "No se pudo confirmar el guardado. Actualiza el tablero antes de intentarlo de nuevo.",
      ),
  ).toBeVisible();
  await expect(page.getByLabel("Título")).toHaveValue("Borrador conservado");
  expect(posts).toBe(1);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Actualizar" })
    .click();
  await expect(page.getByLabel("Título")).toHaveValue("Borrador conservado");
  expect(posts).toBe(1);
  await partnerA.close();
});

test("either partner can reassign and move a task through every state", async ({
  partnerA,
  partnerB,
}) => {
  const a = await login(
    partnerA,
    "partner-a@example.test",
    "local-demo-password-a",
  );
  const b = await login(
    partnerB,
    "partner-b@example.test",
    "local-demo-password-b",
  );
  const title = `Estados ${String(Date.now())} ${Math.random().toString(36).slice(2)}`;
  await b.getByRole("button", { name: "Nueva tarea" }).click();
  await b.getByLabel("Título").fill(title);
  await b
    .getByLabel("Responsable", { exact: true })
    .selectOption({ label: "Persona A" });
  await b.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(b.getByText("Cambios guardados.")).toBeVisible();
  await a.getByRole("button", { name: "Actualizar" }).click();
  await expect(a.getByText(title)).toBeVisible();
  for (const status of ["completed", "todo"] as const) {
    await a.getByRole("button", { name: `Editar tarea: ${title}` }).click();
    await a.getByLabel("Estado", { exact: true }).selectOption(status);
    await a
      .getByLabel("Responsable", { exact: true })
      .selectOption({ label: "Persona B" });
    await a.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(
      a
        .getByRole("article")
        .filter({ hasText: title })
        .getByText("Completada", { exact: true }),
    ).toHaveCount(status === "completed" ? 1 : 0);
  }
  await b.getByRole("button", { name: "Actualizar" }).click();
  await expect(
    b.getByRole("button", { name: `Completar tarea: ${title}` }),
  ).toBeVisible();
});

test("an uncertain direct status save keeps the authoritative value and requires refresh", async ({
  browser,
}) => {
  const context = await browser.newContext({ serviceWorkers: "block" });
  const page = await login(
    context,
    "partner-a@example.test",
    "local-demo-password-a",
  );
  const title = `Cambio incierto ${String(Date.now())}`;
  await page.getByRole("button", { name: "Nueva tarea" }).click();
  await page.getByLabel("Título").fill(title);
  await page
    .getByLabel("Responsable", { exact: true })
    .selectOption({ label: "Persona A" });
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  const control = page.getByRole("button", {
    name: `Completar tarea: ${title}`,
  });
  await expect(control).toBeEnabled();
  await page.route("**/api/tasks/**", async (route) => {
    if (route.request().method() === "PATCH")
      await route.fulfill({
        status: 500,
        json: { error: { message: "Error" } },
      });
    else await route.continue();
  });
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() === "GET")
      await route.fulfill({
        status: 503,
        json: { error: { message: "Error" } },
      });
    else await route.continue();
  });
  await control.click();
  await expect(
    page.getByText(
      "No se pudo confirmar el guardado. Actualiza el tablero antes de intentarlo de nuevo.",
    ),
  ).toBeVisible();
  await expect(control).toBeVisible();
  await expect(control).toBeDisabled();
});

test("shows the midweek summary and stacked groups at narrow and wide widths", async ({
  browser,
}) => {
  const context = await browser.newContext({
    serviceWorkers: "block",
    timezoneId: "America/Guatemala",
    viewport: { width: 390, height: 844 },
  });
  try {
    const page = await context.newPage();
    const date = "2026-12-09T15:00:00Z";
    await page.clock.setFixedTime(new Date(date));
    const makeTask = (
      title: string,
      deadline: string | null,
      status = "todo",
      visibility = "shared",
    ) => ({
      visibility,
      id: title,
      title,
      deadline,
      status,
      assigneeUid: "a",
      createdAt: date,
      updatedAt: date,
    });
    const tasks = [
      makeTask("Vencida anterior", "2026-12-07T05:59:00Z"),
      makeTask("Vencida de ayer", "2026-12-08T16:00:00Z"),
      makeTask("Hoy temprano", "2026-12-09T14:00:00Z"),
      makeTask("Hoy tarde", "2026-12-09T19:00:00Z"),
      makeTask("Domingo", "2026-12-14T05:59:00Z"),
      makeTask("Lunes siguiente", "2026-12-14T06:00:00Z"),
      makeTask("Sin fecha ejemplo", null),
      makeTask("Completada ejemplo", "2026-12-09T14:00:00Z", "completed"),
    ];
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
    await page.route("**/api/tasks", (route) =>
      route.fulfill({
        json: { revision: 1, tasks },
        headers: { ETag: '"board-r1"' },
      }),
    );
    await page.goto("/");
    await page.getByLabel("Correo electrónico").fill("partner-a@example.test");
    await page.getByLabel("Contraseña").fill("local-demo-password-a");
    await page.getByRole("button", { name: "Entrar" }).click();

    const filter = page.getByLabel("Visibilidad de tareas");
    const summary = page.getByRole("region", { name: "7 tareas activas" });
    const firstRow = page
      .getByRole("article")
      .filter({ hasText: "Vencida anterior" });
    const nav = page.getByRole("navigation", { name: "Secciones" });
    const create = page.getByRole("button", { name: "Nueva tarea" });
    const assertBoard = async (columns: number) => {
      await expect(summary.locator("dd")).toHaveText(["2", "4", "1", "3"]);
      await expect(page.locator(".task-group h3")).toHaveText([
        "Vencidas 1 tarea",
        "Esta semana 4 tareas",
        "Más adelante 2 tareas",
        "Hechas 1 tarea",
      ]);
      await expect(
        firstRow.getByText("Vencida", { exact: true }),
      ).toBeVisible();
      await expect(firstRow).toContainText("Persona A");
      const [filterBox, summaryBox, rowBox] = await Promise.all([
        filter.boundingBox(),
        summary.boundingBox(),
        firstRow.boundingBox(),
      ]);
      if (!filterBox || !summaryBox || !rowBox)
        throw new Error("Falta el tablero");
      expect(filterBox.y).toBeLessThan(summaryBox.y);
      expect(summaryBox.y + summaryBox.height).toBeLessThan(rowBox.y);
      expect(
        await summary
          .locator("dl")
          .evaluate(
            (grid) =>
              getComputedStyle(grid).gridTemplateColumns.split(" ").length,
          ),
      ).toBe(columns);
    };
    await expect(filter).toHaveValue("all");
    await assertBoard(2);
    const [navBox, createBox] = await Promise.all([
      nav.boundingBox(),
      create.boundingBox(),
    ]);
    if (!navBox || !createBox)
      throw new Error("Faltan los controles del tablero");
    expect(createBox.y + createBox.height).toBeLessThan(navBox.y);
    await page.evaluate(() => {
      window.scrollTo(0, document.body.scrollHeight);
    });
    const done = page
      .getByRole("article")
      .filter({ hasText: "Completada ejemplo" });
    const doneBox = await done.boundingBox();
    if (!doneBox) throw new Error("Falta la tarea completada");
    const bottomNavBox = await nav.boundingBox();
    if (!bottomNavBox) throw new Error("Falta la navegación");
    expect(doneBox.y + doneBox.height).toBeLessThan(bottomNavBox.y);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    await assertBoard(4);
    await filter.selectOption("private");
    await expect(
      page.getByRole("region", { name: "0 tareas activas" }).locator("dd"),
    ).toHaveText(["0", "0", "0", "0"]);
    await expect(page.locator(".task-group h3")).toHaveText([
      "Vencidas 0 tareas",
      "Esta semana 0 tareas",
      "Más adelante 0 tareas",
      "Hechas 0 tareas",
    ]);
    await expect(page.locator(".task-group .empty-state")).toHaveCount(4);
    await filter.selectOption("shared");
    await expect(summary).toBeVisible();
    await page.reload();
    await expect(filter).toHaveValue("all");
  } finally {
    await context.close();
  }
});

test("filters shared and private tasks from both authorized accounts", async ({
  partnerA,
  partnerB,
}) => {
  test.setTimeout(60_000);
  const a = await login(
    partnerA,
    "partner-a@example.test",
    "local-demo-password-a",
  );
  const suffix = `${String(Date.now())} ${Math.random().toString(36).slice(2)}`;
  const ownA = `Privada A ${suffix}`;
  const ownB = `Privada B ${suffix}`;
  const shared = `Compartida ${suffix}`;
  async function createTask(
    page: typeof a,
    title: string,
    privateTask: boolean,
  ) {
    await page.getByRole("button", { name: "Nueva tarea" }).click();
    await page.getByLabel("Título").fill(title);
    if (privateTask) {
      await page.getByRole("radio", { name: "Privada" }).check();
    } else {
      await page
        .getByLabel("Responsable", { exact: true })
        .selectOption({ label: "Persona A" });
    }
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
  }
  await createTask(a, ownA, true);
  await createTask(a, shared, false);
  const b = await login(
    partnerB,
    "partner-b@example.test",
    "local-demo-password-b",
  );
  await createTask(b, ownB, true);

  for (const [page, own, other] of [
    [a, ownA, ownB],
    [b, ownB, ownA],
  ] as const) {
    const filter = page.getByLabel("Visibilidad de tareas");
    const heading = (name: string) =>
      page.getByRole("heading", { name, exact: true });
    await expect(filter).toHaveValue("all");
    await expect(heading(shared)).toBeVisible();
    await expect(heading(own)).toBeVisible();
    await expect(heading(other)).toHaveCount(0);
    await filter.selectOption("private");
    await expect(heading(own)).toBeVisible();
    await expect(heading(shared)).toHaveCount(0);
    await expect(heading(other)).toHaveCount(0);
    await filter.selectOption("shared");
    await expect(heading(shared)).toBeVisible();
    await expect(heading(own)).toHaveCount(0);
    await expect(heading(other)).toHaveCount(0);
  }
});

test("does not steal focus after a delayed status save", async ({
  partnerA,
}) => {
  const page = await login(
    partnerA,
    "partner-a@example.test",
    "local-demo-password-a",
  );
  const title = `Foco ${String(Date.now())}`;
  await page.getByRole("button", { name: "Nueva tarea" }).click();
  await page.getByLabel("Título").fill(title);
  await page
    .getByLabel("Responsable", { exact: true })
    .selectOption({ label: "Persona A" });
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  const status = page.getByRole("button", {
    name: `Completar tarea: ${title}`,
  });
  await expect(status).toBeEnabled();
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/tasks/**", async (route) => {
    if (route.request().method() === "PATCH") await hold;
    await route.continue();
  });
  await status.click();
  await expect(
    page.getByText(`Tarea ${title} marcada como pendiente.`),
  ).toHaveCount(0);
  const filter = page.getByLabel("Visibilidad de tareas");
  await filter.focus();
  release();
  await expect(page.getByText("Cambios guardados.")).toBeVisible();
  await expect(filter).toBeFocused();
});

test("confirms permanent deletion and synchronizes it to the other partner", async ({
  partnerA,
  partnerB,
  isMobile,
}) => {
  test.setTimeout(60_000);
  const a = await login(
    partnerA,
    "partner-a@example.test",
    "local-demo-password-a",
  );
  const b = await login(
    partnerB,
    "partner-b@example.test",
    "local-demo-password-b",
  );
  const title = `Eliminar ${String(Date.now())} ${Math.random().toString(36).slice(2)}`;
  await a.getByRole("button", { name: "Nueva tarea" }).click();
  await a.getByLabel("Título").fill(title);
  await a
    .getByLabel("Responsable", { exact: true })
    .selectOption({ label: "Persona A" });
  await a.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    a.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
  await b.getByRole("button", { name: "Actualizar" }).click();
  await expect(b.getByText(title)).toBeVisible();
  await a.getByRole("button", { name: `Completar tarea: ${title}` }).click();
  await expect(
    a.getByRole("button", { name: `Marcar como pendiente: ${title}` }),
  ).toBeVisible();
  const actions = a.getByRole("button", {
    name: `Acciones de tarea: ${title}`,
  });
  if (isMobile) {
    await actions.press("Enter");
  } else {
    await actions.click();
  }
  await a.getByRole("button", { name: `Eliminar tarea: ${title}` }).click();
  const dialog = a.getByRole("alertdialog", { name: "Eliminar tarea" });
  await expect(dialog.getByText(title, { exact: false })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Cancelar" })).toBeFocused();
  await a.keyboard.press("Tab");
  await expect(
    dialog.getByRole("button", { name: "Eliminar", exact: true }),
  ).toBeFocused();
  await a.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "Cancelar" })).toBeFocused();
  await a.keyboard.press("Escape");
  await expect(actions).toBeFocused();
  await expect(
    a.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
  await a.getByRole("button", { name: `Eliminar tarea: ${title}` }).click();
  await dialog.getByRole("button", { name: "Eliminar", exact: true }).click();
  await expect(a.getByText("Tarea eliminada.")).toBeVisible();
  await expect
    .poll(() =>
      a.evaluate(() => {
        const active = document.activeElement;
        return Boolean(
          active?.id.startsWith("task-actions-") ||
          active?.id.startsWith("group-"),
        );
      }),
    )
    .toBe(true);
  await expect(
    a.getByRole("heading", { name: title, exact: true }),
  ).toHaveCount(0);
  await a.reload();
  await expect(
    a.getByRole("heading", { name: title, exact: true }),
  ).toHaveCount(0);
  await b.getByRole("button", { name: "Actualizar" }).click();
  await expect(b.getByText(title)).toHaveCount(0);
});

test("reveals deletion by touch and recovers focus after a failed request", async ({
  browser,
  browserName,
}) => {
  if (browserName === "webkit") test.setTimeout(60_000);
  const context = await browser.newContext({ serviceWorkers: "block" });
  const page = await login(
    context,
    "partner-a@example.test",
    "local-demo-password-a",
  );
  const title = `Gesto ${String(Date.now())}`;
  await page.getByRole("button", { name: "Nueva tarea" }).click();
  await page.getByLabel("Título").fill(title);
  await page
    .getByLabel("Responsable", { exact: true })
    .selectOption({ label: "Persona A" });
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  const row = page.getByRole("article").filter({ hasText: title });
  await row.scrollIntoViewIfNeeded();
  const swipe = async (endX: number, endY: number) => {
    await row.evaluate(
      (element, end) => {
        const fire = (type: string, x: number, y: number) => {
          const point = { clientX: x, clientY: y };
          const event = new Event(type, { bubbles: true });
          Object.defineProperties(event, {
            touches: { value: type === "touchend" ? [] : [point] },
            changedTouches: { value: [point] },
          });
          element.dispatchEvent(event);
        };
        fire("touchstart", 200, 100);
        fire("touchend", end.x, end.y);
      },
      { x: endX, y: endY },
    );
  };
  await row.evaluate((element) => {
    const fire = (type: string, x: number) => {
      const point = { clientX: x, clientY: 100 };
      const event = new Event(type, { bubbles: true });
      Object.defineProperties(event, {
        touches: { value: [point] },
        changedTouches: { value: [point] },
      });
      element.dispatchEvent(event);
    };
    fire("touchstart", 200);
    fire("touchmove", 150);
  });
  await expect
    .poll(() => row.evaluate((element) => getComputedStyle(element).transform))
    .not.toBe("none");
  await row.evaluate((element) => {
    element.dispatchEvent(new Event("touchcancel", { bubbles: true }));
  });
  await swipe(190, 180);
  await expect(
    page.getByRole("button", { name: `Eliminar tarea: ${title}` }),
  ).toHaveCount(0);
  await swipe(100, 100);
  await expect(row).toHaveAttribute("data-revealed", "true");
  await expect
    .poll(() => row.evaluate((element) => getComputedStyle(element).transform))
    .not.toBe("none");
  await page.getByRole("button", { name: `Eliminar tarea: ${title}` }).click();
  const dialog = page.getByRole("alertdialog", { name: "Eliminar tarea" });
  await page.route("**/api/tasks/*", async (route) => {
    if (route.request().method() === "DELETE")
      await route.fulfill({ status: 500, body: "error" });
    else await route.continue();
  });
  await dialog.getByRole("button", { name: "Eliminar", exact: true }).click();
  await expect(
    page.getByText(/No se pudo confirmar la eliminación/),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: `Acciones de tarea: ${title}` }),
  ).toBeFocused();
  await expect(
    page.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
});
