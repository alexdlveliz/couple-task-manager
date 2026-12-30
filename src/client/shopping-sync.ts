import { useEffect, useMemo, useRef, useState } from "react";
import type { ShoppingSnapshot } from "../shared/shopping";
import type { createApi } from "./api";
import { createShoppingApi } from "./shopping-api";
import {
  projectShoppingSnapshot,
  shoppingQueueMessage,
} from "./shopping-queue";
import { createShoppingRefreshController } from "./shopping-refresh";
import {
  acknowledgeShoppingCheck,
  clearShoppingAckIfCaughtUp,
  currentGeneration,
  enqueueShoppingCheck,
  readShoppingQueueState,
  readShoppingSnapshot,
  writeShoppingSnapshot,
  type ShoppingCheckAck,
  type ShoppingCheckIntent,
  type ShoppingQueueState,
} from "./snapshot-store";
import {
  listenForInvalidation,
  listenForLocalInvalidation,
  restorationAllowed,
} from "./session-invalidation";

const project =
  import.meta.env.VITE_FIREBASE_PROJECT_ID || "demo-shared-task-board";
const transportMessage =
  "No se pudo sincronizar el cambio. Inténtalo de nuevo.";
const missingMessage =
  "El producto ya no existe; no se pudo aplicar el cambio.";

type QueueState = {
  queue: ShoppingCheckIntent[];
  ack: ShoppingCheckAck | null;
  streamId: string;
};

const empty: QueueState = { queue: [], ack: null, streamId: "" };

function isOnline(): boolean {
  return navigator.onLine;
}

