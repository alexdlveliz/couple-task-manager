import { useEffect, useRef, useState } from "react";
import { Check, Pencil, Trash2 } from "lucide-react";
import type { ShoppingItem } from "../shared/shopping";
import { shoppingItemDetails } from "./ShoppingForms";
import { Button } from "./components/ui/button";
export function ShoppingChecklist({
  items,
  online,
  pendingIds,
  onCheck,
  onEdit,
  onRemove,
  template = false,
}: {
  items: ShoppingItem[];
  online: boolean;
  pendingIds: ReadonlySet<string>;
  onCheck: (item: ShoppingItem, checked: boolean) => void;
  onEdit: (item: ShoppingItem) => void;
  onRemove: (item: ShoppingItem) => void;
  template?: boolean;
}) {
  const focus = useRef<string | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; offset: number } | null>(null);
  useEffect(() => {
    if (focus.current) {
      document.getElementById(`shopping-check-${focus.current}`)?.focus();
      focus.current = null;
    }
  }, [items]);
  const pending = items.filter((i) => !i.checked),
    bought = items.filter((i) => i.checked);
  function checkItem(item: ShoppingItem, checked: boolean) {
    focus.current = item.id;
    onCheck(item, checked);
  }
  const group = (rows: ShoppingItem[]) => (
    <ul className="grid gap-[0.6rem]">
      {rows.map((item) => (
        <li
          key={item.id}
          className="relative overflow-hidden rounded-[0.8rem] bg-white"
        >
          {(revealed === item.id ||
            (drag?.id === item.id && drag.offset < 0)) && (
            <div className="absolute inset-y-0 right-0 flex w-[120px] items-stretch">
              <Button
                type="button"
                aria-hidden={revealed !== item.id}
                tabIndex={revealed === item.id ? 0 : -1}
                className="secondary !flex-1 !rounded-none !border-0 !px-0"
                disabled={!online}
                aria-label={`Editar ${item.name}`}
                onClick={() => {
                  setRevealed(null);
                  onEdit(item);
                }}
              >
                <Pencil size={20} aria-hidden="true" />
              </Button>
              <Button
                type="button"
                aria-hidden={revealed !== item.id}
                tabIndex={revealed === item.id ? 0 : -1}
                className="!flex-1 !rounded-none !border-0 !bg-[#9b332a] !px-0 !text-white"
                disabled={!online}
                aria-label={`Eliminar ${item.name}`}
                onClick={() => {
                  setRevealed(null);
                  onRemove(item);
                }}
              >
                <Trash2 size={20} aria-hidden="true" />
              </Button>
            </div>
          )}
          <div
            className="relative flex min-h-[4.5rem] touch-pan-y flex-wrap items-center gap-2 rounded-[0.8rem] border border-solid border-[#dce7df] bg-white px-4 py-[0.8rem] shadow-[0_3px_12px_#2854410b] transition-transform duration-[180ms] ease-out motion-reduce:transition-none data-[revealed=true]:[transform:translateX(-120px)] sm:gap-4"
            data-revealed={revealed === item.id}
            style={
              drag?.id === item.id
                ? {
                    transform: `translateX(${String(drag.offset)}px)`,
                    transition: "none",
                  }
                : undefined
            }
            onTouchStart={(event) => {
              if (event.touches.length === 0) return;
              const point = event.touches[0];
              touch.current = { x: point.clientX, y: point.clientY };
            }}
            onTouchMove={(event) => {
              if (event.touches.length === 0 || !touch.current) return;
              const point = event.touches[0];
              const dx = point.clientX - touch.current.x;
              const dy = point.clientY - touch.current.y;
              if (Math.abs(dx) > Math.abs(dy) * 1.5)
                setDrag({
                  id: item.id,
                  offset: Math.max(
                    -120,
                    Math.min(0, (revealed === item.id ? -120 : 0) + dx),
                  ),
                });
            }}
            onTouchCancel={() => {
              touch.current = null;
              setDrag(null);
            }}
            onTouchEnd={(event) => {
              if (event.changedTouches.length === 0) return;
              const point = event.changedTouches[0];
              if (touch.current) {
                const dx = point.clientX - touch.current.x;
                const dy = point.clientY - touch.current.y;
                if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5)
                  setRevealed(dx < 0 ? item.id : null);
              }
              touch.current = null;
              setDrag(null);
            }}
          >
            {!template && (
              <label className="relative flex size-11 shrink-0 items-center justify-center">
                <input
                  className="peer !size-5 !min-h-0 shrink-0 appearance-none rounded-full border-2 border-solid border-[#316d5a] bg-transparent checked:bg-[#316d5a]"
                  id={`shopping-check-${item.id}`}
                  type="checkbox"
                  checked={item.checked === true}
                  aria-label={`Comprado: ${item.name}`}
                  onChange={(e) => {
                    checkItem(item, e.target.checked);
                  }}
                />
                <Check
                  aria-hidden="true"
                  size={16}
                  className="pointer-events-none absolute text-white opacity-0 peer-checked:opacity-100"
                />
              </label>
            )}
            <div className="min-w-0 flex-[1_1_12rem] break-words">
              <Button
                id={`shopping-edit-${item.id}`}
                type="button"
                className="!block !min-h-0 !max-w-full !border-0 !bg-transparent !p-0 !text-left !text-[#203a35] ![font:inherit] [overflow-wrap:anywhere] hover:enabled:!bg-transparent hover:enabled:underline"
                disabled={!online}
                aria-label={`Editar ${item.name}`}
                onClick={() => {
                  onEdit(item);
                }}
              >
                {item.name}
              </Button>
              {shoppingItemDetails(item) && (
                <p className="m-0 text-[0.9rem] text-[#506b61]">
                  {shoppingItemDetails(item)}
                </p>
              )}
              {pendingIds.has(item.id) && (
                <p className="m-0 text-[0.9rem] text-[#506b61]">
                  Pendiente de sincronización
                </p>
              )}
            </div>
            <Button
              type="button"
              className="sr-only max-[759px]:focus:not-sr-only min-[760px]:not-sr-only min-[760px]:inline-grid min-[760px]:size-11 min-[760px]:place-items-center min-[760px]:!border-0 min-[760px]:!bg-transparent min-[760px]:!p-0 min-[760px]:!text-[#506b61] min-[760px]:hover:enabled:!bg-[#e5f1e9]"
              tabIndex={revealed === item.id ? -1 : 0}
              aria-hidden={revealed === item.id}
              disabled={!online}
              aria-label={`Eliminar ${item.name}`}
              onClick={() => {
                onRemove(item);
              }}
            >
              <Trash2 size={20} aria-hidden="true" />
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
  if (template) return group(items);
  return (
    <>
      <p
        className="mb-3 text-sm text-[#625b55]"
        role="status"
        aria-live="polite"
      >
        {pending.length} {pending.length === 1 ? "pendiente" : "pendientes"} ·{" "}
        {bought.length} {bought.length === 1 ? "comprado" : "comprados"}
      </p>
      {group(pending)}
      <h4 className="mt-6 mb-2 text-base font-semibold text-[#625b55]">
        Comprados
      </h4>
      {group(bought)}
    </>
  );
}
