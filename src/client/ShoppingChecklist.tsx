import { useEffect, useRef } from "react";
import type { ShoppingItem } from "../shared/shopping";
import { Button } from "./components/ui/button";
export function ShoppingChecklist({
  items,
  online,
  pendingIds,
  onCheck,
  onEdit,
  onRemove,
}: {
  items: ShoppingItem[];
  online: boolean;
  pendingIds: ReadonlySet<string>;
  onCheck: (item: ShoppingItem, checked: boolean) => void;
  onEdit: (item: ShoppingItem) => void;
  onRemove: (item: ShoppingItem) => void;
}) {
  const focus = useRef<string | null>(null);
  useEffect(() => {
    if (focus.current) {
      document.getElementById(`shopping-check-${focus.current}`)?.focus();
      focus.current = null;
    }
  }, [items]);
  const pending = items.filter((i) => !i.checked),
    bought = items.filter((i) => i.checked);
  const group = (rows: ShoppingItem[]) => (
    <ul className="grid gap-2">
      {rows.map((item) => (
        <li
          key={item.id}
          className="flex items-center gap-3 rounded border p-3"
        >
          <label className="flex size-11 shrink-0 items-center justify-center">
            <input
              className="!size-5 !min-h-0 shrink-0"
              id={`shopping-check-${item.id}`}
              type="checkbox"
              checked={item.checked === true}
              aria-label={`Comprado: ${item.name}`}
              onChange={(e) => {
                focus.current = item.id;
                onCheck(item, e.target.checked);
              }}
            />
          </label>
          <div className="min-w-0 flex-1 break-words">
            <span>{item.name}</span>
            {(item.quantity || item.measure || item.note) && (
              <p className="text-sm text-slate-600">
                {[
                  item.quantity,
                  item.measure === "Otro" ? item.customMeasure : item.measure,
                  item.note,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
            {pendingIds.has(item.id) && (
              <p className="text-sm text-slate-600">
                Pendiente de sincronización
              </p>
            )}
          </div>
          <Button
            type="button"
            disabled={!online}
            onClick={() => {
              onEdit(item);
            }}
            aria-label={`Editar ${item.name}`}
          >
            Editar
          </Button>
          <Button
            type="button"
            disabled={!online}
            onClick={() => {
              onRemove(item);
            }}
            aria-label={`Eliminar ${item.name}`}
          >
            Eliminar
          </Button>
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <p role="status" aria-live="polite">
        {pending.length} {pending.length === 1 ? "pendiente" : "pendientes"} ·{" "}
        {bought.length} {bought.length === 1 ? "comprado" : "comprados"}
      </p>
      {group(pending)}
      <h4 className="mt-6 font-semibold">Comprados</h4>
      {group(bought)}
    </>
  );
}
