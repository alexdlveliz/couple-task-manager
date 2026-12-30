import { useEffect, useMemo, useRef, useState } from "react";
import type { ShoppingSnapshot } from "../shared/shopping";
import type { createApi } from "./api";
import { createShoppingApi } from "./shopping-api";
import { createShoppingRefreshController } from "./shopping-refresh";
import {
  currentGeneration,
  readShoppingSnapshot,
  writeShoppingSnapshot,
} from "./snapshot-store";
import { restorationAllowed } from "./session-invalidation";
const project =
  import.meta.env.VITE_FIREBASE_PROJECT_ID || "demo-shared-task-board";
type CheckIntent = {
  listId: string;
  itemId: string;
  checked: boolean;
  sequence: number;
};
export function useShoppingSync(
  uid: string,
  base: ReturnType<typeof createApi>,
  active: boolean,
  online: boolean,
) {
  const api = useMemo(() => createShoppingApi(base), [base]);
  const [snapshot, setSnapshot] = useState<ShoppingSnapshot | null>(null);
  const latest = useRef<ShoppingSnapshot | null>(null);
  const [state, setState] = useState<"loading" | "fresh" | "stale">("loading");
  const [storageFailed, setStorageFailed] = useState(false);
  const [pending, setPending] = useState<CheckIntent[]>([]);
  const [acknowledged, setAcknowledged] = useState<
    (CheckIntent & { revision: number })[]
  >([]);
  const [checkError, setCheckError] = useState("");
  const stream = useRef(crypto.randomUUID());
  const nextSequence = useRef(1);
  const sending = useRef(false);
  const queue = useRef<CheckIntent[]>([]);
  const wasOnline = useRef(online);
  const refreshRef = useRef<(revision?: number) => Promise<void>>(
    async () => {},
  );
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    const isStopped = () => stopped;
    let controller:
      ReturnType<typeof createShoppingRefreshController> | undefined;
    const ready = (async () => {
      let generation: number | undefined;
      let cached: ShoppingSnapshot | null = null;
      try {
        generation = await currentGeneration(project, uid);
        if (restorationAllowed(uid))
          cached = await readShoppingSnapshot(project, uid);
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
        setSnapshot(cached);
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
          setSnapshot(next);
          if (generation !== undefined && restorationAllowed(uid))
            void writeShoppingSnapshot(project, uid, generation, next).catch(
              () => {
                if (!stopped) setStorageFailed(true);
              },
            );
        },
      });
    })();
    async function refresh(revision?: number) {
      await ready;
      if (!stopped) await controller?.refresh(revision);
    }
    refreshRef.current = refresh;
    const visible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const offline = () => {
      setState("stale");
    };
    window.addEventListener("focus", visible);
    window.addEventListener("online", visible);
    window.addEventListener("offline", offline);
    document.addEventListener("visibilitychange", visible);
    void refresh();
    return () => {
      stopped = true;
      controller?.stop();
      window.removeEventListener("focus", visible);
      window.removeEventListener("online", visible);
      window.removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [uid, api, active]);
  async function sendChecks() {
    if (sending.current || !online) return;
    sending.current = true;
    try {
      while (queue.current.length) {
        const head = queue.current[0];
        try {
          const result = await api.checkItem(
            head.listId,
            head.itemId,
            head.checked,
            stream.current,
            head.sequence,
          );
          if (result.outcome === "applied")
            setAcknowledged((current) => [
              ...current.filter(
                (entry) => entry.revision > (snapshot?.revision ?? -1),
              ),
              { ...head, revision: result.revision },
            ]);
          queue.current.shift();
          setPending([...queue.current]);
          setCheckError((current) =>
            result.outcome === "missing"
              ? "El producto ya no existe; no se pudo aplicar el cambio."
              : current.startsWith("No se pudo sincronizar")
                ? ""
                : current,
          );
          await refreshRef.current(result.revision);
        } catch {
          setCheckError(
            "No se pudo sincronizar el cambio. Inténtalo de nuevo.",
          );
          break;
        }
      }
    } finally {
      sending.current = false;
    }
  }
  useEffect(() => {
    if (online && !wasOnline.current && queue.current.length) void sendChecks();
    wasOnline.current = online;
  });
  function check(listId: string, itemId: string, checked: boolean) {
    queue.current.push({
      listId,
      itemId,
      checked,
      sequence: nextSequence.current++,
    });
    setPending([...queue.current]);
    void sendChecks();
  }
  return {
    snapshot,
    state,
    storageFailed,
    api,
    pending,
    acknowledged,
    checkError,
    check,
    retryChecks: sendChecks,
    refresh: (revision?: number) => refreshRef.current(revision),
  };
}
