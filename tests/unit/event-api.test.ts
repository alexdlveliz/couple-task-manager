import { afterEach, expect, it, vi } from "vitest";
import type { User } from "firebase/auth";
import { createApi } from "../../src/client/api";
import { createEventApi } from "../../src/client/event-api";
const user = { getIdToken: () => Promise.resolve("token") } as User;
afterEach(() => vi.restoreAllMocks());
it("accepts matching weak conditional ETags and rejects mismatched 304 responses", async () => {
  vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      new Response(null, { status: 304, headers: { ETag: 'W/"events-r3"' } }),
    )
    .mockResolvedValueOnce(
      new Response(null, { status: 304, headers: { ETag: '"events-r2"' } }),
    );
  const api = createEventApi(createApi(user, () => {}));
  await expect(api.list(3)).resolves.toBeNull();
  await expect(api.list(3)).rejects.toThrow();
});
it("requires a complete snapshot matching the response ETag", async () => {
  vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      Response.json(
        { revision: 1, series: [], exceptions: [], sharedOccurrences: [] },
        { headers: { ETag: 'W/"events-r1"' } },
      ),
    )
    .mockResolvedValueOnce(
      Response.json({ revision: 1 }, { headers: { ETag: '"events-r1"' } }),
    );
  const api = createEventApi(createApi(user, () => {}));
  await expect(api.list()).resolves.toMatchObject({ revision: 1 });
  await expect(api.list()).rejects.toThrow();
});

it("preserves server validation details on failed event creation", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    Response.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Revisa los datos.",
          fields: { title: "Escribe un título.", ignored: 5 },
        },
      },
      { status: 400 },
    ),
  );
  const api = createEventApi(createApi(user, () => {}));
  const input = {
    title: "",
    visibility: "shared" as const,
    startLocal: "2026-12-16T18:00",
    endLocal: "2026-12-16T19:00",
    timeZone: "America/Guatemala",
  };
  await expect(api.create(input)).rejects.toMatchObject({
    status: 400,
    code: "VALIDATION_ERROR",
    fields: { title: "Escribe un título." },
  });
  expect(input.title).toBe("");
});
