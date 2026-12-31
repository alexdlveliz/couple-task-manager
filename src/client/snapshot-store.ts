import { isShoppingSnapshot, type ShoppingSnapshot } from "../shared/shopping";
import { isEventSnapshot } from "./event-api";
import type { EventSnapshot } from "../shared/events";
import { isBucketSnapshot, type BucketSnapshot } from "../shared/bucket-list";
import { STATUSES, type Partner, type Task } from "../shared/contracts";
export interface StoredSnapshot {
  uid: string;
  schemaVersion: 1;
  partners: Partner[];
  tasks: Task[];
  revision: number;
  lastSyncAt: string;
}
type CachedTask = Omit<Task, "status" | "visibility"> & {
  status: Task["status"] | "in_progress" | "blocked";
  visibility?: Task["visibility"];
};
type CachedSnapshot = Omit<StoredSnapshot, "tasks"> & { tasks: CachedTask[] };

export type ShoppingCheckIntent = {
  sequence: number;
  listId: string;
  itemId: string;
  checked: boolean;
};
export type ShoppingCheckAck = ShoppingCheckIntent & {
  revision: number;
  outcome: "applied" | "missing";
};
export type ShoppingQueueState = {
  streamId: string;
  nextSequence: number;
  queue: ShoppingCheckIntent[];
  ack: ShoppingCheckAck | null;
};

interface RecordValue {
  generation: number;
  blocked: boolean;
  snapshot?: CachedSnapshot;
  bucket?: BucketSnapshot;
  events?: EventSnapshot;
  shopping?: ShoppingSnapshot;
  shoppingQueue?: ShoppingQueueState;
}
const storeName = "snapshots";
const keyFor = (project: string, uid: string) => `${project}:${uid}:1`;
const empty = (): RecordValue => ({ generation: 0, blocked: false });
const isUuid = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
const isCheckIntent = (value: unknown): value is ShoppingCheckIntent => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return (
    Number.isSafeInteger(v.sequence) &&
    (v.sequence as number) > 0 &&
    typeof v.listId === "string" &&
    !!v.listId &&
    typeof v.itemId === "string" &&
    !!v.itemId &&
    typeof v.checked === "boolean"
  );
};
const isAck = (value: unknown): value is ShoppingCheckAck => {
  if (!isCheckIntent(value)) return false;
  const v = value as Record<string, unknown>;
  return (
    Number.isSafeInteger(v.revision) &&
    (v.revision as number) >= 0 &&
    (v.outcome === "applied" || v.outcome === "missing")
  );
};
function normalizeQueue(value: unknown): ShoppingQueueState {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return {
      streamId: crypto.randomUUID(),
      nextSequence: 1,
      queue: [],
      ack: null,
    };
  const v = value as Record<string, unknown>;
  const queue = Array.isArray(v.queue) ? v.queue.filter(isCheckIntent) : [];
  queue.sort((a, b) => a.sequence - b.sequence);
  const nextSequence =
    Number.isSafeInteger(v.nextSequence) && (v.nextSequence as number) > 0
      ? (v.nextSequence as number)
      : (queue.at(-1)?.sequence ?? 0) + 1;
  return {
    streamId: isUuid(v.streamId) ? v.streamId : crypto.randomUUID(),
    nextSequence: Math.max(nextSequence, (queue.at(-1)?.sequence ?? 0) + 1),
    queue,
    ack: isAck(v.ack) ? v.ack : null,
  };
}
const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
function isCompleteSnapshot(
  value: unknown,
  uid: string,
  allowLegacy: boolean,
): value is CachedSnapshot {
  if (
    !isObject(value) ||
    value.uid !== uid ||
    !uid ||
    value.schemaVersion !== 1 ||
    !Number.isSafeInteger(value.revision) ||
    (value.revision as number) < 0 ||
    typeof value.lastSyncAt !== "string" ||
    !Number.isFinite(Date.parse(value.lastSyncAt)) ||
    !Array.isArray(value.partners) ||
    !Array.isArray(value.tasks)
  )
    return false;
  return (
    value.partners.every(
      (partner) =>
        isObject(partner) &&
        typeof partner.uid === "string" &&
        !!partner.uid &&
        typeof partner.displayName === "string" &&
        !!partner.displayName,
    ) &&
    value.tasks.every(
      (task) =>
        isObject(task) &&
        (task.visibility === undefined ||
          task.visibility === "shared" ||
          task.visibility === "private") &&
        typeof task.id === "string" &&
        typeof task.title === "string" &&
        typeof task.assigneeUid === "string" &&
        typeof task.status === "string" &&
        (STATUSES.includes(task.status as Task["status"]) ||
          (allowLegacy &&
            (task.status === "in_progress" || task.status === "blocked"))) &&
        (task.deadline === null || typeof task.deadline === "string") &&
        typeof task.createdAt === "string" &&
        typeof task.updatedAt === "string",
    )
  );
}
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Storage unavailable"));
      return;
    }
    const request = indexedDB.open("shared-task-board", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error("Storage request failed"));
    };
    request.onblocked = () => {
      reject(new Error("Storage blocked"));
    };
  });
}
async function transact<T>(
  project: string,
  uid: string,
  mode: IDBTransactionMode,
  action: (value: RecordValue, store: IDBObjectStore, key: string) => T,
): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const store = transaction.objectStore(storeName);
      const key = keyFor(project, uid);
      const request = store.get(key);
      let output: T;
      request.onsuccess = () => {
        try {
          output = action(
            (request.result as RecordValue | undefined) ?? empty(),
            store,
            key,
          );
        } catch (error) {
          transaction.abort();
          reject(
            error instanceof Error
              ? error
              : new Error("Storage request failed", { cause: error }),
          );
        }
      };
      transaction.oncomplete = () => {
        resolve(output);
      };
      transaction.onerror = () => {
        reject(transaction.error ?? new Error("Storage request failed"));
      };
      transaction.onabort = () => {
        reject(transaction.error ?? new Error("Storage request failed"));
      };
    });
  } finally {
    db.close();
  }
}
export function readSnapshot(
  project: string,
  uid: string,
): Promise<StoredSnapshot | null> {
  return transact(project, uid, "readonly", (value) => {
    if (value.blocked || !value.snapshot) return null;
    if (!isCompleteSnapshot(value.snapshot, uid, true))
      throw new Error("Incomplete stored snapshot");
    return {
      ...value.snapshot,
      tasks: value.snapshot.tasks.map((task) => ({
        ...task,
        // Older persisted tasks predate the visibility field.
        status: task.status === "completed" ? "completed" : "todo",
        visibility: task.visibility ?? "shared",
      })),
    };
  });
}
export function currentGeneration(
  project: string,
  uid: string,
): Promise<number> {
  return transact(project, uid, "readonly", (value) => value.generation);
}
export function activateSnapshot(
  project: string,
  uid: string,
  generation: number,
): Promise<boolean> {
  return transact(project, uid, "readwrite", (value, store, key) => {
    if (value.generation !== generation) return false;
    store.put({ ...value, blocked: false }, key);
    return true;
  });
}
export function writeSnapshot(
  project: string,
  snapshot: StoredSnapshot,
  generation?: number,
): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- Async cleanup or external input can invalidate static assumptions.
  if (!snapshot || !isCompleteSnapshot(snapshot, snapshot.uid, false))
    return Promise.reject(new Error("Incomplete snapshot"));
  return transact(project, snapshot.uid, "readwrite", (value, store, key) => {
    if (
      !value.blocked &&
      (generation === undefined || value.generation === generation) &&
      (!value.snapshot ||
        !isCompleteSnapshot(value.snapshot, snapshot.uid, true) ||
        value.snapshot.revision < snapshot.revision ||
        (value.snapshot.revision === snapshot.revision &&
          value.snapshot.lastSyncAt <= snapshot.lastSyncAt))
    )
      store.put({ ...value, snapshot }, key);
  });
}
export function invalidateSnapshot(
  project: string,
  uid: string,
): Promise<void> {
  return transact(project, uid, "readwrite", (value, store, key) => {
    store.put({ generation: value.generation + 1, blocked: true }, key);
  });
}
export const deleteSnapshot = invalidateSnapshot;

