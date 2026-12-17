import { BucketList } from "./BucketList";
import { CalendarDays, ClipboardList, Heart } from "lucide-react";
import { EventsCalendar } from "./EventsCalendar";
import { createEventApi } from "./event-api";
import { useEventSync } from "./event-sync";
import { NotificationSettings } from "./NotificationSettings";
import { cleanupNotifications } from "./notifications";
import { useEffect, useRef, useState } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { auth, authReady, updateAuthGeneration } from "./auth";
import { createApi } from "./api";
import { Board } from "./Board";
import { RefreshCoordinator } from "./sync";
import { SignIn } from "./SignIn";
import {
  activateSnapshot,
  currentGeneration,
  readSnapshot,
  writeSnapshot,
  type StoredSnapshot,
} from "./snapshot-store";
import {
  invalidatePrivateData,
  listenForInvalidation,
  restorationAllowed,
} from "./session-invalidation";
import { TaskForm } from "./TaskForm";
import { useBucketSync } from "./bucket-sync";
import type {
  BoardSnapshot,
  CreateTask,
  Partner,
  ReplaceTask,
  Task,
} from "../shared/contracts";

type Editor = { task?: Task } | null;
function EventsArea({
  uid,
  api,
  online,
}: {
  uid: string;
  api: ReturnType<typeof createApi>;
  online: boolean;
}) {
  const { snapshot, state, storageFailed, refresh } = useEventSync(uid, api);
  return (
    <>
      {storageFailed && (
        <p role="alert">
          No se pudieron guardar los eventos en este dispositivo. La consulta
          sin conexión puede no estar disponible.
        </p>
      )}
      <EventsCalendar
        snapshot={snapshot}
        state={state}
        online={online}
        onCreate={async (input) => {
          if (!online || !navigator.onLine || state !== "fresh")
            throw new Error(
              "Conéctate y actualiza el calendario antes de guardar.",
            );
          const revision = await createEventApi(api).create(input);
          await refresh(revision);
        }}
        onMutate={async (id, version, fields, originalStart) => {
          if (!online || !navigator.onLine || state !== "fresh")
            throw new Error(
              "Conéctate y actualiza el calendario antes de guardar.",
            );
          const revision = await createEventApi(api).mutate(
            id,
            version,
            fields,
            originalStart,
          );
          await refresh(revision);
        }}
        onRetry={() => {
          void refresh();
        }}
        onNotifications={() =>
          document
            .querySelector<HTMLButtonElement>(".notification-bell")
            ?.click()
        }
      />
    </>
  );
}
function WishSummary({
  uid,
  api,
  online,
  onOpen,
}: {
  uid: string;
  api: ReturnType<typeof createApi>;
  online: boolean;
  onOpen: () => void;
}) {
  const { snapshot, state } = useBucketSync(uid, api);
  const pending = snapshot?.entries.filter(
    (entry) => !entry.completedAt,
  ).length;
  return (
    <aside className="wish-summary" aria-labelledby="wish-summary-title">
      <h2 id="wish-summary-title">Lista de deseos</h2>
      <p>
        {pending === undefined
          ? !online
            ? "Conéctate para cargar el resumen de ideas."
            : state === "loading"
              ? "Cargando ideas…"
              : "No se pudo cargar el resumen de ideas."
          : `${String(pending)} ${pending === 1 ? "idea pendiente" : "ideas pendientes"}.`}
      </p>
      {snapshot && (!online || state !== "fresh") && (
        <p>Los datos pueden estar desactualizados.</p>
      )}
      <button type="button" className="text-button" onClick={onOpen}>
        Ver ideas
      </button>
    </aside>
  );
}
function focusableCandidate(id: string): HTMLElement | null {
  const element = document.getElementById(id);
  if (!(element instanceof HTMLElement) || !element.isConnected) return null;
  if (element.hasAttribute("disabled") || element.matches(":disabled"))
    return null;
  if (element.getClientRects().length === 0) return null;
  if (getComputedStyle(element).visibility === "hidden") return null;
  return element;
}
export function App() {
  const [user, setUser] = useState<User | null | undefined>();
  const [headerDate, setHeaderDate] = useState(() => new Date());
  useEffect(() => {
    let timer: number;
    const update = () => {
      const now = new Date();
      setHeaderDate(now);
      const midnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
      );
      window.clearTimeout(timer);
      timer = window.setTimeout(
        update,
        Math.min(midnight.getTime() - now.getTime() + 50, 60000),
      );
    };
    update();
    window.addEventListener("focus", update);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", update);
    };
  }, []);
  const [area, setArea] = useState<"board" | "bucket" | "events">("board");
  const activeApi = useRef<ReturnType<typeof createApi> | null>(null);
  const [bucketApi, setBucketApi] = useState<ReturnType<
    typeof createApi
  > | null>(null);
  const [board, setBoard] = useState<BoardSnapshot | null>(null);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [editor, setEditor] = useState<Editor>(null);
  const editFocus = useRef<string[] | null>(null);
  const [notice, setNotice] = useState("Cargando tareas…");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [reconciling, setReconciling] = useState(false);
  useEffect(() => {
    if (editor || busy || reconciling || !editFocus.current) return;
    const candidates = editFocus.current;
    editFocus.current = null;
    const target = candidates
      .map(focusableCandidate)
      .find((element): element is HTMLElement => element !== null);
    (target ?? document.getElementById("board-heading"))?.focus();
  }, [editor, busy, reconciling, board]);
  const [rejection, setRejection] = useState("");
  const [storageError, setStorageError] = useState("");
  const [lastSync, setLastSync] = useState("");
  const previousUid = useRef<string | null>(null);
  const previousUser = useRef<User | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const onlineRef = useRef(navigator.onLine);
  const coordinator = useRef<RefreshCoordinator | null>(null);
  const requestController = useRef<AbortController | null>(null);
  const session = useRef(0);
  useEffect(() => {
    let unsubscribe = () => {};
    let active = true;
    void authReady.then(() => {
      if (active)
        unsubscribe = onAuthStateChanged(auth, (next) => {
          const oldUid = previousUid.current;
          const oldUser = previousUser.current;
          previousUser.current = next;
          if (oldUid && oldUid !== next?.uid)
            void cleanupNotifications(oldUser).catch(() => {});
          previousUid.current = next?.uid ?? null;
          if (oldUid && oldUid !== next?.uid)
            void invalidatePrivateData(oldUid).catch(() => {
              setStorageError(
                "No se pudieron borrar los datos locales. No se mostrará la copia guardada.",
              );
            });
          updateAuthGeneration(next);
          session.current++;
          coordinator.current?.stop();
          requestController.current?.abort();
          activeApi.current = null;
          setBucketApi(null);
          setArea("board");
          setBoard(null);
          setPartners([]);
          setEditor(null);
          editFocus.current = null;
          setSaved("");
          setLastSync("");
          setBusy(false);
          setReconciling(false);
          if (next) setRejection("");
          setUser(next);
        });
    });
    const unlisten = listenForInvalidation((uid) => {
      if (previousUid.current === uid) {
        session.current++;
        coordinator.current?.stop();
        requestController.current?.abort();
        activeApi.current = null;
        setBucketApi(null);
        setArea("board");
        setBoard(null);
        setPartners([]);
        setEditor(null);
        editFocus.current = null;
        void invalidatePrivateData(uid, false).catch(() => {
          setStorageError(
            "No se pudieron borrar los datos locales. No se mostrará la copia guardada.",
          );
        });
        void signOut(auth);
      }
    });
    const updateOnline = () => {
      const next = navigator.onLine;
      if (onlineRef.current !== next) {
        onlineRef.current = next;
        setOnline(next);
        if (next) void coordinator.current?.refresh();
      }
    };
    const onlineTimer = setInterval(updateOnline, 1000);
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    return () => {
      active = false;
      clearInterval(onlineTimer);
      unlisten();
      unsubscribe();
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
      coordinator.current?.stop();
    };
  }, []);
  useEffect(() => {
    if (!user) return;
    const generation = session.current;
    const requests = new AbortController();
    requestController.current = requests;
    const api = createApi(
      user,
      (status) => {
        if (session.current === generation) {
          session.current++;
          coordinator.current?.stop();
          requestController.current?.abort();
          activeApi.current = null;
          setBucketApi(null);
          setArea("board");
          setBoard(null);
          setPartners([]);
          setEditor(null);
          editFocus.current = null;
          setRejection(
            status === 403
              ? "Esta cuenta no tiene acceso al tablero."
              : "Tu sesión ya no es válida. Inicia sesión de nuevo.",
          );
          void signOut(auth);
        }
      },
      requests.signal,
    );
    activeApi.current = api;
    setBucketApi(api);
    const project =
      import.meta.env.VITE_FIREBASE_PROJECT_ID || "demo-shared-task-board";
    let storageGeneration: number | undefined;
    let complete: StoredSnapshot | null = null;
    let persistenceRequested = false;
    let stopped = false;
    const persist = async () => {
      if (
        !complete ||
        storageGeneration === undefined ||
        stopped ||
        session.current !== generation
      )
        return;
      try {
        if (!(await activateSnapshot(project, user.uid, storageGeneration)))
          return;
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- Async cleanup or external input can invalidate static assumptions.
        if (stopped || session.current !== generation) return;
        await writeSnapshot(project, complete, storageGeneration);
      } catch {
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- Async cleanup or external input can invalidate static assumptions.
        if (!stopped)
          setStorageError(
            "No se pudieron guardar los datos en este dispositivo. La consulta sin conexión puede no estar disponible.",
          );
      }
    };
    const sync = new RefreshCoordinator({
      uid: user.uid,
      load: (revision) => api.board(revision),
      partners: () => api.partners(),
      accept: (snapshot, people) => {
        if (session.current === generation) {
          setBoard(snapshot);
          setPartners(people);
          complete = {
            uid: user.uid,
            schemaVersion: 1,
            tasks: snapshot.tasks,
            partners: people,
            revision: snapshot.revision,
            lastSyncAt: new Date().toISOString(),
          };
        }
      },
      refreshing: () => {
        if (session.current === generation) setNotice("Actualizando…");
      },
      verified: () => {
        if (session.current === generation) {
          const now = new Date().toISOString();
          setLastSync(now);
          setNotice("Actualizado");
          setReconciling(false);
          if (complete) {
            complete = { ...complete, lastSyncAt: now };
            if (!persistenceRequested) {
              persistenceRequested = true;
              // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- Async cleanup or external input can invalidate static assumptions.
              void navigator.storage?.persist?.().catch(() => {});
            }
            void persist();
          }
        }
      },
      error: () => {
        if (session.current === generation)
          setNotice(
            "No se pudo actualizar. Los datos pueden estar desactualizados.",
          );
      },
    });
    coordinator.current = sync;
    setNotice("Cargando tareas…");
    void (async () => {
      let cleanupRequired = false;
      try {
        if (!restorationAllowed(user.uid)) {
          cleanupRequired = true;
        }
        if (cleanupRequired) {
          await invalidatePrivateData(user.uid, false);
          if (!restorationAllowed(user.uid))
            throw new Error("Cleanup marker unavailable");
        }
        storageGeneration = await currentGeneration(project, user.uid);
        const cached = await readSnapshot(project, user.uid);
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- Async cleanup or external input can invalidate static assumptions.
        if (cached && !stopped && session.current === generation) {
          complete = cached;
          const restored = { tasks: cached.tasks, revision: cached.revision };
          sync.restore(restored, cached.partners);
          setBoard(restored);
          setPartners(cached.partners);
          setLastSync(cached.lastSyncAt);
          setNotice(
            "No se pudo actualizar. Los datos pueden estar desactualizados.",
          );
        }
      } catch {
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- Async cleanup or external input can invalidate static assumptions.
        if (!stopped)
          setStorageError(
            cleanupRequired
              ? "No se pudieron borrar los datos locales. No se mostrará la copia guardada."
              : "No se pudieron guardar los datos en este dispositivo. La consulta sin conexión puede no estar disponible.",
          );
      }
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- Async cleanup or external input can invalidate static assumptions.
      if (!stopped) {
        sync.start();
        if (navigator.onLine) void sync.refresh();
      }
    })();
    return () => {
      stopped = true;
      requests.abort();
      sync.stop();
    };
  }, [user]);
  async function save(data: CreateTask | ReplaceTask, quickTask?: Task) {
    if (
      !user ||
      (!editor && !quickTask) ||
      busy ||
      saving.current ||
      !online ||
      reconciling
    )
      return;
    saving.current = true;
    const target = quickTask ?? editor?.task;
    const generation = session.current;
    setBusy(true);
    setSaved("");
    if (quickTask) setReconciling(true);
    const api = createApi(
      user,
      (status) => {
        if (session.current === generation) {
          session.current++;
          coordinator.current?.stop();
          requestController.current?.abort();
          activeApi.current = null;
          setArea("board");
          setBoard(null);
          setPartners([]);
          setEditor(null);
          editFocus.current = null;
          setRejection(
            status === 403
              ? "Esta cuenta no tiene acceso al tablero."
              : "Tu sesión ya no es válida. Inicia sesión de nuevo.",
          );
          void signOut(auth);
        }
      },
      requestController.current?.signal,
    );
    try {
      const result = quickTask
        ? await api.complete(
            quickTask.id,
            quickTask.status === "completed" ? "todo" : "completed",
          )
        : target
          ? await api.replace(target.id, data as ReplaceTask)
          : await api.create(data);
      if (session.current !== generation) return;
      setSaved("Cambios guardados.");
      if (target) setReconciling(true);
      setEditor(null);
      coordinator.current?.saved(result.revision);
    } catch {
      if (session.current === generation) {
        setSaved(
          "No se pudo confirmar el guardado. Actualiza el tablero antes de intentarlo de nuevo.",
        );
        setReconciling(true);
        void coordinator.current?.refresh();
      }
    } finally {
      saving.current = false;
      if (session.current === generation) setBusy(false);
    }
  }
  async function remove(task: Task) {
    if (!user || busy || !online || reconciling) return false;
    const generation = session.current;
    setBusy(true);
    setSaved("");
    const api = createApi(
      user,
      (status) => {
        if (session.current === generation) {
          session.current++;
          coordinator.current?.stop();
          requestController.current?.abort();
          activeApi.current = null;
          setArea("board");
          setBoard(null);
          setPartners([]);
          setEditor(null);
          editFocus.current = null;
          setRejection(
            status === 403
              ? "Esta cuenta no tiene acceso al tablero."
              : "Tu sesión ya no es válida. Inicia sesión de nuevo.",
          );
          void signOut(auth);
        }
      },
      requestController.current?.signal,
    );
    try {
      const result = await api.remove(task.id);
      if (session.current !== generation) return false;
      setBoard((current) =>
        current
          ? {
              ...current,
              tasks: current.tasks.filter((item) => item.id !== task.id),
            }
          : current,
      );
      setSaved("Tarea eliminada.");
      setReconciling(true);
      coordinator.current?.saved(result.revision);
      return true;
    } catch {
      if (session.current === generation) {
        setSaved(
          "No se pudo confirmar la eliminación. Actualiza el tablero antes de intentarlo de nuevo.",
        );
        setReconciling(true);
        void coordinator.current?.refresh();
      }
      return false;
    } finally {
      if (session.current === generation) setBusy(false);
    }
  }
  if (user === undefined)
    return (
      <main>
        <p>Cargando tareas…</p>
      </main>
    );
  if (!user) return <SignIn notice={rejection} />;
  return (
    <main className="app-shell">
      <header className="app-header">
        <div>
          <p className="header-date">
            {new Intl.DateTimeFormat("es", { dateStyle: "full" }).format(
              headerDate,
            )}
          </p>
          <h1>Nuestro día</h1>
          <div className="header-partners">
            {partners.map((person) => (
              <span key={person.uid}>
                <span className="partner-initials" aria-hidden="true">
                  {person.displayName
                    .trim()
                    .split(/\s+/)
                    .map((part) => part[0])
                    .slice(0, 2)
                    .join("")
                    .toLocaleUpperCase("es")}
                </span>{" "}
                {person.displayName}
              </span>
            ))}
          </div>
        </div>
        <div className="header-actions">
          <NotificationSettings user={user} />
          <button
            className="secondary"
            type="button"
            onClick={() =>
              void (async () => {
                try {
                  await cleanupNotifications(user);
                } catch {
                  // The local unsubscribe was attempted even if server removal failed.
                }
                await signOut(auth);
              })()
            }
          >
            Cerrar sesión
          </button>
        </div>
      </header>
      <nav className="app-areas" aria-label="Secciones">
        <button
          type="button"
          className="secondary"
          aria-current={area === "board" ? "page" : undefined}
          onClick={() => {
            setArea("board");
          }}
        >
          <ClipboardList size={18} aria-hidden="true" /> Tablero
        </button>
        <button
          type="button"
          className="secondary"
          aria-current={area === "bucket" ? "page" : undefined}
          onClick={() => {
            if (activeApi.current) {
              setBucketApi(activeApi.current);
              setArea("bucket");
            }
          }}
        >
          <Heart size={18} aria-hidden="true" /> Lista de deseos
        </button>
        <button
          type="button"
          className="secondary"
          aria-current={area === "events" ? "page" : undefined}
          onClick={() => {
            if (activeApi.current) setArea("events");
          }}
        >
          <CalendarDays size={18} aria-hidden="true" /> Eventos
        </button>
      </nav>
      {storageError && <p role="alert">{storageError}</p>}
      {area === "events" && bucketApi ? (
        <EventsArea
          key={user.uid}
          uid={user.uid}
          api={bucketApi}
          online={online}
        />
      ) : area === "bucket" && bucketApi ? (
        <BucketList
          key={user.uid}
          uid={user.uid}
          api={bucketApi}
          online={online}
        />
      ) : (
        <>
          <div
            className="sync-bar"
            role="status"
            aria-live={
              !online || notice.startsWith("No se pudo") ? "polite" : "off"
            }
          >
            <span>
              {online
                ? notice
                : "Sin conexión. Los datos pueden estar desactualizados."}
            </span>
            <button
              className="text-button"
              onClick={() => void coordinator.current?.refresh()}
              disabled={!online}
            >
              Actualizar
            </button>
          </div>
          {lastSync && (
            <p>
              Última sincronización: {new Date(lastSync).toLocaleString("es")}
            </p>
          )}
          {busy && !editor && <p role="status">Guardando…</p>}
          {saved && (
            <p
              role="status"
              className={
                saved === "Cambios guardados." ? "save-confirmation" : undefined
              }
            >
              {saved}
            </p>
          )}
          {board ? (
            <div className="board-layout">
              <Board
                key={user.uid}
                tasks={board.tasks}
                partners={partners}
                offline={!online}
                busy={busy || reconciling}
                onDelete={remove}
                onComplete={(task) => {
                  void save(
                    {
                      title: task.title,
                      assigneeUid: task.assigneeUid,
                      deadline: task.deadline,
                      status: "completed",
                    },
                    task,
                  );
                }}
                onCreate={() => {
                  setSaved("");
                  setEditor({});
                }}
                onEdit={(task, focusCandidates) => {
                  setSaved("");
                  editFocus.current = focusCandidates ?? [
                    `task-title-${task.id}`,
                  ];
                  setEditor({ task });
                }}
              />
              {bucketApi && (
                <WishSummary
                  key={`wish-${user.uid}`}
                  uid={user.uid}
                  api={bucketApi}
                  online={online}
                  onOpen={() => {
                    setArea("bucket");
                  }}
                />
              )}
            </div>
          ) : (
            <p>
              {!online
                ? "No hay tareas guardadas en este dispositivo. Conéctate para cargar el tablero."
                : notice.startsWith("No se pudo")
                  ? "No se pudieron cargar las tareas. Pulsa Actualizar para intentarlo de nuevo."
                  : "Cargando tareas…"}
            </p>
          )}
          {editor && (
            <TaskForm
              task={editor.task}
              currentUid={user.uid}
              partners={partners}
              busy={busy}
              offline={!online}
              reconciling={reconciling}
              saveError={saved.startsWith("No se pudo") ? saved : ""}
              onRefresh={() => void coordinator.current?.refresh()}
              onClose={() => {
                setEditor(null);
              }}
              onSave={(data) => save(data)}
            />
          )}
        </>
      )}
    </main>
  );
}
