import { useState, type SubmitEvent } from "react";
import {
  SHOPPING_MEASURES,
  parseShoppingDetails,
  type ShoppingDetails,
  type ShoppingItem,
} from "../shared/shopping";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import { NativeSelect } from "./components/ui/native-select";
import { Textarea } from "./components/ui/textarea";

export function shoppingItemDetails(item: ShoppingItem): string {
  return [
    item.quantity,
    item.measure === "Otro" ? item.customMeasure : item.measure,
    item.note,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function ShoppingNameForm({
  initial = "",
  submit,
  cancel,
}: {
  initial?: string;
  submit: (name: string) => Promise<void>;
  cancel: () => void;
}) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError("Escribe un nombre.");
      return;
    }
    setBusy(true);
    try {
      await submit(name.trim());
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={(event) => void save(event)} className="grid gap-3">
      <label>
        Nombre
        <Input
          className="block w-full rounded border p-2"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="flex gap-2">
        <Button disabled={busy}>Guardar</Button>
        <Button
          className="secondary"
          type="button"
          onClick={cancel}
          disabled={busy}
        >
          Cancelar
        </Button>
      </div>
    </form>
  );
}
export function ShoppingItemForm({
  item,
  submit,
  cancel,
}: {
  item?: ShoppingItem;
  submit: (details: ShoppingDetails) => Promise<void>;
  cancel: () => void;
}) {
  const [name, setName] = useState(item?.name ?? "");
  const [quantity, setQuantity] = useState(item?.quantity ?? "");
  const [measure, setMeasure] = useState(item?.measure ?? "");
  const [custom, setCustom] = useState(item?.customMeasure ?? "");
  const [note, setNote] = useState(item?.note ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(event: SubmitEvent) {
    event.preventDefault();
    try {
      const details = parseShoppingDetails({
        name,
        quantity,
        measure,
        customMeasure: custom,
        note,
      });
      setBusy(true);
      await submit(details);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={(e) => void save(e)} className="grid gap-3">
      <label>
        Nombre
        <Input
          className="block w-full rounded border p-2"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
      </label>
      <label>
        Cantidad
        <Input
          className="block w-full rounded border p-2"
          inputMode="numeric"
          pattern="[0-9]*"
          title="Usa solo dígitos."
          value={quantity}
          onChange={(e) => {
            setQuantity(e.target.value);
          }}
        />
      </label>
      <label>
        Medida
        <NativeSelect
          aria-label="Medida"
          className="block w-full rounded border p-2"
          value={measure}
          onChange={(e) => {
            setMeasure(e.target.value);
          }}
        >
          <option value="">Sin medida</option>
          {SHOPPING_MEASURES.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </NativeSelect>
      </label>
      {measure === "Otro" && (
        <label>
          Otra medida
          <Input
            className="block w-full rounded border p-2"
            value={custom}
            onChange={(e) => {
              setCustom(e.target.value);
            }}
          />
        </label>
      )}
      <label>
        Nota
        <Textarea
          className="block w-full rounded border p-2"
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="flex gap-2">
        <Button disabled={busy}>Guardar</Button>
        <Button
          className="secondary"
          type="button"
          disabled={busy}
          onClick={cancel}
        >
          Cancelar
        </Button>
      </div>
    </form>
  );
}
