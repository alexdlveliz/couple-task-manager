import { env } from "cloudflare:workers";
import worker from "../../src/worker/local";

const encode = (data: unknown) =>
  btoa(JSON.stringify(data))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

export const shoppingEnv = {
  ...env,
  AUTH_MODE: "emulator" as const,
  ENVIRONMENT: "local",
  FIREBASE_PROJECT_ID: "demo-shared-task-board",
};

export function shoppingRequest(
  uid: string,
  path = "",
  init: RequestInit = {},
) {
  const now = Math.floor(Date.now() / 1000);
  const token = `${encode({ alg: "none" })}.${encode({ sub: uid, aud: "demo-shared-task-board", iss: "https://securetoken.google.com/demo-shared-task-board", iat: now, auth_time: now, exp: now + 3600 })}.`;
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body) headers.set("Content-Type", "application/json");
  return new Request(`https://example.test/api/shopping${path}`, {
    ...init,
    headers,
  });
}

export const shoppingFetch = (uid: string, path = "", init: RequestInit = {}) =>
  worker.fetch(shoppingRequest(uid, path, init), shoppingEnv);

export async function setupShoppingPartners() {
  await env.DB.prepare(
    "INSERT INTO partners (slot,uid,display_name,enabled) VALUES (1,'shopping-a','Ana',1),(2,'shopping-b','Bea',1)",
  ).run();
}

export async function cleanupShopping() {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM shopping_collections"),
    env.DB.prepare("DELETE FROM shopping_streams"),
    env.DB.prepare(
      "UPDATE shopping_revision SET revision = 0 WHERE singleton = 1",
    ),
    env.DB.prepare("DELETE FROM partners"),
  ]);
}
