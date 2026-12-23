import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
} from "./components/ui/alert-dialog";
import { Button } from "./components/ui/button";
import { Label } from "./components/ui/label";
import { NativeSelect } from "./components/ui/native-select";
import { useEffect, useRef, useState, type RefObject } from "react";
import { Check, Trash2 } from "lucide-react";
import { Temporal } from "@js-temporal/polyfill";
import { projectBoard, type BoardFilter } from "./board-view";
import { monthForInstant } from "./calendar-view";
import { BoardCalendar } from "./BoardCalendar";
import { currentZone, displayDeadline } from "./deadline";
import { type Partner, type Task } from "../shared/contracts";

interface Props {
  tasks: Task[];
  partners: Partner[];
  offline: boolean;
  busy: boolean;
  onCreate: () => void;
  onEdit: (task: Task, focusCandidates?: string[]) => void;
  onDelete: (task: Task) => Promise<boolean>;
  onComplete: (task: Task) => void;
}

interface Clock {
  now: string;
  zone: string;
}

type BoardView = "list" | "calendar";

interface BoardListProps {
  tasks: Task[];
  partners: Partner[];
  offline: boolean;
  busy: boolean;
  clock: Clock;
  filter: BoardFilter;
  heading: RefObject<HTMLHeadingElement | null>;
  onEdit: (task: Task, focusCandidates?: string[]) => void;
  onDelete: (task: Task) => Promise<boolean>;
  onComplete: (task: Task) => void;
}

export function Board({
  tasks,
  partners,
  offline,
  busy,
  onCreate,
  onEdit,
  onDelete,
  onComplete,
}: Props) {
  const [clock, setClock] = useState<Clock>(() => ({
    now: new Date().toISOString(),
    zone: currentZone(),
  }));
  const [filter, setFilter] = useState<BoardFilter>("all");
  const [view, setView] = useState<BoardView>("list");
  const [calendarMonth, setCalendarMonth] =
    useState<Temporal.PlainYearMonth | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let timer: number;
    const update = () => {
      const zone = currentZone();
      const instant = Temporal.Now.instant();
      setClock({ now: instant.toString(), zone });
      const nextMidnight = instant
        .toZonedDateTimeISO(zone)
        .add({ days: 1 })
        .startOfDay()
        .toInstant();
      window.clearTimeout(timer);
      timer = window.setTimeout(
        update,
        Math.min(
          nextMidnight.epochMilliseconds - instant.epochMilliseconds + 50,
          60000,
        ),
      );
    };
    update();
    window.addEventListener("focus", update);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", update);
    };
  }, []);

  return (
    <section
      aria-labelledby="board-heading"
      className="board-section mx-0 max-w-none pb-16"
    >
      <div className="board-header my-6 flex flex-wrap items-center justify-between gap-[0.8rem] min-[760px]:grid min-[760px]:grid-cols-[minmax(0,1fr)_auto]">
        <h2
          className="!m-0 basis-full !text-[clamp(2rem,4vw,2.4rem)] !tracking-[-0.04em] !text-[#203a35] [@media(max-width:759px)]:order-0 min-[760px]:col-start-1 min-[760px]:row-start-1 min-[760px]:flex-[1_1_100%]"
          id="board-heading"
          tabIndex={-1}
          ref={heading}
        >
          Tareas
        </h2>
        <div
          className="board-view-switch flex basis-full gap-1 border-solid border-[#dce7df] [border-width:0_0_1px] [@media(max-width:759px)]:order-2 min-[760px]:col-start-1 min-[760px]:row-start-2 [&_button]:!relative [&_button]:!rounded-none [&_button]:!border-0 [&_button]:!bg-transparent [&_button]:!font-bold [&_button]:!text-[#506b61] [&_button:hover:not(:disabled)]:!bg-[#e5ede5] [&_button[aria-pressed=true]]:!text-[#285948] [&_button[aria-pressed=true]::after]:absolute [&_button[aria-pressed=true]::after]:inset-x-0 [&_button[aria-pressed=true]::after]:bottom-0 [&_button[aria-pressed=true]::after]:h-[3px] [&_button[aria-pressed=true]::after]:bg-[#316d5a] [&_button[aria-pressed=true]::after]:content-['']"
          role="group"
          aria-label="Vista del tablero"
        >
          <Button
            type="button"
            aria-pressed={view === "list"}
            onClick={() => {
              setView("list");
            }}
          >
            Lista
          </Button>
          <Button
            type="button"
            aria-pressed={view === "calendar"}
            onClick={() => {
              setCalendarMonth(
                (current) => current ?? monthForInstant(clock.now, clock.zone),
              );
              setView("calendar");
            }}
          >
            Calendario
          </Button>
        </div>
        <Label className="sr-only" htmlFor="board-filter">
          Visibilidad de tareas
        </Label>
        <NativeSelect
          className="!w-auto max-w-[60%] !rounded-[0.6rem] !bg-white !px-[0.85rem] !text-[#203a35] [@media(max-width:759px)]:order-3 [@media(max-width:759px)]:max-w-full min-[760px]:col-start-2 min-[760px]:row-start-2 min-[760px]:max-w-none"
          id="board-filter"
          value={filter}
          onChange={(event) => {
            setFilter(event.target.value as BoardFilter);
          }}
        >
          <option value="all">Todas</option>
          <option value="shared">Compartidas</option>
          <option value="private">Privadas</option>
        </NativeSelect>
        <Button
          className="task-new before:content-['+_'] !static !rounded-[0.65rem] !shadow-none [@media(max-width:759px)]:order-1 [@media(max-width:759px)]:!w-full min-[760px]:col-start-2 min-[760px]:row-start-1"
          onClick={onCreate}
          disabled={offline || busy}
        >
          Nueva tarea
        </Button>
      </div>
      {view === "list" ? (
        <BoardList
          tasks={tasks}
          partners={partners}
          offline={offline}
          busy={busy}
          clock={clock}
          filter={filter}
          heading={heading}
          onEdit={onEdit}
          onDelete={onDelete}
          onComplete={onComplete}
        />
      ) : (
        calendarMonth && (
          <BoardCalendar
            tasks={tasks}
            filter={filter}
            month={calendarMonth}
            now={clock.now}
            zone={clock.zone}
            disabled={offline || busy}
            onMonthChange={setCalendarMonth}
            onEdit={onEdit}
          />
        )
      )}
      {offline && (
        <p className="offline-note">Necesitas conexión para guardar cambios.</p>
      )}
    </section>
  );
}

