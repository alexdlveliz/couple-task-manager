import {
  isShoppingSnapshot,
  type ShoppingDetails,
  type ShoppingSnapshot,
} from "../shared/shopping";
import { ApiError, type createApi } from "./api";
type Api = ReturnType<typeof createApi>;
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
