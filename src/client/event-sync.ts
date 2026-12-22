import { createEventApi } from "./event-api";
import { useEffect, useRef, useState } from "react";
import type { EventSnapshot } from "../shared/events";
import type { createApi } from "./api";
import { restorationAllowed } from "./session-invalidation";
import {
  currentGeneration,
  readEventSnapshot,
  writeEventSnapshot,
} from "./snapshot-store";

const project =
  import.meta.env.VITE_FIREBASE_PROJECT_ID || "demo-shared-task-board";

export function useEventSync(uid: string, api: ReturnType<typeof createApi>) {
  const [view, setView] = useState<{
    uid: string;
    snapshot: EventSnapshot | null;
  }>({ uid, snapshot: null });
  const snapshot = view.uid === uid ? view.snapshot : null;
  const [state, setState] = useState<"loading" | "fresh" | "stale">("loading");
  const [storageFailed, setStorageFailed] = useState(false);
  const request = useRef<(revision?: number) => Promise<void>>(async () => {});
  useEffect(() => {
    const lifetime = new AbortController();
    const stopped = () => lifetime.signal.aborted;
    let current: EventSnapshot | null = null;
    let generation: number | undefined;
    let highestSeen = 0;
    let running: Promise<void> | undefined;
    let pending = false;
    const hasPendingRefresh = () => pending;
    const ready = (async () => {
      try {
        generation = await currentGeneration(project, uid);
        if (!restorationAllowed(uid)) return;
        const cached = await readEventSnapshot(project, uid);
        if (!stopped() && cached && restorationAllowed(uid)) {
          current = cached;
          setView({ uid, snapshot: cached });
          setState("stale");
        }
      } catch {
        if (!stopped()) setStorageFailed(true);
      } finally {
        if (!stopped() && !navigator.onLine) setState("stale");
      }
    })();

    async function load() {
      await ready;
      do {
        pending = false;
        if (stopped()) return;
        try {
          const next = await createEventApi(api).list(current?.revision);
          if (stopped() || !navigator.onLine) return;
          if (
            (next?.revision ?? current?.revision ?? -1) <
            Math.max(highestSeen, current?.revision ?? 0)
          ) {
            setState("stale");
            continue;
          }
          if (next) {
            current = next;
            setView({ uid, snapshot: next });
          }
          setState("fresh");
          if (current && generation !== undefined && restorationAllowed(uid)) {
            void writeEventSnapshot(project, uid, generation, current).catch(
              () => {
                if (!stopped()) setStorageFailed(true);
              },
            );
          }
        } catch {
          if (!stopped()) setState("stale");
        }
      } while (hasPendingRefresh());
    }
    function refresh(revision?: number): Promise<void> {
      if (running) pending = true;
      if (revision !== undefined) {
        highestSeen = Math.max(highestSeen, revision);
        pending = true;
      }
      if (!navigator.onLine || stopped()) return Promise.resolve();
      running ??= load().finally(() => {
        running = undefined;
      });
      return running;
    }
    request.current = refresh;
    const whenVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const markStale = () => {
      setState("stale");
    };
    window.addEventListener("offline", markStale);
    void refresh();
    const interval = window.setInterval(whenVisible, 15_000);
    window.addEventListener("focus", whenVisible);
    window.addEventListener("online", whenVisible);
    document.addEventListener("visibilitychange", whenVisible);
    return () => {
      lifetime.abort();
      window.clearInterval(interval);
      window.removeEventListener("focus", whenVisible);
      window.removeEventListener("online", whenVisible);
      window.removeEventListener("offline", markStale);
      document.removeEventListener("visibilitychange", whenVisible);
    };
  }, [api, uid]);
  return {
    snapshot,
    state,
    storageFailed,
    refresh: (revision?: number) => request.current(revision),
  };
}