function BoardList({
  tasks,
  partners,
  offline,
  busy,
  clock,
  filter,
  heading,
  onEdit,
  onDelete,
  onComplete,
}: BoardListProps) {
  const pendingFocus = useRef<string | null>(null);
  const pendingAnnouncement = useRef<string | null>(null);
  const completionInProgress = useRef(false);
  const [announcement, setAnnouncement] = useState("");
  const [revealed, setRevealed] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; offset: number } | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [deleteFocus, setDeleteFocus] = useState<{
    id: string;
    next: string | null;
    success: boolean;
    group: string;
  } | null>(null);
  const handledDeleteFocus = useRef<typeof deleteFocus>(null);
  useEffect(() => {
    if (busy || !deleteFocus || handledDeleteFocus.current === deleteFocus)
      return;
    const target = deleteFocus;
    handledDeleteFocus.current = target;
    const id = target.success ? target.next : target.id;
    (id ? document.getElementById(`task-actions-${id}`) : null)?.focus();
    if (!id || !document.getElementById(`task-actions-${id}`))
      (
        document.getElementById(`group-${target.group}`) ?? heading.current
      )?.focus();
  }, [busy, tasks, deleteFocus, heading]);
  function cancelDelete() {
    const id = deleting?.id;
    setDeleting(null);
    if (id)
      requestAnimationFrame(() =>
        document.getElementById(`task-actions-${id}`)?.focus(),
      );
  }
  useEffect(() => {
    const onFocus = (event: FocusEvent) => {
      if (!pendingFocus.current) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        target !== document.body &&
        target.closest<HTMLElement>("[data-task-id]")?.dataset.taskId !==
          pendingFocus.current
      )
        pendingFocus.current = null;
    };
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("focusin", onFocus);
    };
  }, []);
  useEffect(() => {
    if (busy && pendingAnnouncement.current) {
      completionInProgress.current = true;
    } else if (
      !busy &&
      pendingAnnouncement.current &&
      completionInProgress.current
    ) {
      const moved = tasks.find(
        (task) => task.id === pendingAnnouncement.current,
      );
      if (moved)
        setAnnouncement(
          moved.status === "completed"
            ? `Tarea ${moved.title} movida a Hechas.`
            : `Tarea ${moved.title} marcada como pendiente.`,
        );
      if (pendingFocus.current) {
        const control = document.getElementById(
          `task-title-${pendingFocus.current}`,
        );
        (control ?? heading.current)?.focus();
      }
      pendingFocus.current = null;
      pendingAnnouncement.current = null;
      completionInProgress.current = false;
    }
  }, [busy, tasks, heading]);
  const { summary, groups } = projectBoard(
    tasks,
    filter,
    clock.now,
    clock.zone,
  );
  const metrics = [
    ["Hoy", summary.today],
    ["Esta semana", summary.week],
    ["Más adelante", summary.future],
    ["Vencidas", summary.overdue],
  ] as const;

  return (
    <>
      <section
        className="board-summary !rounded-2xl !border-0 !bg-[#e5f1e9] !p-[1.4rem]"
        aria-labelledby="active-tasks"
      >
        <p className="board-intro !text-[#506b61]">Un paso a la vez</p>
        <h3
          className="!text-[1.2rem] !leading-[1.3] !font-bold !text-[#203a35] ![font-family:Trebuchet_MS,Segoe_UI,sans-serif]"
          id="active-tasks"
        >
          {`${String(summary.active)} ${summary.active === 1 ? "tarea activa" : "tareas activas"}`}
        </h3>
        <dl className="board-metrics mt-4 mb-0 grid grid-cols-2 gap-[0.55rem] min-[560px]:grid-cols-4 [&>div]:flex [&>div]:flex-col-reverse [&>div]:justify-end [&>div]:rounded-[0.65rem] [&>div]:bg-[#ffffffc9] [&>div]:px-[0.8rem] [&>div]:py-[0.65rem] [&_dt]:text-[0.875rem] [&_dt]:text-[#506b61] [&_dd]:m-0 [&_dd]:text-[1.3rem] [&_dd]:leading-[1.2] [&_dd]:font-bold [&_dd]:text-[#285948] [&_dd]:tabular-nums">
          {metrics.map(([label, count]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{count}</dd>
            </div>
          ))}
        </dl>
        {tasks.length === 0 && (
          <p className="empty-state !mt-[0.4rem] !mb-0 !p-0 !text-[0.9rem]">
            Todavía no hay tareas. Usa «Nueva tarea» para empezar.
          </p>
        )}
      </section>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
      <div className="task-groups mt-7 grid grid-cols-1 gap-5">
        {groups.map((group) => (
          <section
            className="task-group !rounded-[1.1rem] !border-0 !bg-transparent !p-0"
            key={group.key}
            aria-labelledby={`group-${group.key}`}
          >
            <h3
              className="!mb-3 flex flex-wrap items-center gap-[0.6rem] !text-[#203a35] [&_span]:rounded-2xl [&_span]:bg-[#e5f1e9] [&_span]:px-[0.55rem] [&_span]:py-[0.1rem] [&_span]:text-[0.8rem] [&_span]:font-normal [&_span]:text-[#285948] [&_span]:tabular-nums"
              id={`group-${group.key}`}
              tabIndex={-1}
            >
              {group.label}{" "}
              <span>
                {group.rows.length}{" "}
                {group.rows.length === 1 ? "tarea" : "tareas"}
              </span>
            </h3>
            {group.rows.length === 0 ? (
              <p className="empty-state !mt-[0.4rem] !mb-0 !p-0 !text-[0.9rem]">
                {group.empty}
              </p>
            ) : (
              <ul className="task-list m-0 grid list-none gap-[0.6rem] p-0 [&_li+li]:border-t-0">
                {group.rows.map(({ task, overdue }) => (
                  <li
                    key={task.id}
                    className="task-swipe relative overflow-hidden rounded-[0.8rem] bg-[#9b332a]"
                  >
                    {(revealed === task.id ||
                      (drag?.id === task.id && drag.offset < 0)) && (
                      <Button
                        className="task-delete !absolute !inset-y-0 !right-0 !grid !w-[100px] !place-items-center !rounded-none !border-0 !bg-[#9b332a] !text-white hover:enabled:!bg-[#275b4b] active:enabled:!bg-[#204b3f] [&_svg]:h-6 [&_svg]:w-6 [&_svg]:fill-none [&_svg]:stroke-current [&_svg]:[stroke-width:1.8] [&_svg]:[stroke-linecap:round] [&_svg]:[stroke-linejoin:round]"
                        aria-hidden={revealed !== task.id}
                        tabIndex={revealed === task.id ? 0 : -1}
                        disabled={offline || busy}
                        aria-label={`Eliminar tarea: ${task.title}`}
                        onClick={() => {
                          setAnnouncement("");
                          setDeleting(task);
                        }}
                      >
                        <Trash2 aria-hidden="true" />
                      </Button>
                    )}
                    <article
                      className="task relative flex min-h-[4.5rem] touch-pan-y flex-wrap items-center justify-between gap-4 [@media(max-width:560px)]:gap-2 rounded-[0.8rem] border border-solid border-[#dce7df] bg-white px-4 py-[0.8rem] shadow-[0_3px_12px_#2854410b] transition-transform duration-[180ms] ease-out data-[revealed=true]:[transform:translateX(-100px)] motion-reduce:transition-none [&_p]:m-0 [&_p]:text-[0.9rem] [&_p]:text-[#506b61] [&_p]:[overflow-wrap:anywhere]"
                      data-task-id={task.id}
                      data-revealed={revealed === task.id}
                      style={
                        drag?.id === task.id
                          ? {
                              transform: `translateX(${String(drag.offset)}px)`,
                              transition: "none",
                            }
                          : undefined
                      }
                      onTouchStart={(event) => {
                        if (event.touches.length === 0) return;
                        const point = event.touches[0];
                        touch.current = { x: point.clientX, y: point.clientY };
                      }}
                      onTouchMove={(event) => {
                        if (!touch.current || event.touches.length === 0)
                          return;
                        const point = event.touches[0];
                        const dx = point.clientX - touch.current.x;
                        const dy = point.clientY - touch.current.y;
                        if (Math.abs(dx) > Math.abs(dy) * 1.5) {
                          const start = revealed === task.id ? -100 : 0;
                          setDrag({
                            id: task.id,
                            offset: Math.max(-100, Math.min(0, start + dx)),
                          });
                        }
                      }}
                      onTouchCancel={() => {
                        touch.current = null;
                        setDrag(null);
                      }}
                      onTouchEnd={(event) => {
                        if (event.changedTouches.length === 0) return;
                        const point = event.changedTouches[0];
                        if (touch.current) {
                          const dx = point.clientX - touch.current.x;
                          const dy = point.clientY - touch.current.y;
                          if (dx < -50 && Math.abs(dx) > Math.abs(dy) * 1.5)
                            setRevealed(task.id);
                          else if (dx > 50 && Math.abs(dx) > Math.abs(dy) * 1.5)
                            setRevealed(null);
                        }
                        touch.current = null;
                        setDrag(null);
                      }}
                    >
                      <Button
                        className="task-complete !h-5 !min-h-5 !w-5 !flex-[0_0_20px] !rounded-full !border-2 !border-solid !border-[#316d5a] !bg-transparent !p-0 !text-[11px] !leading-[11px] !text-[#316d5a] aria-pressed:!bg-[#316d5a] aria-pressed:!text-white hover:enabled:!bg-[#275b4b] active:enabled:!bg-[#204b3f] [&_svg]:opacity-0 [&[aria-pressed=true]_svg]:opacity-100 hover:[&_svg]:opacity-100 focus-visible:[&_svg]:opacity-100"
                        aria-label={`${task.status === "completed" ? "Marcar como pendiente" : "Completar tarea"}: ${task.title}`}
                        aria-pressed={task.status === "completed"}
                        disabled={offline || busy}
                        onClick={() => {
                          pendingFocus.current = task.id;
                          pendingAnnouncement.current = task.id;
                          setAnnouncement("");
                          onComplete(task);
                        }}
                      >
                        <Check aria-hidden="true" size={16} />
                      </Button>
                      <div className="task-content min-w-0 flex-[1_1_12rem]">
                        <h4 aria-label={task.title}>
                          <Button
                            id={`task-title-${task.id}`}
                            className="task-title !block !min-h-0 !max-w-full !border-0 !bg-transparent !p-0 !text-left !text-[#203a35] ![font:inherit] [overflow-wrap:anywhere] hover:enabled:!bg-transparent hover:enabled:underline hover:enabled:underline-offset-[0.15em] active:enabled:!bg-transparent active:enabled:underline active:enabled:underline-offset-[0.15em]"
                            aria-label={`Editar tarea: ${task.title}`}
                            disabled={offline || busy}
                            onClick={() => {
                              onEdit(task);
                            }}
                          >
                            {task.title}
                          </Button>
                        </h4>
                        {task.visibility === "private" && <span>Privada</span>}
                        <p>
                          {partners.find(
                            (partner) => partner.uid === task.assigneeUid,
                          )?.displayName ?? "Persona no disponible"}
                          <span aria-hidden="true"> · </span>
                          {task.deadline
                            ? displayDeadline(task.deadline, clock.zone)
                            : "Sin fecha límite"}
                        </p>
                        {overdue && (
                          <p className="task-overdue !font-bold !text-[#8b3629]">
                            Vencida
                          </p>
                        )}
                        {task.status === "completed" && (
                          <p className="task-done !font-bold !text-[#285948]">
                            Completada
                          </p>
                        )}
                      </div>
                      <div className="task-actions flex max-w-full shrink-0 flex-wrap items-center gap-[0.4rem] [@media(max-width:560px)]:not-focus-within:absolute [@media(max-width:560px)]:not-focus-within:h-px [@media(max-width:560px)]:not-focus-within:w-px [@media(max-width:560px)]:not-focus-within:overflow-hidden [@media(max-width:560px)]:not-focus-within:p-0 [@media(max-width:560px)]:not-focus-within:whitespace-nowrap [@media(max-width:560px)]:not-focus-within:[clip-path:inset(50%)]">
                        <Button
                          id={`task-actions-${task.id}`}
                          className="text-button"
                          disabled={offline || busy}
                          aria-label={`Acciones de tarea: ${task.title}`}
                          aria-expanded={revealed === task.id}
                          onClick={() => {
                            setRevealed(revealed === task.id ? null : task.id);
                          }}
                        >
                          Acciones
                        </Button>
                      </div>
                    </article>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
      {deleting && (
        <AlertDialog
          open
          onOpenChange={(open) => {
            if (!open) cancelDelete();
          }}
        >
          <AlertDialogContent
            ref={dialog}
            aria-labelledby="delete-dialog-title"
            onKeyDown={(event) => {
              if (event.key !== "Tab") return;
              const buttons =
                dialog.current?.querySelectorAll<HTMLButtonElement>("button");
              if (!buttons || buttons.length !== 2) return;
              const first = buttons.item(0);
              const last = buttons.item(1);
              event.preventDefault();
              const next = event.shiftKey
                ? document.activeElement === first
                  ? last
                  : first
                : document.activeElement === last
                  ? first
                  : last;
              queueMicrotask(() => {
                next.focus();
              });
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
            }}
          >
            <AlertDialogTitle asChild>
              <h3 id="delete-dialog-title">Eliminar tarea</h3>
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <p>¿Eliminar «{deleting.title}»? Esta acción es permanente.</p>
            </AlertDialogDescription>
            <div className="delete-dialog-actions mt-6 flex flex-wrap justify-end gap-3">
              <AlertDialogCancel asChild>
                <Button className="secondary">Cancelar</Button>
              </AlertDialogCancel>
              <Button
                onClick={() => {
                  const task = deleting;
                  const rows = groups.flatMap((group) =>
                    group.rows.map((row) => row.task.id),
                  );
                  const index = rows.indexOf(task.id);
                  const next =
                    rows.at(index + 1) ??
                    (index > 0 ? rows.at(index - 1) : undefined) ??
                    null;
                  setDeleting(null);
                  void onDelete(task).then((success) => {
                    const group = groups.find((item) =>
                      item.rows.some((row) => row.task.id === task.id),
                    );
                    setDeleteFocus({
                      id: task.id,
                      next,
                      success,
                      group: group?.key ?? "future",
                    });
                  });
                }}
              >
                Eliminar
              </Button>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}
