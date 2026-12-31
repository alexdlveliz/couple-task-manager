import { execFileSync } from "node:child_process";
import { test as base, expect } from "./fixtures";
import { browserTestURL } from "./environment";
import type { BrowserContext, Page } from "@playwright/test";

async function cleanupDatabase(command: string[]) {
  for (let attempt = 0; ; attempt++) {
    try {
      execFileSync("pnpm", command, { stdio: "pipe" });
      return;
    } catch (error) {
      if (!String(error).includes("SQLITE_BUSY") || attempt === 5) throw error;
      await new Promise((resolve) =>
        setTimeout(resolve, 200 * (attempt + 1)),
      );
    }
  }
}

export async function deleteShoppingItem(page: Page, name: string) {
  if ((page.viewportSize()?.width ?? 0) < 760) {
    const card = page
      .getByRole("button", { name: `Editar ${name}` })
      .locator("../..");
    await card.evaluate((element) => {
      const fire = (type: string, x: number) => {
        const point = { clientX: x, clientY: 100 };
        const event = new Event(type, { bubbles: true });
        Object.defineProperties(event, {
          touches: { value: type === "touchend" ? [] : [point] },
          changedTouches: { value: [point] },
        });
        element.dispatchEvent(event);
      };
      fire("touchstart", 200);
      fire("touchmove", 80);
      fire("touchend", 80);
    });
  }
  await page.getByRole("button", { name: `Eliminar ${name}` }).click();
}

type ShoppingPages = {
  shoppingA: Page;
  shoppingB: Page;
  shoppingCleanup: undefined;
};
export const test = base.extend<ShoppingPages>({
  shoppingCleanup: [
    async ({ partnerA, partnerB }, use) => {
      const ids = new Set<string>();
      const streams = new Set<string>();
      const names = new Set<string>();
      const observe = (context: BrowserContext) => {
        context.on("request", (request) => {
          const url = new URL(request.url());
          if (
            request.method() === "POST" &&
            (url.pathname === "/api/shopping/lists" ||
              url.pathname === "/api/shopping/templates")
          ) {
            try {
              const data: unknown = request.postDataJSON();
              if (
                data &&
                typeof data === "object" &&
                "name" in data &&
                typeof data.name === "string" &&
                /[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(data.name)
              )
                names.add(data.name.trim());
            } catch {
              /* Invalid requests cannot create a named collection. */
            }
          }
          if (request.method() !== "PUT" || !url.pathname.endsWith("/checked"))
            return;
          try {
            const data: unknown = request.postDataJSON();
            if (
              data &&
              typeof data === "object" &&
              "streamId" in data &&
              typeof data.streamId === "string" &&
              /^[0-9a-f-]{36}$/i.test(data.streamId)
            )
              streams.add(data.streamId);
          } catch {
            /* An invalid request created no stream. */
          }
        });
        context.on("response", async (response) => {
          const path = new URL(response.url()).pathname;
          if (
            response.request().method() !== "POST" ||
            (path !== "/api/shopping/lists" &&
              path !== "/api/shopping/templates") ||
            response.status() !== 201
          )
            return;
          try {
            const body: unknown = await response.json();
            if (
              body &&
              typeof body === "object" &&
              "id" in body &&
              typeof body.id === "string" &&
              /^[0-9a-f-]{36}$/i.test(body.id)
            )
              ids.add(body.id);
          } catch {
            /* No identifiable list to remove. */
          }
        });
      };
      observe(partnerA);
      observe(partnerB);
      try {
        await use(undefined);
      } finally {
        if (ids.size || streams.size || names.size) {
          const persist = process.env.TEST_D1_PERSIST_PATH
            ? ["--persist-to", process.env.TEST_D1_PERSIST_PATH]
            : [];
          const quoted = [...ids].map((id) => `'${id}'`).join(",") || "NULL";
          const quotedStreams =
            [...streams].map((id) => `'${id}'`).join(",") || "NULL";
          const quotedNames =
            [...names]
              .map((name) => `'${name.replaceAll("'", "''")}'`)
              .join(",") || "NULL";
          const command = [
            "exec",
            "wrangler",
            "d1",
            "execute",
            "shared-task-board",
            "--local",
            "--env",
            "local",
            ...persist,
            "--command",
            `DELETE FROM shopping_collections WHERE id IN (${quoted}) OR name IN (${quotedNames}); DELETE FROM shopping_streams WHERE stream_id IN (${quotedStreams})`,
          ];
          await cleanupDatabase(command);
        }
      }
    },
    { auto: true },
  ],
  shoppingA: async ({ partnerA }, use) => {
    const page = await partnerA.newPage();
    await signIn(page, "a");
    await use(page);
  },
  shoppingB: async ({ partnerB }, use) => {
    const page = await partnerB.newPage();
    await signIn(page, "b");
    await use(page);
  },
});
async function signIn(page: Page, partner: "a" | "b") {
  await page.goto(browserTestURL);
  await page
    .getByLabel("Correo electrónico")
    .fill(`partner-${partner}@example.test`);
  await page.getByLabel("Contraseña").fill(`local-demo-password-${partner}`);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(
    page.getByRole("button", { name: "Cerrar sesión" }),
  ).toBeVisible();
}
export { expect };
