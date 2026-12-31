import {
  isShoppingSnapshot,
  type ShoppingDetails,
  type ShoppingSnapshot,
} from "../shared/shopping";
import { ApiError, type createApi } from "./api";
type Api = ReturnType<typeof createApi>;
export type FinishResult =
  | { kind: "finished"; revision: number }
  | { kind: "stale" | "incomplete" | "missing" };
export function createShoppingApi(api: Api) {
  const request = api.eventRequest;
  async function mutation(
    path: string,
    method: string,
    body?: unknown,
    headers?: HeadersInit,
  ) {
    const { data } = await request(`/api/shopping${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (
      !data ||
      typeof data !== "object" ||
      !("revision" in data) ||
      !Number.isSafeInteger(data.revision) ||
      (data.revision as number) < 0
    )
      throw new ApiError(0, "No se pudo actualizar la lista.");
    return data as {
      revision: number;
      id?: string;
      sequence?: number;
      outcome?: string;
    };
  }
  return {
    async read(revision?: number): Promise<ShoppingSnapshot | null> {
      const { data, response } = await request("/api/shopping", {
        headers:
          revision === undefined
            ? {}
            : { "If-None-Match": `"shopping-r${String(revision)}"` },
      });
      if (
        response.status === 304 &&
        revision !== undefined &&
        response.headers.get("ETag") === `"shopping-r${String(revision)}"`
      )
        return null;
      if (
        !isShoppingSnapshot(data) ||
        response.headers.get("ETag") !== `"shopping-r${String(data.revision)}"`
      )
        throw new ApiError(0, "No se pudo actualizar la lista.");
      return data;
    },
    createList: (name: string) => mutation("/lists", "POST", { name }),
    createListFromTemplate: (
      name: string,
      sourceId: string,
      sourceVersion: number,
    ) => mutation("/lists", "POST", { name, sourceId, sourceVersion }),
    createTemplate: (name: string) => mutation("/templates", "POST", { name }),
    createTemplateFromList: (
      name: string,
      sourceId: string,
      sourceVersion: number,
    ) => mutation("/templates", "POST", { name, sourceId, sourceVersion }),
    renameTemplate: (id: string, name: string, nameVersion: number) =>
      mutation(`/templates/${id}`, "PATCH", { name, nameVersion }),
    addTemplateItem: (id: string, details: ShoppingDetails) =>
      mutation(`/templates/${id}/items`, "POST", details),
    editTemplateItem: (
      id: string,
      itemId: string,
      details: ShoppingDetails,
      detailVersion: number,
    ) =>
      mutation(`/templates/${id}/items/${itemId}`, "PATCH", {
        ...details,
        detailVersion,
      }),
    deleteTemplateItem: (id: string, itemId: string, detailVersion: number) =>
      mutation(`/templates/${id}/items/${itemId}`, "DELETE", undefined, {
        "If-Match": `"${String(detailVersion)}"`,
      }),
    deleteTemplate: (id: string, version: number) =>
      mutation(`/templates/${id}`, "DELETE", undefined, {
        "If-Match": `"${String(version)}"`,
      }),
    finishList: async (
      id: string,
      version: number,
      confirmIncomplete: boolean,
    ): Promise<FinishResult> => {
      try {
        const result = await mutation(`/lists/${id}/finish`, "POST", {
          version,
          confirmIncomplete,
        });
        return { kind: "finished", revision: result.revision };
      } catch (error) {
        if (error instanceof ApiError) {
          if (error.status === 404) return { kind: "missing" };
          if (error.status === 409 && error.code === "STALE")
            return { kind: "stale" };
          if (error.status === 409 && error.code === "INCOMPLETE")
            return { kind: "incomplete" };
        }
        throw error;
      }
    },
    renameList: (id: string, name: string, nameVersion: number) =>
      mutation(`/lists/${id}`, "PATCH", { name, nameVersion }),
    addItem: (id: string, details: ShoppingDetails) =>
      mutation(`/lists/${id}/items`, "POST", details),
    editItem: (
      id: string,
      itemId: string,
      details: ShoppingDetails,
      detailVersion: number,
    ) =>
      mutation(`/lists/${id}/items/${itemId}`, "PATCH", {
        ...details,
        detailVersion,
      }),
    deleteItem: (id: string, itemId: string, detailVersion: number) =>
      mutation(`/lists/${id}/items/${itemId}`, "DELETE", undefined, {
        "If-Match": `"${String(detailVersion)}"`,
      }),
    checkItem: async (
      id: string,
      itemId: string,
      checked: boolean,
      streamId: string,
      sequence: number,
    ) => {
      const result = await mutation(
        `/lists/${id}/items/${itemId}/checked`,
        "PUT",
        {
          checked,
          streamId,
          sequence,
        },
      );
      const isOutcome = (value: unknown): value is "applied" | "missing" =>
        value === "applied" || value === "missing";
      const outcome = result.outcome;
      if (result.sequence !== sequence || !isOutcome(outcome))
        throw new ApiError(0, "No se pudo confirmar el cambio.");
      return { ...result, outcome };
    },
  };
}