export function useShoppingSync(
  uid: string,
  base: ReturnType<typeof createApi>,
  active: boolean,
  online: boolean,
) {
  const api = useMemo(() => createShoppingApi(base), [base]);
  const [raw, setRaw] = useState<ShoppingSnapshot | null>(null);
  const latest = useRef<ShoppingSnapshot | null>(null);
  const [queueState, setQueueState] = useState<QueueState>(empty);
  const [localIntents, setLocalIntents] = useState<ShoppingCheckIntent[]>([]);
  const queueRef = useRef<QueueState>(empty);
  const localIntentsRef = useRef<ShoppingCheckIntent[]>([]);
  const [state, setState] = useState<"loading" | "fresh" | "stale">("loading");
  const [storageFailed, setStorageFailed] = useState(false);
  const [checkError, setCheckError] = useState("");
  const sending = useRef(false);
  const epochRef = useRef(0);
  const refreshRef = useRef<(revision?: number) => Promise<void>>(
    async () => {},
  );
  const generationRef = useRef<number | undefined>(undefined);
  const sendRef = useRef<() => Promise<void>>(async () => {});
  const loadQueueRef = useRef<() => Promise<unknown>>(async () => {});

  function applyQueue(next: QueueState) {
    queueRef.current = next;
    setQueueState(next);
  }

  async function loadQueue() {
    try {
      const q = await readShoppingQueueState(project, uid);
      if (!restorationAllowed(uid)) return undefined;
      applyQueue({ queue: q.queue, ack: q.ack, streamId: q.streamId });
      return q;
    } catch {
      setStorageFailed(true);
      return undefined;
    }
  }

  loadQueueRef.current = loadQueue;

  useEffect(() => {
    if (!active) return;
    let stopped = false;
    const isStopped = () => stopped;
    let controller:
      ReturnType<typeof createShoppingRefreshController> | undefined;
    const channel =
      typeof BroadcastChannel === "undefined"
        ? null
        : new BroadcastChannel(`shopping-queue:${project}:${uid}`);
    if (channel) {
      channel.onmessage = () => {
        if (isStopped() || !restorationAllowed(uid)) return;
        void loadQueueRef.current().then(() => sendRef.current());
      };
    }
    const handleInvalidation = (invalidatedUid: string) => {
      if (invalidatedUid !== uid) return;
      epochRef.current += 1;
      generationRef.current = undefined;
      applyQueue(empty);
      setLocalIntents([]);
    };
    const unlistenInvalidation = listenForInvalidation(handleInvalidation);
    const unlistenLocalInvalidation =
      listenForLocalInvalidation(handleInvalidation);
    const ready = (async () => {
      let generation: number | undefined;
      let cached: ShoppingSnapshot | null = null;
      try {
        generation = await currentGeneration(project, uid);
        if (!restorationAllowed(uid)) return;
        generationRef.current = generation;
        cached = await readShoppingSnapshot(project, uid);
        const q = await readShoppingQueueState(project, uid);
        if (isStopped() || !restorationAllowed(uid)) return;
        applyQueue({ queue: q.queue, ack: q.ack, streamId: q.streamId });
      } catch {
        if (!isStopped()) setStorageFailed(true);
      }
      if (isStopped()) return;
      if (
        latest.current &&
        (!cached || latest.current.revision > cached.revision)
      )
        cached = latest.current;
      if (cached && restorationAllowed(uid)) {
        latest.current = cached;
        setRaw(cached);
        setState("stale");
      }
      if (!navigator.onLine) setState("stale");
      controller = createShoppingRefreshController({
        read: (revision) => api.read(revision),
        initial: cached,
        visible: () => document.visibilityState === "visible",
        online: () => navigator.onLine,
        onState: setState,
        onSnapshot: (next) => {
          latest.current = next;
          setRaw(next);
          if (generation !== undefined && restorationAllowed(uid)) {
            void writeShoppingSnapshot(project, uid, generation, next)
              .then(() =>
                clearShoppingAckIfCaughtUp(
                  project,
                  uid,
                  generation,
                  next.revision,
                ),
              )
              .then(() => loadQueueRef.current())
              .catch(() => {
                if (!isStopped()) setStorageFailed(true);
              });
          } else {
            void loadQueueRef.current();
          }
        },
      });
    })();
    async function refresh(revision?: number) {
      await ready;
      if (!isStopped()) await controller?.refresh(revision);
    }
    refreshRef.current = refresh;
    const visible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const handleOnline = () => {
      void refresh();
      void sendRef.current();
    };
    const offline = () => {
      setState("stale");
    };
    window.addEventListener("focus", visible);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", offline);
    document.addEventListener("visibilitychange", visible);
    void refresh();
    void sendRef.current();
    return () => {
      stopped = true;
      epochRef.current += 1;
      controller?.stop();
      channel?.close();
      unlistenInvalidation();
      unlistenLocalInvalidation();
      window.removeEventListener("focus", visible);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [uid, api, active]);

  async function sendChecks() {
    if (sending.current || !isOnline()) return;
    sending.current = true;
    const epoch = epochRef.current;
    const stillCurrent = () =>
      epochRef.current === epoch && isOnline() && restorationAllowed(uid);
    try {
      const run = async () => {
        for (;;) {
          if (!stillCurrent()) break;
          if (generationRef.current === undefined) {
            let loaded: number | undefined;
            try {
              loaded = await currentGeneration(project, uid);
            } catch {
              loaded = undefined;
            }
            if (loaded === undefined) {
              setStorageFailed(true);
              break;
            }
            generationRef.current = loaded;
          }
          const readGeneration = () => generationRef.current;
          const generation = readGeneration();
          if (generation === undefined || !stillCurrent()) break;
          let q: ShoppingQueueState;
          try {
            q = await readShoppingQueueState(project, uid);
          } catch {
            if (stillCurrent()) setStorageFailed(true);
            break;
          }
          if (!stillCurrent() || generationRef.current !== generation) break;
          applyQueue({ queue: q.queue, ack: q.ack, streamId: q.streamId });
          const head = q.queue.at(0);
          if (!head) break;
          let result: { revision: number; outcome: "applied" | "missing" };
          try {
            result = await api.checkItem(
              head.listId,
              head.itemId,
              head.checked,
              q.streamId,
              head.sequence,
            );
          } catch {
            if (stillCurrent() && generationRef.current === generation)
              setCheckError(transportMessage);
            break;
          }
          if (!stillCurrent() || generationRef.current !== generation) break;
          try {
            await acknowledgeShoppingCheck(project, uid, generation, {
              ...head,
              revision: result.revision,
              outcome: result.outcome,
            });
          } catch {
            // Generation was invalidated or the record is blocked; never replay under another session.
            break;
          }
          if (!stillCurrent() || generationRef.current !== generation) break;
          const after = await readShoppingQueueState(project, uid).catch(
            () => null,
          );
          if (after && stillCurrent())
            applyQueue({
              queue: after.queue,
              ack: after.ack,
              streamId: after.streamId,
            });
          setCheckError((current) =>
            result.outcome === "missing"
              ? missingMessage
              : current === transportMessage
                ? ""
                : current,
          );
          await refreshRef.current(result.revision);
        }
      };
      if (typeof navigator.locks.request === "function") {
        await navigator.locks.request(
          `shopping-sync:${project}:${uid}`,
          async () => run(),
        );
      } else {
        await run();
      }
    } catch {
      if (stillCurrent()) setStorageFailed(true);
    } finally {
      sending.current = false;
    }
  }
  sendRef.current = sendChecks;

  useEffect(() => {
    if (!online) return;
    const timer = setTimeout(() => {
      void sendRef.current();
    }, 0);
    return () => {
      clearTimeout(timer);
    };
  }, [online]);

  async function check(listId: string, itemId: string, checked: boolean) {
    const intent: ShoppingCheckIntent = {
      sequence: 0,
      listId,
      itemId,
      checked,
    };
    const epoch = epochRef.current;
    localIntentsRef.current = [...localIntentsRef.current, intent];
    setLocalIntents((current) => [...current, intent]);
    try {
      let generation = generationRef.current;
      if (generation === undefined) {
        generation = await currentGeneration(project, uid);
        if (epochRef.current !== epoch || !restorationAllowed(uid))
          throw new Error("Session invalidated");
        generationRef.current = generation;
      }
      await enqueueShoppingCheck(project, uid, generation, {
        listId,
        itemId,
        checked,
      });
      const q = await readShoppingQueueState(project, uid);
      if (epochRef.current !== epoch || !restorationAllowed(uid))
        throw new Error("Session invalidated");
      applyQueue({ queue: q.queue, ack: q.ack, streamId: q.streamId });
      localIntentsRef.current = localIntentsRef.current.filter(
        (entry) => entry !== intent,
      );
      setLocalIntents((current) => {
        const index = current.indexOf(intent);
        if (index < 0) return current;
        return [...current.slice(0, index), ...current.slice(index + 1)];
      });
      if (typeof BroadcastChannel !== "undefined") {
        const channel = new BroadcastChannel(
          `shopping-queue:${project}:${uid}`,
        );
        channel.postMessage({ type: "queue" });
        channel.close();
      }
      void sendRef.current();
    } catch {
      localIntentsRef.current = localIntentsRef.current.filter(
        (entry) => entry !== intent,
      );
      setLocalIntents((current) => {
        const index = current.indexOf(intent);
        if (index < 0) return current;
        return [...current.slice(0, index), ...current.slice(index + 1)];
      });
      setStorageFailed(true);
      setCheckError("No se pudo guardar el cambio en este dispositivo.");
    }
  }

  const effectiveQueue = useMemo(
    () => [
      ...queueState.queue,
      ...localIntents.map((intent, index) => ({
        ...intent,
        sequence: Number.MAX_SAFE_INTEGER - 1000 + index,
      })),
    ],
    [queueState.queue, localIntents],
  );

  const snapshot = useMemo(
    () =>
      raw
        ? projectShoppingSnapshot(raw, {
            queue: effectiveQueue,
            ack: queueState.ack,
          })
        : null,
    [raw, effectiveQueue, queueState.ack],
  );

  return {
    snapshot,
    raw,
    state,
    storageFailed,
    api,
    pending: effectiveQueue,
    acknowledged: queueState.ack ? [queueState.ack] : [],
    pendingMessage: shoppingQueueMessage(effectiveQueue),
    checkError,
    check,
    hasPending: async (listId: string) => {
      if (localIntentsRef.current.some((entry) => entry.listId === listId))
        return true;
      const q = await readShoppingQueueState(project, uid);
      return (
        q.queue.some((entry) => entry.listId === listId) ||
        localIntentsRef.current.some((entry) => entry.listId === listId)
      );
    },
    retryChecks: sendChecks,
    refresh: (revision?: number) => refreshRef.current(revision),
  };
}
