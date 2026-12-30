import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  acknowledgeShoppingCheck,
  currentGeneration,
  enqueueShoppingCheck,
  invalidateSnapshot,
  readShoppingQueueState,
  readShoppingSnapshot,
  writeShoppingSnapshot,
} from "../../src/client/snapshot-store";
import {
  projectShoppingSnapshot,
  shoppingQueueMessage,
} from "../../src/client/shopping-queue";

const project = "project";
const uid = "shopper";

const snapshot = {
  revision: 2,
  collections: [
    {
      id: "l1",
      kind: "list" as const,
      name: "Mercado",
      nameVersion: 1,
      version: 1,
      items: [
        {
          id: "i1",
          name: "Pan",
          quantity: null,
          measure: null,
          customMeasure: null,
          note: null,
          checked: false,
          detailVersion: 1,
        },
        {
          id: "i2",
          name: "Leche",
          quantity: null,
          measure: null,
          customMeasure: null,
          note: null,
          checked: false,
          detailVersion: 1,
        },
      ],
    },
  ],
};

beforeEach(async () => {
  // start from a clean, unblocked record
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
});

describe("shopping queue storage", () => {
  it("recovers legacy/empty records with a fresh stream and empty queue", async () => {
    const state = await readShoppingQueueState(project, uid);
    expect(state.queue).toEqual([]);
    expect(state.nextSequence).toBe(1);
    expect(state.streamId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(state.ack).toBeNull();
  });

  it("allocates sequence and appends atomically under concurrent enqueues", async () => {
    const generation = await currentGeneration(project, uid);
    const [a, b] = await Promise.all([
      enqueueShoppingCheck(project, uid, generation, {
        listId: "l1",
        itemId: "i1",
        checked: true,
      }),
      enqueueShoppingCheck(project, uid, generation, {
        listId: "l1",
        itemId: "i2",
        checked: true,
      }),
    ]);
    const state = await readShoppingQueueState(project, uid);
    expect([a.sequence, b.sequence].sort()).toEqual([1, 2]);
    expect(state.queue.map((entry) => entry.sequence).sort()).toEqual([1, 2]);
    expect(state.nextSequence).toBe(3);
    expect(new Set(state.queue.map((entry) => entry.itemId)).size).toBe(2);
  });

  it("preserves stream across snapshot refreshes and resets after invalidation", async () => {
    const generation = await currentGeneration(project, uid);
    const first = await readShoppingQueueState(project, uid);
    await writeShoppingSnapshot(project, uid, generation, snapshot);
    await enqueueShoppingCheck(project, uid, generation, {
      listId: "l1",
      itemId: "i1",
      checked: true,
    });
    const afterWrite = await readShoppingQueueState(project, uid);
    expect(afterWrite.streamId).toBe(first.streamId);
    expect((await readShoppingSnapshot(project, uid))?.revision).toBe(2);

    await invalidateSnapshot(project, uid);
    const reset = await readShoppingQueueState(project, uid);
    expect(reset.streamId).not.toBe(first.streamId);
    expect(reset.queue).toEqual([]);
    expect(reset.nextSequence).toBe(1);
  });

  it("rejects writes after generation invalidation and ignores late ack", async () => {
    const generation = await currentGeneration(project, uid);
    await enqueueShoppingCheck(project, uid, generation, {
      listId: "l1",
      itemId: "i1",
      checked: true,
    });
    await invalidateSnapshot(project, uid);
    await expect(
      enqueueShoppingCheck(project, uid, generation, {
        listId: "l1",
        itemId: "i2",
        checked: true,
      }),
    ).rejects.toThrow();
    await expect(
      acknowledgeShoppingCheck(project, uid, generation, {
        sequence: 1,
        listId: "l1",
        itemId: "i1",
        checked: true,
        revision: 3,
        outcome: "applied",
      }),
    ).rejects.toThrow();
    const state = await readShoppingQueueState(project, uid);
    expect(state.queue).toEqual([]);
  });

  it("persists acknowledgment and removes only the matching head", async () => {
    const generation = await currentGeneration(project, uid);
    await enqueueShoppingCheck(project, uid, generation, {
      listId: "l1",
      itemId: "i1",
      checked: true,
    });
    await enqueueShoppingCheck(project, uid, generation, {
      listId: "l1",
      itemId: "i2",
      checked: true,
    });
    await acknowledgeShoppingCheck(project, uid, generation, {
      sequence: 1,
      listId: "l1",
      itemId: "i1",
      checked: true,
      revision: 5,
      outcome: "applied",
    });
    let state = await readShoppingQueueState(project, uid);
    expect(state.queue.map((entry) => entry.sequence)).toEqual([2]);
    expect(state.ack?.sequence).toBe(1);
    expect(state.ack?.revision).toBe(5);

    // non-matching head is not removed
    await acknowledgeShoppingCheck(project, uid, generation, {
      sequence: 1,
      listId: "l1",
      itemId: "i1",
      checked: true,
      revision: 5,
      outcome: "applied",
    });
    state = await readShoppingQueueState(project, uid);
    expect(state.queue.map((entry) => entry.sequence)).toEqual([2]);

    // Late ack for a later sequence must not pop or overwrite the current head.
    await acknowledgeShoppingCheck(project, uid, generation, {
      sequence: 3,
      listId: "l1",
      itemId: "i2",
      checked: false,
      revision: 9,
      outcome: "applied",
    });
    state = await readShoppingQueueState(project, uid);
    expect(state.queue.map((entry) => entry.sequence)).toEqual([2]);
    expect(state.ack?.sequence).toBe(1);
  });

  it("surfaces storage failures", async () => {
    const generation = await currentGeneration(project, uid);
    const tx = vi
      .spyOn(IDBDatabase.prototype, "transaction")
      .mockImplementation(() => {
        throw new DOMException("Storage full", "QuotaExceededError");
      });
    await expect(
      enqueueShoppingCheck(project, uid, generation, {
        listId: "l1",
        itemId: "i1",
        checked: true,
      }),
    ).rejects.toMatchObject({ name: "QuotaExceededError" });
    tx.mockRestore();
  });
});

describe("shopping projection", () => {
  it("projects queued and acknowledged changes in sequence order and keeps ack until snapshot catches up", () => {
    const projected = projectShoppingSnapshot(snapshot, {
      queue: [
        { sequence: 2, listId: "l1", itemId: "i2", checked: true },
        { sequence: 1, listId: "l1", itemId: "i1", checked: true },
      ],
      ack: {
        sequence: 3,
        listId: "l1",
        itemId: "i1",
        checked: false,
        revision: 3,
        outcome: "applied",
      },
    });
    expect(
      projected.collections[0].items.find((i) => i.id === "i1")?.checked,
    ).toBe(false);
    expect(
      projected.collections[0].items.find((i) => i.id === "i2")?.checked,
    ).toBe(true);

    const caughtUp = projectShoppingSnapshot(
      { ...snapshot, revision: 3 },
      {
        queue: [],
        ack: {
          sequence: 3,
          listId: "l1",
          itemId: "i1",
          checked: false,
          revision: 3,
          outcome: "applied",
        },
      },
    );
    expect(
      caughtUp.collections[0].items.find((i) => i.id === "i1")?.checked,
    ).toBe(false);
  });

  it("keeps missing-target ack visible without resurrecting items", () => {
    const projected = projectShoppingSnapshot(snapshot, {
      queue: [],
      ack: {
        sequence: 1,
        listId: "l1",
        itemId: "missing",
        checked: true,
        revision: 3,
        outcome: "missing",
      },
    });
    expect(projected.collections[0].items.map((i) => i.id)).toEqual([
      "i1",
      "i2",
    ]);
  });

  it("formats singular, plural and empty pending counts in Spanish", () => {
    expect(shoppingQueueMessage([])).toBe("");
    expect(
      shoppingQueueMessage([
        { sequence: 1, listId: "l1", itemId: "i1", checked: true },
      ]),
    ).toBe("1 cambio pendiente de sincronizar");
    expect(
      shoppingQueueMessage([
        { sequence: 1, listId: "l1", itemId: "i1", checked: true },
        { sequence: 2, listId: "l1", itemId: "i2", checked: false },
      ]),
    ).toBe("2 cambios pendientes de sincronizar");
  });
});