export function readBucketSnapshot(
  project: string,
  uid: string,
): Promise<BucketSnapshot | null> {
  return transact(project, uid, "readonly", (value) =>
    !value.blocked && isBucketSnapshot(value.bucket) ? value.bucket : null,
  );
}

export function writeBucketSnapshot(
  project: string,
  uid: string,
  generation: number,
  bucket: BucketSnapshot,
): Promise<void> {
  if (!isBucketSnapshot(bucket))
    return Promise.reject(new Error("Incomplete snapshot"));
  return transact(project, uid, "readwrite", (value, store, key) => {
    if (
      value.blocked ||
      value.generation !== generation ||
      (value.bucket && value.bucket.revision > bucket.revision)
    )
      return;
    store.put({ ...value, bucket }, key);
  });
}

export function readEventSnapshot(
  project: string,
  uid: string,
): Promise<EventSnapshot | null> {
  return transact(project, uid, "readonly", (value) =>
    !value.blocked && isEventSnapshot(value.events) ? value.events : null,
  );
}
export function writeEventSnapshot(
  project: string,
  uid: string,
  generation: number,
  events: EventSnapshot,
): Promise<void> {
  if (!isEventSnapshot(events))
    return Promise.reject(new Error("Incomplete snapshot"));
  return transact(project, uid, "readwrite", (value, store, key) => {
    if (
      value.blocked ||
      value.generation !== generation ||
      (value.events && value.events.revision > events.revision)
    )
      return;
    store.put({ ...value, events }, key);
  });
}

