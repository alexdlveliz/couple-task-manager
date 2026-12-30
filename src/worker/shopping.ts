import {
  parseShoppingDetails,
  parseShoppingName,
  ShoppingValidationError,
  type ShoppingCollection,
  type ShoppingItem,
} from "../shared/shopping";
import { ApiFailure } from "./errors";

type CollectionRow = Omit<ShoppingCollection, "items">;
type ItemRow = Omit<ShoppingItem, "checked"> & {
  collectionId: string;
  checked: number | null;
};
type Group = "list" | "template";

// RFC 4122 v4 identifier generated inside SQLite so set-based copies stay atomic.
const freshUuidSql =
  "(lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-a' || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))))";

export async function shoppingResponse(
  db: D1Database,
  uid: string,
  request: Request,
  path: string,
  readBody: () => Promise<unknown>,
): Promise<Response | undefined> {
  if (
    path.startsWith("/api/shopping/lists") ||
    path.startsWith("/api/shopping/templates")
  )
    return shoppingWrite(db, uid, request, path, readBody);
  if (path !== "/api/shopping" && path !== "/api/shopping/") return undefined;
  if (request.method !== "GET")
    throw new ApiFailure(
      405,
      "METHOD_NOT_ALLOWED",
      "Método no permitido.",
      undefined,
      { Allow: "GET" },
    );
  const requested = request.headers.get("If-None-Match") ?? "";
  const revisionQuery = db.prepare(
    "SELECT revision FROM shopping_revision WHERE singleton = 1",
  );
  const revision = await revisionQuery.first<{ revision: number }>();
  const tag = `"shopping-r${String(revision?.revision ?? 0)}"`;
  const headers = { "Cache-Control": "private, no-store", ETag: tag };
  if (requested === tag) return new Response(null, { status: 304, headers });
  const [version, collections, items] = await db.batch([
    revisionQuery,
    db.prepare(
      "SELECT id, kind, name, name_version AS nameVersion, version FROM shopping_collections ORDER BY id",
    ),
    db.prepare(
      "SELECT id, collection_id AS collectionId, name, quantity, measure, custom_measure AS customMeasure, note, checked, detail_version AS detailVersion FROM shopping_items ORDER BY id",
    ),
  ]);
  const current = (version.results[0] as { revision: number }).revision;
  const data = (collections.results as CollectionRow[]).map((collection) => ({
    ...collection,
    items: (items.results as ItemRow[])
      .filter((item) => item.collectionId === collection.id)
      .map((item) => ({
        id: item.id,
        name: item.name,
        quantity: item.quantity,
        measure: item.measure,
        customMeasure: item.customMeasure,
        note: item.note,
        detailVersion: item.detailVersion,
        checked: item.checked === null ? null : item.checked === 1,
      })),
  }));
  return Response.json(
    { revision: current, collections: data },
    { headers: { ...headers, ETag: `"shopping-r${String(current)}"` } },
  );
}

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
function invalid(): never {
  throw new ApiFailure(
    400,
    "VALIDATION_ERROR",
    "Revisa los datos de la compra.",
  );
}
function missing(): never {
  throw new ApiFailure(
    404,
    "NOT_FOUND",
    "La lista, la plantilla o el producto ya no existe.",
  );
}
function conflict(code = "STALE"): never {
  throw new ApiFailure(
    409,
    code,
    "Los datos cambiaron. Revisa la versión guardada.",
  );
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}
function fields(value: Record<string, unknown>, allowed: string[]) {
  if (Object.keys(value).some((key) => !allowed.includes(key))) invalid();
}
async function rejectBody(request: Request) {
  const reader = request.body?.getReader();
  if (reader) {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.length) {
        await reader.cancel();
        invalid();
      }
    }
  }
}
function quotedVersion(request: Request): number {
  const match = /^"([1-9][0-9]*)"$/.exec(request.headers.get("If-Match") ?? "");
  if (!match) invalid();
  return Number(match[1]);
}
async function shoppingWrite(
  db: D1Database,
  uid: string,
  request: Request,
  path: string,
  readBody: () => Promise<unknown>,
): Promise<Response> {
  const route =
    /^\/api\/shopping\/(lists|templates)(?:\/([0-9a-f-]+)(?:\/items(?:\/([0-9a-f-]+)(\/checked)?)?|\/finish)?)?$/i.exec(
      path,
    );
  if (
    !route ||
    (route[2] && !uuid.test(route[2])) ||
    (route[3] && !uuid.test(route[3]))
  )
    missing();
  const [, segment, collectionId, itemId, checkedPath] = route;
  const group: Group = segment === "lists" ? "list" : "template";
  const opposite: Group = group === "list" ? "template" : "list";
  const revision = db.prepare(
    "SELECT revision FROM shopping_revision WHERE singleton=1",
  );
  const headers = { "Cache-Control": "private, no-store" };
  const finish = async (
    write: D1PreparedStatement,
    id?: string,
    guarded = false,
  ) => {
    const [result, rev] = await db.batch([write, revision]);
    if (!result.meta.changes) {
      if (guarded) {
        const existing = itemId
          ? await db
              .prepare(
                "SELECT i.id FROM shopping_items i JOIN shopping_collections c ON c.id=i.collection_id WHERE i.id=? AND c.id=? AND c.kind=?",
              )
              .bind(itemId, collectionId, group)
              .first()
          : await db
              .prepare(
                "SELECT id FROM shopping_collections WHERE id=? AND kind=?",
              )
              .bind(collectionId, group)
              .first();
        if (existing) conflict();
      }
      missing();
    }
    return Response.json(
      {
        ...(id ? { id } : {}),
        revision: (rev.results[0] as { revision: number }).revision,
      },
      { status: id ? 201 : 200, headers },
    );
  };
  if (request.method === "POST" && !collectionId) {
    const data = object(await readBody());
    let name: string;
    try {
      name = parseShoppingName(data.name);
    } catch {
      invalid();
    }
    const sourceId = data.sourceId;
    const sourceVersion = data.sourceVersion;
    if (sourceId !== undefined || sourceVersion !== undefined) {
      fields(data, ["name", "sourceId", "sourceVersion"]);
      if (
        typeof sourceId !== "string" ||
        !uuid.test(sourceId) ||
        !Number.isSafeInteger(sourceVersion) ||
        (sourceVersion as number) < 1
      )
        invalid();
      const id = crypto.randomUUID();
      const [inserted, , , rev] = await db.batch([
        db
          .prepare(
            "INSERT INTO shopping_collections (id,kind,name) SELECT ?,?,? WHERE EXISTS (SELECT 1 FROM shopping_collections WHERE id=? AND kind=? AND version=?)",
          )
          .bind(id, group, name, sourceId, opposite, sourceVersion),
        db
          .prepare(
            `INSERT INTO shopping_items (id,collection_id,name,quantity,measure,custom_measure,note,checked) SELECT ${freshUuidSql},?,i.name,i.quantity,i.measure,i.custom_measure,i.note,? FROM shopping_items i WHERE i.collection_id=? AND EXISTS (SELECT 1 FROM shopping_collections WHERE id=? AND kind=? AND version=?)`,
          )
          .bind(
            id,
            group === "list" ? 0 : null,
            sourceId,
            sourceId,
            opposite,
            sourceVersion,
          ),
        db
          .prepare(
            "UPDATE shopping_collections SET version=1, name_version=1 WHERE id=?",
          )
          .bind(id),
        revision,
      ]);
      if (!inserted.meta.changes) {
        const source = await db
          .prepare("SELECT id FROM shopping_collections WHERE id=? AND kind=?")
          .bind(sourceId, opposite)
          .first();
        if (source) conflict();
        missing();
      }
      return Response.json(
        {
          id,
          revision: (rev.results[0] as { revision: number }).revision,
        },
        { status: 201, headers },
      );
    }
    fields(data, ["name"]);
    const id = crypto.randomUUID();
    return finish(
      db
        .prepare(
          "INSERT INTO shopping_collections (id,kind,name) VALUES (?,?,?)",
        )
        .bind(id, group, name),
      id,
    );
  }
  if (!collectionId) missing();
  if (path.endsWith("/finish")) {
    if (group !== "list" || request.method !== "POST") missing();
    const data = object(await readBody());
    fields(data, ["version", "confirmIncomplete"]);
    if (
      !Number.isSafeInteger(data.version) ||
      (data.version as number) < 1 ||
      typeof data.confirmIncomplete !== "boolean"
    )
      invalid();
    const [deleted, rev] = await db.batch([
      db
        .prepare(
          "DELETE FROM shopping_collections WHERE id=? AND kind='list' AND version=? AND (?=1 OR NOT EXISTS (SELECT 1 FROM shopping_items WHERE collection_id=? AND checked=0))",
        )
        .bind(
          collectionId,
          data.version,
          data.confirmIncomplete ? 1 : 0,
          collectionId,
        ),
      revision,
    ]);
    if (!deleted.meta.changes) {
      const current = await db
        .prepare(
          "SELECT version FROM shopping_collections WHERE id=? AND kind='list'",
        )
        .bind(collectionId)
        .first<{ version: number }>();
      if (!current) missing();
      if (current.version !== data.version) conflict();
      conflict("INCOMPLETE");
    }
    return Response.json(
      { revision: (rev.results[0] as { revision: number }).revision },
      { headers },
    );
  }
  if (request.method === "PATCH" && !itemId && !path.endsWith("/items")) {
    const data = object(await readBody());
    fields(data, ["name", "nameVersion"]);
    let name: string;
    try {
      name = parseShoppingName(data.name);
    } catch {
      invalid();
    }
    if (
      !Number.isSafeInteger(data.nameVersion) ||
      (data.nameVersion as number) < 1
    )
      invalid();
    return finish(
      db
        .prepare(
          "UPDATE shopping_collections SET name=?, name_version=name_version+1, version=version+1 WHERE id=? AND kind=? AND name_version=?",
        )
        .bind(name, collectionId, group, data.nameVersion),
      undefined,
      true,
    );
  }
  if (request.method === "DELETE" && !itemId && group === "template") {
    await rejectBody(request);
    return finish(
      db
        .prepare(
          "DELETE FROM shopping_collections WHERE id=? AND kind='template' AND version=?",
        )
        .bind(collectionId, quotedVersion(request)),
      undefined,
      true,
    );
  }
  if (checkedPath && itemId && group === "template") missing();
  if (checkedPath && itemId && request.method === "PUT") {
    const data = object(await readBody());
    fields(data, ["checked", "streamId", "sequence"]);
    if (
      typeof data.checked !== "boolean" ||
      typeof data.streamId !== "string" ||
      !uuid.test(data.streamId) ||
      !Number.isSafeInteger(data.sequence) ||
      (data.sequence as number) < 1
    )
      invalid();
    const sequence = data.sequence as number;
    const [initial, update, cursor, rev] = await db.batch([
      db
        .prepare(
          "INSERT INTO shopping_streams (partner_uid,stream_id) VALUES (?,?) ON CONFLICT DO NOTHING",
        )
        .bind(uid, data.streamId),
      db
        .prepare(
          `UPDATE shopping_items SET checked=? WHERE id=? AND collection_id=? AND checked IS NOT ? AND EXISTS (SELECT 1 FROM shopping_collections WHERE id=? AND kind='list') AND EXISTS (SELECT 1 FROM shopping_streams WHERE partner_uid=? AND stream_id=? AND last_sequence=?)`,
        )
        .bind(
          data.checked ? 1 : 0,
          itemId,
          collectionId,
          data.checked ? 1 : 0,
          collectionId,
          uid,
          data.streamId,
          sequence - 1,
        ),
      db
        .prepare(
          `UPDATE shopping_streams SET last_sequence=?, last_outcome=CASE WHEN EXISTS (SELECT 1 FROM shopping_items i JOIN shopping_collections c ON c.id=i.collection_id WHERE i.id=? AND i.collection_id=? AND c.kind='list') THEN 'applied' ELSE 'missing' END WHERE partner_uid=? AND stream_id=? AND last_sequence=? RETURNING last_sequence AS lastSequence,last_outcome AS lastOutcome`,
        )
        .bind(sequence, itemId, collectionId, uid, data.streamId, sequence - 1),
      revision,
    ]);
    void initial;
    void update;
    let outcome = cursor.results[0] as
      { lastSequence: number; lastOutcome: string } | undefined;
    if (!outcome)
      outcome =
        (await db
          .prepare(
            "SELECT last_sequence AS lastSequence,last_outcome AS lastOutcome FROM shopping_streams WHERE partner_uid=? AND stream_id=?",
          )
          .bind(uid, data.streamId)
          .first<{ lastSequence: number; lastOutcome: string }>()) ?? undefined;
    if (!outcome || outcome.lastSequence !== sequence) conflict("SEQUENCE");
    return Response.json(
      {
        sequence,
        revision: (rev.results[0] as { revision: number }).revision,
        outcome: outcome.lastOutcome,
      },
      { headers },
    );
  }
  if (itemId && !checkedPath && request.method === "DELETE") {
    await rejectBody(request);
    return finish(
      db
        .prepare(
          "DELETE FROM shopping_items WHERE id=? AND collection_id=? AND detail_version=? AND EXISTS (SELECT 1 FROM shopping_collections WHERE id=? AND kind=?)",
        )
        .bind(
          itemId,
          collectionId,
          quotedVersion(request),
          collectionId,
          group,
        ),
      undefined,
      true,
    );
  }
  if (
    (request.method === "POST" && !itemId && path.endsWith("/items")) ||
    (request.method === "PATCH" && itemId && !checkedPath)
  ) {
    const data = object(await readBody());
    const version = data.detailVersion;
    if (itemId) delete data.detailVersion;
    let details;
    try {
      details = parseShoppingDetails(data);
    } catch (error) {
      if (error instanceof ShoppingValidationError) invalid();
      throw error;
    }
    const values = [
      details.name,
      details.quantity,
      details.measure,
      details.customMeasure,
      details.note,
    ];
    if (!itemId) {
      const id = crypto.randomUUID();
      return finish(
        db
          .prepare(
            "INSERT INTO shopping_items (id,collection_id,name,quantity,measure,custom_measure,note,checked) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM shopping_collections WHERE id=? AND kind=?)",
          )
          .bind(
            id,
            collectionId,
            ...values,
            group === "list" ? 0 : null,
            collectionId,
            group,
          ),
        id,
      );
    }
    if (!Number.isSafeInteger(version) || (version as number) < 1) invalid();
    return finish(
      db
        .prepare(
          "UPDATE shopping_items SET name=?,quantity=?,measure=?,custom_measure=?,note=?,detail_version=detail_version+1 WHERE id=? AND collection_id=? AND detail_version=? AND EXISTS (SELECT 1 FROM shopping_collections WHERE id=? AND kind=?)",
        )
        .bind(...values, itemId, collectionId, version, collectionId, group),
      undefined,
      true,
    );
  }
  throw new ApiFailure(405, "METHOD_NOT_ALLOWED", "Método no permitido.");
}
