import {
  bucketTag,
  isBucketCategory,
  isBucketUrl,
  isRecord,
  type BucketDetails,
  type BucketEntry,
} from "../shared/bucket-list";
import { ApiFailure } from "./errors";

const noStore = { "Cache-Control": "no-store" };
const pathPattern =
  /^\/api\/bucket-list(?:\/([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})(\/completion)?)?$/;
const isId = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value);
type EntryRow = Omit<BucketEntry, "links" | "description" | "budget"> & {
  links: string;
  description: string | null;
  budget: string | null;
};
type RevisionRow = { revision: number };

function invalid(message: string): never {
  throw new ApiFailure(400, "VALIDATION_ERROR", message);
}
function missing(): never {
  throw new ApiFailure(
    404,
    "ENTRY_NOT_FOUND",
    "La idea ya no está en la lista.",
  );
}
function optionalText(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string")
    invalid("Revisa los campos de texto de la idea.");
  return value.trim() || undefined;
}
function parseDetails(data: Record<string, unknown>): BucketDetails {
  const title = optionalText(data.title);
  if (!title) invalid("Escribe un título.");
  if (!isBucketCategory(data.category)) invalid("Selecciona una categoría.");
  if (data.links !== undefined && !Array.isArray(data.links))
    invalid("Revisa los enlaces.");
  const links = (data.links ?? []) as unknown[];
  return {
    title,
    category: data.category,
    description: optionalText(data.description),
    budget: optionalText(data.budget),
    links: links.map((link) => {
      if (!isRecord(link)) invalid("Revisa los enlaces.");
      const url = optionalText(link.url);
      if (!isBucketUrl(url))
        invalid("Escribe una dirección HTTP o HTTPS para cada enlace.");
      return {
        url,
        label: optionalText(link.label),
      };
    }),
  };
}

export async function bucketListResponse(
  db: D1Database,
  request: Request,
  path: string,
  readBody: () => Promise<unknown>,
): Promise<Response | undefined> {
  const route = pathPattern.exec(path);
  if (!route) return undefined;
  const [, id, completion] = route;
  const allowed = completion
    ? ["PUT"]
    : id
      ? ["PUT", "DELETE"]
      : ["GET", "POST"];
  if (!allowed.includes(request.method)) {
    throw new ApiFailure(
      405,
      "METHOD_NOT_ALLOWED",
      "Método no permitido.",
      undefined,
      { Allow: allowed.join(", ") },
    );
  }
  const revisionQuery = db.prepare(
    "SELECT revision FROM bucket_list_revision WHERE singleton = 1",
  );
  if (request.method === "GET") {
    const requested = request.headers.get("If-None-Match");
    const [version, result] = await db.batch<RevisionRow | EntryRow>([
      revisionQuery,
      db
        .prepare(
          `SELECT id, title, category, description, budget, links,
        created_at AS createdAt, completed_at AS completedAt
        FROM bucket_list_entries WHERE ? <> (
          SELECT '"bucket-r' || revision || '"' FROM bucket_list_revision WHERE singleton = 1
        )
        ORDER BY completed_at IS NOT NULL, COALESCE(completed_at, created_at) DESC, id DESC`,
        )
        .bind(requested ?? ""),
    ]);
    const { revision } = version.results[0] as RevisionRow;
    const headers = { ...noStore, ETag: bucketTag(revision) };
    if (requested === headers.ETag)
      return new Response(null, { status: 304, headers });
    const entries = (result.results as EntryRow[]).map(
      ({ description, budget, links, ...entry }) => ({
        ...entry,
        description: description ?? undefined,
        budget: budget ?? undefined,
        links: JSON.parse(links) as BucketEntry["links"],
      }),
    );
    return Response.json({ revision, entries }, { headers });
  }

  const now = new Date().toISOString();
  let write: D1PreparedStatement;
  let createId: string | undefined;
  if (request.method === "DELETE") {
    write = db.prepare("DELETE FROM bucket_list_entries WHERE id = ?").bind(id);
  } else {
    const body = await readBody();
    if (!isRecord(body)) invalid("Revisa los datos de la idea.");
    if (completion) {
      if (typeof body.completed !== "boolean")
        invalid("Revisa el estado de la idea.");
      write = db
        .prepare(
          `UPDATE bucket_list_entries SET completed_at = ?
        WHERE id = ? AND (completed_at IS NULL) = ?`,
        )
        .bind(body.completed ? now : null, id, body.completed ? 1 : 0);
    } else {
      const data = parseDetails(body);
      const fields = [
        data.title,
        data.category,
        data.description ?? null,
        data.budget ?? null,
        JSON.stringify(data.links),
      ];
      if (id) {
        write = db
          .prepare(
            `UPDATE bucket_list_entries
          SET title = ?, category = ?, description = ?, budget = ?, links = ?
          WHERE id = ? AND (title IS NOT ? OR category IS NOT ? OR description IS NOT ? OR budget IS NOT ? OR links IS NOT ?)`,
          )
          .bind(...fields, id, ...fields);
      } else {
        if (!isId(body.id)) invalid("No se pudo identificar la idea.");
        createId = body.id;
        write = db
          .prepare(
            `INSERT INTO bucket_list_entries (id, title, category, description, budget, links, created_at)
          SELECT ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM bucket_list_retired_ids WHERE id = ?)
          ON CONFLICT(id) DO NOTHING`,
          )
          .bind(createId, ...fields, now, createId);
      }
    }
  }
  const [mutation, version, existing] = await db.batch<
    RevisionRow | { id: string }
  >([
    write,
    revisionQuery,
    db
      .prepare("SELECT id FROM bucket_list_entries WHERE id = ?")
      .bind(createId ?? id),
  ]);
  const changed = mutation.meta.changes > 0;
  if (
    !changed &&
    !((request.method === "PUT" || createId) && existing.results.length)
  )
    missing();
  return Response.json(
    { revision: (version.results[0] as RevisionRow).revision },
    {
      status: createId && changed ? 201 : 200,
      headers: noStore,
    },
  );
}