export function readShoppingSnapshot(
  project: string,
  uid: string,
): Promise<ShoppingSnapshot | null> {
  return transact(project, uid, "readonly", (value) =>
    !value.blocked && isShoppingSnapshot(value.shopping)
      ? value.shopping
      : null,
  );
}
export function writeShoppingSnapshot(
  project: string,
  uid: string,
  generation: number,
  shopping: ShoppingSnapshot,
): Promise<void> {
  if (!isShoppingSnapshot(shopping))
    return Promise.reject(new Error("Incomplete snapshot"));
  return transact(project, uid, "readwrite", (value, store, key) => {
    if (
      value.blocked ||
      value.generation !== generation ||
      (value.shopping && value.shopping.revision > shopping.revision)
    )
      return;
    store.put({ ...value, shopping }, key);
  });
}

function sameIntent(a: ShoppingCheckIntent, b: ShoppingCheckIntent): boolean {
  return (
    a.sequence === b.sequence &&
    a.listId === b.listId &&
    a.itemId === b.itemId &&
    a.checked === b.checked
  );
}
function sameQueueState(
  existing: ShoppingQueueState,
  normalized: ShoppingQueueState,
): boolean {
  return (
    existing.streamId === normalized.streamId &&
    existing.nextSequence === normalized.nextSequence &&
    existing.queue.length === normalized.queue.length &&
    existing.queue.every((entry, index) =>
      sameIntent(entry, normalized.queue[index]),
    ) &&
    ((existing.ack === null && normalized.ack === null) ||
      (existing.ack !== null &&
        normalized.ack !== null &&
        sameIntent(existing.ack, normalized.ack) &&
        existing.ack.revision === normalized.ack.revision &&
        existing.ack.outcome === normalized.ack.outcome))
  );
}

export function readShoppingQueueState(
  project: string,
  uid: string,
): Promise<ShoppingQueueState> {
  return transact(project, uid, "readwrite", (value, store, key) => {
    if (value.blocked) return normalizeQueue(undefined);
    const normalized = normalizeQueue(value.shoppingQueue);
    if (
      !value.shoppingQueue ||
      !sameQueueState(value.shoppingQueue, normalized)
    )
      store.put({ ...value, shoppingQueue: normalized }, key);
    return normalized;
  });
}

export function enqueueShoppingCheck(
  project: string,
  uid: string,
  generation: number,
  entry: Omit<ShoppingCheckIntent, "sequence">,
): Promise<ShoppingCheckIntent> {
  if (
    typeof entry.listId !== "string" ||
    !entry.listId ||
    typeof entry.itemId !== "string" ||
    !entry.itemId ||
    typeof entry.checked !== "boolean"
  )
    return Promise.reject(new Error("Invalid shopping check intent"));
  return transact(project, uid, "readwrite", (value, store, key) => {
    if (value.blocked || value.generation !== generation)
      throw new Error("Storage unavailable");
    const state = normalizeQueue(value.shoppingQueue);
    const result: ShoppingCheckIntent = {
      ...entry,
      sequence: state.nextSequence,
    };
    store.put(
      {
        ...value,
        shoppingQueue: {
          ...state,
          nextSequence: state.nextSequence + 1,
          queue: [...state.queue, result],
        },
      },
      key,
    );
    return result;
  });
}

export function acknowledgeShoppingCheck(
  project: string,
  uid: string,
  generation: number,
  ack: ShoppingCheckAck,
): Promise<void> {
  return transact(project, uid, "readwrite", (value, store, key) => {
    if (value.blocked || value.generation !== generation)
      throw new Error("Storage unavailable");
    const state = normalizeQueue(value.shoppingQueue);
    const head = state.queue.at(0);
    if (
      !head ||
      head.sequence !== ack.sequence ||
      head.listId !== ack.listId ||
      head.itemId !== ack.itemId ||
      head.checked !== ack.checked
    )
      return;
    store.put(
      {
        ...value,
        shoppingQueue: { ...state, queue: state.queue.slice(1), ack },
      },
      key,
    );
  });
}

export function clearShoppingAckIfCaughtUp(
  project: string,
  uid: string,
  generation: number,
  revision: number,
): Promise<void> {
  return transact(project, uid, "readwrite", (value, store, key) => {
    if (value.blocked || value.generation !== generation) return;
    const state = normalizeQueue(value.shoppingQueue);
    if (!state.ack || state.ack.revision > revision) return;
    store.put({ ...value, shoppingQueue: { ...state, ack: null } }, key);
  });
}

export async function hasPendingShoppingChecks(
  project: string,
  uid: string,
): Promise<boolean> {
  const state = await readShoppingQueueState(project, uid);
  return state.queue.length > 0;
}
