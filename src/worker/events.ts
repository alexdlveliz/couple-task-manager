import { parseCreateEvent } from "../shared/event-validation";
import { ApiFailure } from "./errors";
import { createEvent, readEvents } from "./events-store";

export async function eventsResponse(
  db: D1Database,
  uid: string,
  request: Request,
  path: string,
  readBody: () => Promise<unknown>,
): Promise<Response | undefined> {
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
