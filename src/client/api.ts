import {
  bucketTag,
  isBucketSnapshot,
  type BucketDetails,
  type BucketSnapshot,
} from "../shared/bucket-list";
import type { User } from "firebase/auth";
import {
  STATUSES,
  type BoardSnapshot,
  type CreateTask,
  type Partner,
  type ReplaceTask,
  type SaveResult,
  type Task,
} from "../shared/contracts";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public fields: Record<string, string> = {},
    public code?: string,
  ) {
    super(message);
  }
}
const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const isRevision = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 0;
const matchesBoardTag = (tag: string | null, revision: number): boolean => {
  const expected = `"board-r${String(revision)}"`;
  return tag === expected || tag === `W/${expected}`;
};
const matchesBucketTag = (tag: string | null, revision: number): boolean => {
  const expected = bucketTag(revision);
  return tag === expected || tag === `W/${expected}`;
};
function isTask(value: unknown): value is Task {
  return (
    isObject(value) &&
    (value.visibility === "shared" || value.visibility === "private") &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    typeof value.assigneeUid === "string" &&
    typeof value.status === "string" &&
    STATUSES.includes(value.status as Task["status"]) &&
    (value.deadline === null || typeof value.deadline === "string") &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string"
  );
}
function isBoard(value: unknown): value is BoardSnapshot {
  return (
    isObject(value) &&
    isRevision(value.revision) &&
    Array.isArray(value.tasks) &&
    value.tasks.every(isTask)
  );
}
function isSave(value: unknown): value is SaveResult {
  return isObject(value) && isRevision(value.revision) && isTask(value.task);
}
function isPartners(value: unknown): value is { partners: Partner[] } {
  return (
    isObject(value) &&
    Array.isArray(value.partners) &&
    value.partners.every(
      (partner) =>
        isObject(partner) &&
        typeof partner.uid === "string" &&
        typeof partner.displayName === "string",
    )
  );
}
function invalid(): never {
  throw new ApiError(
    0,
    "No se pudo actualizar. Los datos pueden estar desactualizados.",
  );
}
export function createApi(
  user: User,
  onRejected: (status: number) => void,
  sessionSignal?: AbortSignal,
) {
  async function call(
    path: string,
    init: RequestInit = {},
  ): Promise<{ data: unknown; response: Response }> {
    const controller = new AbortController();
    const abort = () => {
      controller.abort();
    };
    if (sessionSignal?.aborted) abort();
    else sessionSignal?.addEventListener("abort", abort, { once: true });
    const cancelled = new Promise<never>((_, reject) => {
      if (controller.signal.aborted) reject(new Error("Cancelled"));
      else
        controller.signal.addEventListener(
          "abort",
          () => {
            reject(new Error("Cancelled"));
          },
          { once: true },
        );
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error("Timed out"));
      }, 10_000);
    });
    try {
      const token = await Promise.race([user.getIdToken(), timeout, cancelled]);
      const headers = new Headers(init.headers);
      headers.set("Authorization", `Bearer ${token}`);
      if (init.body) headers.set("Content-Type", "application/json");
      const response = await Promise.race([
        fetch(path, {
          ...init,
          headers,
          signal: controller.signal,
          cache: "no-store",
        }),
        timeout,
        cancelled,
      ]);
      if (response.status === 401 || response.status === 403)
        onRejected(response.status);
      if (response.status === 304 || response.status === 204)
        return { data: null, response };
      let body: unknown;
      try {
        body = await Promise.race([response.json(), timeout, cancelled]);
      } catch {
        throw new ApiError(
          response.status,
          "No se pudo actualizar. Los datos pueden estar desactualizados.",
        );
      }
      if (!response.ok) {
        const details =
          isObject(body) && isObject(body.error) ? body.error : {};
        const message = details.message;
        const fields = isObject(details.fields)
          ? Object.fromEntries(
              Object.entries(details.fields).filter(
                (entry): entry is [string, string] =>
                  typeof entry[1] === "string",
              ),
            )
          : {};
        throw new ApiError(
          response.status,
          typeof message === "string"
            ? message
            : "No se pudo completar la operación.",
          fields,
          typeof details.code === "string" ? details.code : undefined,
        );
      }
      return { data: body, response };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        0,
        "No se pudo actualizar. Los datos pueden estar desactualizados.",
      );
    } finally {
      clearTimeout(timer);
      sessionSignal?.removeEventListener("abort", abort);
    }
  }
  async function bucketMutation(path: string, method: string, body?: unknown) {
    const { data } = await call(`/api/bucket-list${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!isObject(data) || !isRevision(data.revision)) return invalid();
    return data.revision;
  }
  return {
    eventRequest: call,
    async bucket(revision?: number): Promise<BucketSnapshot | null> {
      const { data, response } = await call("/api/bucket-list", {
        headers:
          revision === undefined
            ? {}
            : { "If-None-Match": bucketTag(revision) },
      });
      const tag = response.headers.get("ETag");
      if (
        response.status === 304 &&
        revision !== undefined &&
        matchesBucketTag(tag, revision)
      )
        return null;
      if (!isBucketSnapshot(data) || !matchesBucketTag(tag, data.revision))
        return invalid();
      return data;
    },
    createIdea(id: string, details: BucketDetails) {
      return bucketMutation("", "POST", { ...details, id });
    },
    editIdea(id: string, details: BucketDetails) {
      return bucketMutation(`/${encodeURIComponent(id)}`, "PUT", details);
    },
    completeIdea(id: string, completed: boolean) {
      return bucketMutation(`/${encodeURIComponent(id)}/completion`, "PUT", {
        completed,
      });
    },
    deleteIdea(id: string) {
      return bucketMutation(`/${encodeURIComponent(id)}`, "DELETE");
    },
    async notificationConfig() {
      const { data } = await call("/api/notifications/config");
      if (
        !isObject(data) ||
        typeof data.available !== "boolean" ||
        !(data.publicKey === null || typeof data.publicKey === "string") ||
        !(data.problem === null || typeof data.problem === "string")
      )
        return invalid();
      return {
        available: data.available,
        publicKey: data.publicKey,
        problem: data.problem,
      };
    },
    async registerNotification(subscription: PushSubscriptionJSON) {
      const { data } = await call("/api/notifications/subscriptions", {
        method: "POST",
        body: JSON.stringify(subscription),
      });
      if (
        !isObject(data) ||
        typeof data.id !== "string" ||
        data.active !== true
      )
        return invalid();
      return { id: data.id };
    },
    async notificationStatus(id: string) {
      const { data } = await call(
        `/api/notifications/subscriptions/${encodeURIComponent(id)}`,
      );
      if (
        !isObject(data) ||
        typeof data.id !== "string" ||
        typeof data.active !== "boolean" ||
        !(data.lastOutcome === null || typeof data.lastOutcome === "string")
      )
        return invalid();
      return {
        id: data.id,
        active: data.active,
        lastOutcome: data.lastOutcome,
      };
    },
    async removeNotification(id: string) {
      await call(`/api/notifications/subscriptions/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
    },
    async partners(): Promise<Partner[]> {
      const { data } = await call("/api/partners");
      if (!isPartners(data)) return invalid();
      return data.partners;
    },
    async board(revision?: number): Promise<BoardSnapshot | null> {
      const headers: Record<string, string> =
        revision === undefined
          ? {}
          : { "If-None-Match": `"board-r${String(revision)}"` };
      const { data, response } = await call("/api/tasks", { headers });
      if (data === null) {
        if (
          revision === undefined ||
          !matchesBoardTag(response.headers.get("ETag"), revision)
        )
          return invalid();
        return null;
      }
      if (
        !isBoard(data) ||
        !matchesBoardTag(response.headers.get("ETag"), data.revision)
      )
        return invalid();
      return data;
    },
    async create(data: CreateTask): Promise<SaveResult> {
      const result = (
        await call("/api/tasks", {
          method: "POST",
          body: JSON.stringify(data),
        })
      ).data;
      if (!isSave(result)) return invalid();
      return result;
    },
    async replace(id: string, data: ReplaceTask): Promise<SaveResult> {
      const result = (
        await call(`/api/tasks/${encodeURIComponent(id)}`, {
          method: "PUT",
          body: JSON.stringify({
            title: data.title,
            assigneeUid: data.assigneeUid,
            status: data.status,
            deadline: data.deadline,
          }),
        })
      ).data;
      if (!isSave(result)) return invalid();
      return result;
    },
    async complete(
      id: string,
      status: "todo" | "completed" = "completed",
    ): Promise<SaveResult> {
      const { data } = await call(`/api/tasks/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      if (!isSave(data)) return invalid();
      return data;
    },
    async remove(id: string): Promise<{ revision: number }> {
      const { data } = await call(`/api/tasks/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!isObject(data) || !isRevision(data.revision)) return invalid();
      return { revision: data.revision };
    },
  };
}
