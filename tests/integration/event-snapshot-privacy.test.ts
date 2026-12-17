import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { createEvent, readEvents } from "../../src/worker/events-store";
import { parseCreateEvent } from "../../src/shared/event-validation";

describe("event exception snapshot privacy", () => {
  it("suppresses private overrides and reveals only shared overrides of private parents", async () => {
    await env.DB.prepare(
      "INSERT INTO partners VALUES (1,'a','Ana',1),(2,'b','Bea',1)",
    ).run();
    const fields = parseCreateEvent({
      title: "Parent secret",
      visibility: "private",
      startLocal: "2026-12-16T18:00",
      endLocal: "2026-12-16T19:00",
      timeZone: "UTC",
    });
    const privateParent = (await createEvent(env.DB, "a", fields)).event;
    const sharedParent = (
      await createEvent(env.DB, "a", {
        ...fields,
        title: "Public parent",
        visibility: "shared",
      })
    ).event;
    const occurrence = (
      event: typeof privateParent,
      title: string,
      visibility: "private" | "shared",
    ) => ({
      ...event,
      seriesId: event.id,
      originalStart: event.startLocal,
      title,
      visibility,
      recurrence: null,
      dstPolicy: null,
    });
    for (const [event, override] of [
      [privateParent, occurrence(privateParent, "Public occurrence", "shared")],
      [sharedParent, occurrence(sharedParent, "Private occurrence", "private")],
    ] as const) {
      await env.DB.prepare(
        "INSERT INTO event_exceptions VALUES (?,?, 'override', ?,?)",
      )
        .bind(
          event.id,
          event.startLocal,
          JSON.stringify(override),
          override.startInstant,
        )
        .run();
    }
    const snapshot = await readEvents(env.DB, "b");
    expect(snapshot.series.map((event) => event.title)).toEqual([
      "Public parent",
    ]);
    expect(snapshot.exceptions).toEqual([
      {
        seriesId: sharedParent.id,
        originalStart: sharedParent.startLocal,
        type: "suppression",
      },
    ]);
    expect(snapshot.sharedOccurrences.map((event) => event.title)).toEqual([
      "Public occurrence",
    ]);
    expect(JSON.stringify(snapshot)).not.toContain("Parent secret");
    expect(JSON.stringify(snapshot)).not.toContain("Private occurrence");
  });
});
