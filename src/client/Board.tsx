import { useEffect, useRef, useState, type RefObject } from "react";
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
    <section aria-labelledby="board-heading" className="board-section">
      <div className="board-header">
        <h2 id="board-heading" tabIndex={-1} ref={heading}>
          Tareas
        </h2>
        <div
          className="board-view-switch"
          role="group"
          aria-label="Vista del tablero"
        >
          <button
            type="button"
            aria-pressed={view === "list"}
            onClick={() => {
              setView("list");
            }}
          >
            Lista
          </button>
          <button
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
          </button>
        </div>
        <label className="sr-only" htmlFor="board-filter">
          Visibilidad de tareas
        </label>
        <select
          id="board-filter"
          value={filter}
          onChange={(event) => {
            setFilter(event.target.value as BoardFilter);
          }}
        >
          <option value="all">Todas</option>
          <option value="shared">Compartidas</option>
          <option value="private">Privadas</option>
        </select>
        <button
          className="task-new"
          onClick={onCreate}
          disabled={offline || busy}
        >
          Nueva tarea
        </button>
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
  const dialog = useRef<HTMLDialogElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [deleteFocus, setDeleteFocus] = useState<{
    id: string;
    next: string | null;
    success: boolean;
    group: string;
  } | null>(null);
  const handledDeleteFocus = useRef<typeof deleteFocus>(null);
  useEffect(() => {
    if (deleting && dialog.current && !dialog.current.open)
      dialog.current.showModal();
  }, [deleting]);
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
    dialog.current?.close();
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
      <section className="board-summary" aria-labelledby="active-tasks">
        <p className="board-intro">Un paso a la vez</p>
        <h3 id="active-tasks">
          {`${String(summary.active)} ${summary.active === 1 ? "tarea activa" : "tareas activas"}`}
        </h3>
        <dl className="board-metrics">
          {metrics.map(([label, count]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{count}</dd>
            </div>
          ))}
        </dl>
        {tasks.length === 0 && (
          <p className="empty-state">
            Todavía no hay tareas. Usa «Nueva tarea» para empezar.
          </p>
        )}
      </section>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
      <div className="task-groups">
        {groups.map((group) => (
          <section
            className="task-group"
            key={group.key}
            aria-labelledby={`group-${group.key}`}
          >
            <h3 id={`group-${group.key}`} tabIndex={-1}>
              {group.label}{" "}
              <span>
                {group.rows.length}{" "}
                {group.rows.length === 1 ? "tarea" : "tareas"}
              </span>
            </h3>
            {group.rows.length === 0 ? (
              <p className="empty-state">{group.empty}</p>
            ) : (
              <ul className="task-list">
                {group.rows.map(({ task, overdue }) => (
                  <li key={task.id} className="task-swipe">
                    {(revealed === task.id ||
                      (drag?.id === task.id && drag.offset < 0)) && (
                      <button
                        className="task-delete"
                        aria-hidden={revealed !== task.id}
                        tabIndex={revealed === task.id ? 0 : -1}
                        disabled={offline || busy}
                        aria-label={`Eliminar tarea: ${task.title}`}
                        onClick={() => {
                          setAnnouncement("");
                          setDeleting(task);
                        }}
                      >
                        <svg
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                          focusable="false"
                        >
                          <path d="M4 7h16M10 11v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3" />
                        </svg>
                      </button>
                    )}
                    <article
                      className="task"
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
                      <button
                        className="task-complete"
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
                        <span aria-hidden="true">✓</span>
                      </button>
                      <div className="task-content">
                        <h4 aria-label={task.title}>
                          <button
                            id={`task-title-${task.id}`}
                            className="task-title"
                            aria-label={`Editar tarea: ${task.title}`}
                            disabled={offline || busy}
                            onClick={() => {
                              onEdit(task);
                            }}
                          >
                            {task.title}
                          </button>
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
                        {overdue && <p className="task-overdue">Vencida</p>}
                        {task.status === "completed" && (
                          <p className="task-done">Completada</p>
                        )}
                      </div>
                      <div className="task-actions">
                        <button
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
                        </button>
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
        <dialog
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
            if (event.shiftKey) {
              (document.activeElement === first ? last : first).focus();
            } else {
              (document.activeElement === last ? first : last).focus();
            }
          }}
          onCancel={(event) => {
            event.preventDefault();
            cancelDelete();
          }}
        >
          <h3 id="delete-dialog-title">Eliminar tarea</h3>
          <p>¿Eliminar «{deleting.title}»? Esta acción es permanente.</p>
          <div className="delete-dialog-actions">
            <button className="secondary" autoFocus onClick={cancelDelete}>
              Cancelar
            </button>
            <button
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
                dialog.current?.close();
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
            </button>
          </div>
        </dialog>
      )}
    </>
  );
}
