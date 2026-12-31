import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const values = new Map<string, string>();
const localStorageMock = {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => {
    values.set(key, value);
  },
  removeItem: (key: string) => {
    values.delete(key);
  },
  clear: () => {
    values.clear();
  },
};

beforeEach(async () => {
  values.clear();
  vi.stubGlobal("localStorage", localStorageMock);
  vi.stubGlobal("BroadcastChannel", undefined);
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase("shared-task-board");
    req.onsuccess = () => {
      resolve();
    };
    req.onerror = () => {
      reject(req.error ?? new Error("delete failed"));
    };
    req.onblocked = () => {
      resolve();
    };
  });
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sign-out guard with pending shopping checks", () => {
  it("inspects persisted queue outside Compras, allows cancellation and keeps queued work", async () => {
    const store = await import("../../src/client/snapshot-store");
    const session = await import("../../src/client/session-invalidation");
    const generation = await store.currentGeneration(
      "demo-shared-task-board",
      "shopper",
    );
    await store.enqueueShoppingCheck(
      "demo-shared-task-board",
      "shopper",
      generation,
      {
        listId: "list-1",
        itemId: "item-1",
        checked: true,
      },
    );

    const prompts: string[] = [];
    const proceed = await session.guardSignOutForPendingShopping(
      "shopper",
      (message) => {
        prompts.push(message);
        return false;
      },
    );
    expect(proceed).toBe(false);
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain("pendientes de sincronización");
    expect(
      await store.hasPendingShoppingChecks("demo-shared-task-board", "shopper"),
    ).toBe(true);
    const q = await store.readShoppingQueueState(
      "demo-shared-task-board",
      "shopper",
    );
    expect(q.queue).toHaveLength(1);
    expect(q.queue[0].checked).toBe(true);
  });

  it("invalidates confirmed sessions and prevents late enqueues or acknowledgments", async () => {
    const store = await import("../../src/client/snapshot-store");
    const session = await import("../../src/client/session-invalidation");
    const generation = await store.currentGeneration(
      "demo-shared-task-board",
      "shopper",
    );
    await store.enqueueShoppingCheck(
      "demo-shared-task-board",
      "shopper",
      generation,
      {
        listId: "list-1",
        itemId: "item-1",
        checked: true,
      },
    );

    const proceed = await session.guardSignOutForPendingShopping(
      "shopper",
      () => true,
    );
    expect(proceed).toBe(true);
    expect(
      await store.hasPendingShoppingChecks("demo-shared-task-board", "shopper"),
    ).toBe(false);
    await expect(
      store.enqueueShoppingCheck(
        "demo-shared-task-board",
        "shopper",
        generation,
        {
          listId: "list-1",
          itemId: "item-2",
          checked: true,
        },
      ),
    ).rejects.toThrow();
    await expect(
      store.acknowledgeShoppingCheck(
        "demo-shared-task-board",
        "shopper",
        generation,
        {
          sequence: 1,
          listId: "list-1",
          itemId: "item-1",
          checked: true,
          revision: 10,
          outcome: "applied",
        },
      ),
    ).rejects.toThrow();

    const nextGeneration = await store.currentGeneration(
      "demo-shared-task-board",
      "shopper",
    );
    expect(nextGeneration).toBeGreaterThan(generation);
  });

  it("does not prompt when there are no pending shopping checks", async () => {
    const session = await import("../../src/client/session-invalidation");
    const confirmDiscard = vi.fn(() => false);
    const proceed = await session.guardSignOutForPendingShopping(
      "shopper",
      confirmDiscard,
    );
    expect(proceed).toBe(true);
    expect(confirmDiscard).not.toHaveBeenCalled();
  });
});
