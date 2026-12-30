import type { ShoppingSnapshot } from "../shared/shopping";
type Options = {
  read: (revision?: number) => Promise<ShoppingSnapshot | null>;
  visible: () => boolean;
  online: () => boolean;
  onSnapshot: (snapshot: ShoppingSnapshot) => void;
  onState: (state: "fresh" | "stale") => void;
  initial?: ShoppingSnapshot | null;
};
export function createShoppingRefreshController(options: Options) {
  let current = options.initial ?? null,
    highest = current?.revision ?? 0,
    stopped = false,
    pending = false,
    failures = 0;
  let running: Promise<void> | undefined,
    timer: ReturnType<typeof setTimeout> | undefined;
  const isStopped = () => stopped,
    hasPending = () => pending;
  function schedule() {
    if (timer) clearTimeout(timer);
    if (!isStopped() && options.visible())
      timer = setTimeout(
        () => void refresh(),
        Math.min(2000 * 2 ** failures, 30000),
      );
  }
  async function load() {
    do {
      pending = false;
      if (isStopped() || !options.visible() || !options.online()) break;
      try {
        const next = await options.read(current?.revision);
        if (isStopped()) return;
        if (
          (next?.revision ?? current?.revision ?? -1) <
          Math.max(highest, current?.revision ?? 0)
        ) {
          failures++;
          options.onState("stale");
          break;
        }
        if (next) {
          current = next;
          options.onSnapshot(next);
        }
        failures = 0;
        options.onState("fresh");
      } catch {
        if (!isStopped()) {
          failures++;
          options.onState("stale");
        }
      }
    } while (hasPending());
    schedule();
  }
  function refresh(revision?: number): Promise<void> {
    if (revision !== undefined) {
      highest = Math.max(highest, revision);
      pending = true;
    }
    if (running) {
      pending = true;
      return running;
    }
    if (isStopped() || !options.online() || !options.visible())
      return Promise.resolve();
    running = load().finally(() => {
      running = undefined;
    });
    return running;
  }
  return {
    refresh,
    stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
    },
  };
}
