export const SHOPPING_MEASURES = [
  "Unidades",
  "Gramos",
  "Kilogramos",
  "Libras",
  "Mililitros",
  "Litros",
  "Galones",
  "Otro",
] as const;
export type ShoppingMeasure = (typeof SHOPPING_MEASURES)[number];
export type ShoppingDetails = {
  name: string;
  quantity: string | null;
  measure: ShoppingMeasure | null;
  customMeasure: string | null;
  note: string | null;
};
export type ShoppingItem = ShoppingDetails & {
  id: string;
  checked: boolean | null;
  detailVersion: number;
};
export type ShoppingCollection = {
  id: string;
  kind: "list" | "template";
  name: string;
  nameVersion: number;
  version: number;
  items: ShoppingItem[];
};
export type ShoppingSnapshot = {
  revision: number;
  collections: ShoppingCollection[];
};
export type ShoppingMutationResult = { revision: number; id?: string };
export type ShoppingCheckResult = {
  revision: number;
  sequence: number;
  outcome: "applied" | "missing";
};
export type ShoppingErrorCode =
  "VALIDATION_ERROR" | "NOT_FOUND" | "STALE" | "SEQUENCE";
export class ShoppingValidationError extends Error {
  constructor(message = "Revisa los datos de la compra.") {
    super(message);
  }
}
export function parseShoppingName(value: unknown): string {
  if (typeof value !== "string" || !value.trim())
    throw new ShoppingValidationError();
  return value.trim();
}
function optionalText(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new ShoppingValidationError();
  return value.trim() || null;
}
export function parseShoppingDetails(input: unknown): ShoppingDetails {
  return parseDetails(input, false);
}

function parseDetails(
  input: unknown,
  allowLegacyQuantity: boolean,
): ShoppingDetails {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new ShoppingValidationError();
  const data = input as Record<string, unknown>;
  if (
    Object.keys(data).some(
      (key) =>
        !["name", "quantity", "measure", "customMeasure", "note"].includes(key),
    )
  )
    throw new ShoppingValidationError();
  const measure = optionalText(data.measure);
  if (
    measure !== null &&
    !SHOPPING_MEASURES.includes(measure as ShoppingMeasure)
  )
    throw new ShoppingValidationError();
  const custom = optionalText(data.customMeasure);
  if (measure === "Otro" && !custom) throw new ShoppingValidationError();
  const quantity = optionalText(data.quantity);
  if (!allowLegacyQuantity && quantity !== null && !/^[0-9]+$/.test(quantity))
    throw new ShoppingValidationError(
      "La cantidad solo puede contener dígitos.",
    );
  return {
    name: parseShoppingName(data.name),
    quantity,
    measure: measure as ShoppingMeasure | null,
    customMeasure: measure === "Otro" ? custom : null,
    note: optionalText(data.note),
  };
}

export function isShoppingSnapshot(value: unknown): value is ShoppingSnapshot {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const snapshot = value as Record<string, unknown>;
  if (
    !Number.isSafeInteger(snapshot.revision) ||
    (snapshot.revision as number) < 0 ||
    !Array.isArray(snapshot.collections)
  )
    return false;
  return snapshot.collections.every((candidate: unknown) => {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate))
      return false;
    const collection = candidate as Record<string, unknown>;
    if (
      typeof collection.id !== "string" ||
      !collection.id ||
      (collection.kind !== "list" && collection.kind !== "template") ||
      typeof collection.name !== "string" ||
      !collection.name.trim() ||
      !Number.isSafeInteger(collection.nameVersion) ||
      (collection.nameVersion as number) < 1 ||
      !Number.isSafeInteger(collection.version) ||
      (collection.version as number) < 1 ||
      !Array.isArray(collection.items)
    )
      return false;
    return collection.items.every((candidate: unknown) => {
      if (
        !candidate ||
        typeof candidate !== "object" ||
        Array.isArray(candidate)
      )
        return false;
      const item = candidate as Record<string, unknown>;
      if (
        typeof item.id !== "string" ||
        !item.id ||
        !Number.isSafeInteger(item.detailVersion) ||
        (item.detailVersion as number) < 1 ||
        (collection.kind === "list"
          ? typeof item.checked !== "boolean"
          : item.checked !== null)
      )
        return false;
      try {
        const parsed = parseDetails(
          {
            name: item.name,
            quantity: item.quantity,
            measure: item.measure,
            customMeasure: item.customMeasure,
            note: item.note,
          },
          true,
        );
        return (
          parsed.name === item.name &&
          parsed.quantity === item.quantity &&
          parsed.measure === item.measure &&
          parsed.customMeasure === item.customMeasure &&
          parsed.note === item.note
        );
      } catch {
        return false;
      }
    });
  });
}
