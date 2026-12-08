export const BUCKET_CATEGORIES = {
  viajes: "Viajes",
  comida: "Comida",
  lugares: "Lugares",
  planes: "Planes",
  compras: "Compras",
} as const;

export type BucketCategory = keyof typeof BUCKET_CATEGORIES;
export interface BucketLink {
  url: string;
  label?: string;
}
export interface BucketDetails {
  title: string;
  category: BucketCategory;
  description?: string;
  budget?: string;
  links: BucketLink[];
}
export interface BucketEntry extends BucketDetails {
  id: string;
  createdAt: string;
  completedAt: string | null;
}
export interface BucketSnapshot {
  revision: number;
  entries: BucketEntry[];
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
export function isBucketCategory(value: unknown): value is BucketCategory {
  return typeof value === "string" && Object.hasOwn(BUCKET_CATEGORIES, value);
}
export function isBucketUrl(value: unknown): value is string {
  if (typeof value !== "string" || !/^https?:\/\//i.test(value)) return false;
  try {
    return !!new URL(value).hostname;
  } catch {
    return false;
  }
}
export function isBucketSnapshot(value: unknown): value is BucketSnapshot {
  return (
    isRecord(value) &&
    typeof value.revision === "number" &&
    Number.isSafeInteger(value.revision) &&
    value.revision >= 0 &&
    Array.isArray(value.entries) &&
    value.entries.every(
      (entry: unknown) =>
        isRecord(entry) &&
        typeof entry.id === "string" &&
        typeof entry.title === "string" &&
        isBucketCategory(entry.category) &&
        (entry.description === undefined ||
          typeof entry.description === "string") &&
        (entry.budget === undefined || typeof entry.budget === "string") &&
        typeof entry.createdAt === "string" &&
        (entry.completedAt === null || typeof entry.completedAt === "string") &&
        Array.isArray(entry.links) &&
        entry.links.every(
          (link: unknown) =>
            isRecord(link) &&
            isBucketUrl(link.url) &&
            (link.label === undefined || typeof link.label === "string"),
        ),
    )
  );
}
export const bucketTag = (revision: number) => `"bucket-r${String(revision)}"`;
