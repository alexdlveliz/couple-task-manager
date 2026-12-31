import type { ShoppingSnapshot } from "../shared/shopping";
import type { ShoppingCheckAck, ShoppingCheckIntent } from "./snapshot-store";

export function projectShoppingSnapshot(
  snapshot: ShoppingSnapshot,
  state: { queue: ShoppingCheckIntent[]; ack: ShoppingCheckAck | null },
): ShoppingSnapshot {
  const intents = [
    ...(state.ack &&
    state.ack.outcome === "applied" &&
    state.ack.revision > snapshot.revision
      ? [state.ack]
      : []),
    ...state.queue,
  ].sort((a, b) => a.sequence - b.sequence);
  if (!intents.length) return snapshot;
  const byItem = new Map<string, boolean>();
  for (const intent of intents)
    byItem.set(`${intent.listId}\u0000${intent.itemId}`, intent.checked);
  return {
    ...snapshot,
    collections: snapshot.collections.map((collection) => {
      const items = collection.items.map((item) => {
        const checked = byItem.get(`${collection.id}\u0000${item.id}`);
        if (checked === undefined || item.checked === checked) return item;
        return { ...item, checked };
      });
      const changed = items.some(
        (item, index) => item !== collection.items[index],
      );
      return changed ? { ...collection, items } : collection;
    }),
  };
}

export function shoppingQueueMessage(queue: ShoppingCheckIntent[]): string {
  if (!queue.length) return "";
  return queue.length === 1
    ? "1 cambio pendiente de sincronizar"
    : `${String(queue.length)} cambios pendientes de sincronizar`;
}
