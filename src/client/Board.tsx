import { useEffect, useRef, useState } from "react";
import { Temporal } from "@js-temporal/polyfill";
import { projectBoard, type BoardFilter } from "./board-view";
import { currentZone, displayDeadline } from "./deadline";
import { type Partner, type Task } from "../shared/contracts";

interface Props {
  tasks: Task[];
  partners: Partner[];
  offline: boolean;
  busy: boolean;
  onCreate: () => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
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
  const [clock, setClock] = useState(() => ({
    now: new Date().toISOString(),
    zone: currentZone(),
  }));
  const pendingFocus = useRef<string | null>(null);
  const pendingAnnouncement = useRef<string | null>(null);
  const [filter, setFilter] = useState<BoardFilter>("all");
  const heading = useRef<HTMLHeadingElement>(null);
  const [announcement, setAnnouncement] = useState("");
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
  useEffect(() => {
    const onFocus = (event: FocusEvent) => {
      if (!pendingFocus.current) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        target !== document.body &&
        target.dataset.taskId !== pendingFocus.current
      )
        pendingFocus.current = null;
    };
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("focusin", onFocus);
    };
  }, []);
  useEffect(() => {
    if (!busy && pendingAnnouncement.current) {
      const moved = tasks.find(
        (task) => task.id === pendingAnnouncement.current,
      );
      if (moved)
        setAnnouncement(moved.status === "completed" ? `Tarea ${moved.title} movida a Hechas.` : `Tarea ${moved.title} marcada como pendiente.`);
      if (pendingFocus.current) {
        const control = document.getElementById(
          `task-title-${pendingFocus.current}`,
        );
        (control ?? heading.current)?.focus();
      }
      pendingFocus.current = null;
      pendingAnnouncement.current = null;
    }
  }, [busy, tasks]);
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
    <section aria-labelledby="board-heading" className="board-section">
      <div className="board-header">
        <h2 id="board-heading" tabIndex={-1} ref={heading}>
          Tareas
        </h2>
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
      <section className="board-summary" aria-labelledby="active-tasks">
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
            <h3 id={`group-${group.key}`}>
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
                  <li key={task.id}>
                    <article className="task">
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
                        <h4 id={`task-title-${task.id}`} tabIndex={-1}>
                          {task.title}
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
                          className="text-button edit-button"
                          onClick={() => {
                            onEdit(task);
                          }}
                          disabled={offline || busy}
                          aria-label={`Editar tarea: ${task.title}`}
                        >
                          Editar
                        </button>
                        <button
                          className="text-button"
                          disabled={offline || busy}
                          aria-label={`Eliminar tarea: ${task.title}`}
                          onClick={() => {
                            if (
                              window.confirm(
                                `¿Eliminar «${task.title}»? Esta acción es permanente.`,
                              )
                            ) {
                              heading.current?.focus();
                              onDelete(task);
                            }
                          }}
                        >
                          Eliminar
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
      {offline && (
        <p className="offline-note">Necesitas conexión para guardar cambios.</p>
      )}
    </section>
  );
}
