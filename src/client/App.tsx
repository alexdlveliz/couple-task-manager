import { Shopping } from "./Shopping";
import { Button } from "./components/ui/button";
import { BucketList } from "./BucketList";
import {
  CalendarDays,
  ClipboardList,
  Heart,
  ShoppingBasket,
} from "lucide-react";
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
  guardSignOutForPendingShopping,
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
    <aside
      className="wish-summary mt-0 mb-8 h-fit rounded-2xl border border-solid border-[#dce7df] bg-white p-5 min-[1100px]:mt-28 [&_h2]:![font-size:1rem] [&_h2]:!tracking-normal [&_p]:text-[#506b61] [&_button]:!pl-0"
      aria-labelledby="wish-summary-title"
    >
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
      <Button type="button" className="text-button" onClick={onOpen}>
        Ver ideas
      </Button>
    </aside>
  );
}
const project =
  import.meta.env.VITE_FIREBASE_PROJECT_ID || "demo-shared-task-board";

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
  const [area, setArea] = useState<"board" | "bucket" | "events" | "shopping">(
    "board",
  );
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
      <main className="mx-auto max-w-[60rem] p-5 [@media(max-width:560px)]:p-4">
        <p>Cargando tareas…</p>
      </main>
    );
  if (!user) return <SignIn notice={rejection} />;
  return (
    <main className="app-shell mx-auto !max-w-[90rem] p-5 pb-32 [@media(max-width:560px)]:p-4 [@media(max-width:759px)]:pb-[calc(6rem+env(safe-area-inset-bottom))] min-[760px]:px-12 min-[760px]:pt-8 min-[760px]:pb-16 min-[760px]:pl-64 [&>p]:!my-[0.65rem] [&>p]:text-[0.9rem] [&>p]:text-[#506b61]">
      <header className="app-header flex flex-wrap items-center justify-between gap-4 border-solid border-[#dce7df] [border-width:0_0_1px] pb-[1.2rem] [@media(max-width:560px)]:items-start [@media(max-width:560px)]:gap-2 [&_button]:whitespace-nowrap [@media(max-width:560px)]:[&_button]:whitespace-normal [&_h1]:!text-[clamp(1.65rem,3vw,2.3rem)]">
        <div>
          <p className="header-date !m-0 text-[#506b61] capitalize [overflow-wrap:anywhere]">
            {new Intl.DateTimeFormat("es", { dateStyle: "full" }).format(
              headerDate,
            )}
          </p>
          <h1>Nuestro día</h1>
          <div className="header-partners mt-2 flex flex-wrap gap-x-4 gap-y-2 text-[#506b61] [overflow-wrap:anywhere] [&>span:nth-child(even)_.partner-initials]:bg-[#f3d8c9] [&>span:nth-child(even)_.partner-initials]:text-[#74483f]">
            {partners.map((person) => (
              <span key={person.uid}>
                <span
                  className="partner-initials inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-[#d0e5d7] font-bold text-[#285948]"
                  aria-hidden="true"
                >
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
        <div className="header-actions flex shrink-0 items-start gap-2 [@media(max-width:560px)]:[&>button:not(.notification-bell)]:!px-[0.7rem]">
          <NotificationSettings user={user} />
          <Button
            className="secondary"
            type="button"
            onClick={() =>
              void (async () => {
                try {
                  const proceed = await guardSignOutForPendingShopping(
                    user.uid,
                  );
                  if (!proceed) return;
                } catch {
                  setStorageError(
                    "No se pudo comprobar si hay cambios pendientes. Inténtalo de nuevo.",
                  );
                  return;
                }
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
          </Button>
        </div>
      </header>
      <nav
        className="app-areas fixed inset-x-0 bottom-0 z-[2] m-0 grid grid-cols-2 gap-2 border-solid border-[#dce7df] [border-width:1px_0_0] bg-white px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] min-[760px]:inset-y-0 min-[760px]:right-auto min-[760px]:flex min-[760px]:w-[13.5rem] min-[760px]:flex-col min-[760px]:justify-start min-[760px]:[border-width:0_1px_0_0] min-[760px]:border-solid min-[760px]:border-[#dce7df] min-[760px]:px-5 min-[760px]:py-8 min-[760px]:before:mx-0 min-[760px]:before:mt-0 min-[760px]:before:mb-8 min-[760px]:before:ml-2 min-[760px]:before:text-[1.2rem] min-[760px]:before:leading-[1.4] min-[760px]:before:font-bold min-[760px]:before:text-[#203a35] min-[760px]:before:content-['✳__Nuestro_día'] [&_button]:!min-h-[44px] [&_button.secondary]:!inline-flex [&_button.secondary]:!items-center [&_button.secondary]:!justify-center [&_button.secondary]:!gap-[0.4rem] [&_button.secondary]:!border-transparent [&_button.secondary]:!text-[#506b61] [&_button[aria-current=page]]:!bg-[#e5f1e9] [&_button[aria-current=page]]:!font-bold [&_button[aria-current=page]]:!text-[#285948] [&_button[aria-current=page]]:!shadow-[inset_0_0_0_1px_#a9c7b4] min-[760px]:[&_button.secondary]:!justify-start min-[760px]:[&_button.secondary]:!bg-transparent min-[760px]:[&_button.secondary]:!text-left min-[760px]:[&_button.secondary:hover:not(:disabled)]:!bg-[#e5f1e9] min-[760px]:[&_button.secondary:hover:not(:disabled)]:!text-[#285948] min-[760px]:[&_button[aria-current=page]]:!bg-[#e5f1e9] min-[760px]:[&_button[aria-current=page]]:!shadow-none"
        aria-label="Secciones"
      >
        <Button
          type="button"
          className="secondary"
          aria-current={area === "board" ? "page" : undefined}
          onClick={() => {
            setArea("board");
          }}
        >
          <ClipboardList size={18} aria-hidden="true" /> Tablero
        </Button>
        <Button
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
        </Button>
        <Button
          type="button"
          className="secondary"
          aria-current={area === "events" ? "page" : undefined}
          onClick={() => {
            if (activeApi.current) setArea("events");
          }}
        >
          <CalendarDays size={18} aria-hidden="true" /> Eventos
        </Button>
        <Button
          type="button"
          className="secondary"
          aria-current={area === "shopping" ? "page" : undefined}
          onClick={() => {
            if (activeApi.current) setArea("shopping");
          }}
        >
          <ShoppingBasket size={18} aria-hidden="true" /> Compras
        </Button>
      </nav>
      {storageError && <p role="alert">{storageError}</p>}
      {bucketApi && (
        <div hidden={area !== "shopping"}>
          <Shopping
            key={user.uid}
            uid={user.uid}
            api={bucketApi}
            online={online}
            active={area === "shopping"}
          />
        </div>
      )}
      {area === "shopping" ? null : area === "events" && bucketApi ? (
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
            className="sync-bar flex items-center justify-between gap-4 border-solid border-[#dce7df] [border-width:0_0_1px] py-2 text-[0.9rem] text-[#506b61]"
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
            <Button
              className="text-button"
              onClick={() => void coordinator.current?.refresh()}
              disabled={!online}
            >
              Actualizar
            </Button>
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
                saved === "Cambios guardados."
                  ? "save-confirmation motion-safe:animate-save-confirmed"
                  : undefined
              }
            >
              {saved}
            </p>
          )}
          {board ? (
            <div className="board-layout min-w-0 min-[1100px]:grid min-[1100px]:grid-cols-[minmax(0,1fr)_minmax(13rem,16rem)] min-[1100px]:items-start min-[1100px]:gap-6">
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
