import { parseCreateEvent } from "../shared/event-validation";
import { ApiFailure } from "./errors";
import { createEvent, readEvents } from "./events-store";
import { mutateOccurrence, mutateSeries } from "./event-mutations";

export async function eventsResponse(
  db: D1Database,
  uid: string,
  request: Request,
  path: string,
  readBody: () => Promise<unknown>,
): Promise<Response | undefined> {
  const occurrenceMatch = /^\/api\/events\/([^/]+)\/occurrences\/([^/]+)$/.exec(
    path,
  );
  if (
    occurrenceMatch &&
    (request.method === "PATCH" || request.method === "DELETE")
  ) {
    let id: string;
    let original: string;
    try {
      id = decodeURIComponent(occurrenceMatch[1]);
      original = decodeURIComponent(occurrenceMatch[2]);
    } catch {
      throw new ApiFailure(404, "EVENT_NOT_FOUND", "No se encontró el evento.");
    }
    const revision = await mutateOccurrence(
      db,
      uid,
      id,
      original,
      request.method,
      await readBody(),
    );
    return Response.json(
      { revision },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  const seriesMatch = /^\/api\/events\/([^/]+)$/.exec(path);
  if (
    seriesMatch &&
    (request.method === "PATCH" || request.method === "DELETE")
  ) {
    let id: string;
    try {
      id = decodeURIComponent(seriesMatch[1]);
    } catch {
      throw new ApiFailure(404, "EVENT_NOT_FOUND", "No se encontró el evento.");
    }
    const revision = await mutateSeries(
      db,
      uid,
      id,
      request.method,
      await readBody(),
    );
    return Response.json(
      { revision },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  if (path !== "/api/events") return undefined;
  if (request.method !== "GET" && request.method !== "POST")
    throw new ApiFailure(
      405,
      "METHOD_NOT_ALLOWED",
      "Método no permitido.",
      undefined,
      { Allow: "GET, POST" },
    );
  if (request.method === "POST")
    return Response.json(
      await createEvent(db, uid, parseCreateEvent(await readBody())),
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  const snapshot = await readEvents(db, uid);
  const tag = `"events-r${String(snapshot.revision)}"`;
  const headers = { "Cache-Control": "no-store", ETag: tag };
  if (request.headers.get("If-None-Match") === tag)
    return new Response(null, { status: 304, headers });
  return Response.json(snapshot, { headers });
}
