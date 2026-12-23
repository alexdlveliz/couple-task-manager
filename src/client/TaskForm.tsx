import { RadioGroup, RadioGroupItem } from "./components/ui/radio-group";
import { DatePicker } from "./components/ui/date-picker";
import { Dialog, DialogContent, DialogTitle } from "./components/ui/dialog";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import { Label } from "./components/ui/label";
import { NativeSelect } from "./components/ui/native-select";
import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { Temporal } from "@js-temporal/polyfill";
import { convertDeadline, currentZone, deadlineFields } from "./deadline";
import {
  STATUSES,
  STATUS_LABELS,
  type CreateTask,
  type Partner,
  type ReplaceTask,
  type Task,
  type TaskStatus,
} from "../shared/contracts";

interface Props {
  task?: Task;
  partners: Partner[];
  currentUid: string;
  busy: boolean;
  offline: boolean;
  reconciling: boolean;
  saveError: string;
  onRefresh: () => void;
  onClose: () => void;
  onSave: (data: CreateTask | ReplaceTask) => Promise<void>;
}
export function TaskForm({
  task,
  partners,
  currentUid,
  busy,
  offline,
  reconciling,
  saveError,
  onRefresh,
  onClose,
  onSave,
}: Props) {
  const triggerRef = useRef<HTMLElement | null>(
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );
  const titleRef = useRef<HTMLInputElement>(null);
  const assigneeRef = useRef<HTMLSelectElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(task?.title ?? "");
  const [visibility, setVisibility] = useState(task?.visibility ?? "shared");
  const [assignee, setAssignee] = useState(task?.assigneeUid ?? "");
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? "todo");
  const [zone, setZone] = useState(currentZone);
  const [date, setDate] = useState(() =>
    task?.deadline ? deadlineFields(task.deadline, currentZone()).date : "",
  );
  const [time, setTime] = useState(() =>
    task?.deadline ? deadlineFields(task.deadline, currentZone()).time : "",
  );
  const [changed, setChanged] = useState(false);
  const [zoneWarning, setZoneWarning] = useState("");
  const [foldNotice, setFoldNotice] = useState("");
  const [error, setError] = useState("");
  const titleInvalid = error === "Escribe un título.";
  const assigneeInvalid = error === "Selecciona una persona autorizada.";
  const deadlineInvalid = !!error && !titleInvalid && !assigneeInvalid;
  useEffect(() => {
    const trigger = triggerRef.current;
    return () => {
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);
  let offset = Temporal.Now.zonedDateTimeISO(zone).offset;
  try {
    if (!changed && task?.deadline)
      offset = deadlineFields(task.deadline, zone).offset;
    else if (date && time) offset = convertDeadline(date, time, zone).offset;
  } catch {
    /* Input feedback is presented on save. */
  }
  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim()) {
      setError("Escribe un título.");
      titleRef.current?.focus();
      return;
    }
    const selectedAssignee = visibility === "private" ? currentUid : assignee;
    if (!partners.some((partner) => partner.uid === selectedAssignee)) {
      setError("Selecciona una persona autorizada.");
      assigneeRef.current?.focus();
      return;
    }
    setError("");
    const zoneNow = currentZone();
    if (zoneNow !== zone && changed) {
      setZone(zoneNow);
      setZoneWarning(
        "La zona horaria del dispositivo cambió. Revisa la fecha y la hora antes de guardar.",
      );
      return;
    }
    let deadline = task?.deadline ?? null;
    if (changed) {
      if (!date && !time) deadline = null;
      else if (!date || !time) {
        setError("Escribe la fecha y la hora límite.");
        (date ? timeRef : dateRef).current?.focus();
        return;
      } else {
        try {
          const value = convertDeadline(date, time, zoneNow);
          deadline = value.instant;
          if (value.ambiguous && !foldNotice) {
            setFoldNotice(
              `Esta hora ocurre dos veces. Se usará la primera, con desfase UTC${value.offset.replace("-", "−")}.`,
            );
            return;
          }
        } catch (failure) {
          setError(
            failure instanceof Error &&
              failure.message.startsWith("Esta hora no existe")
              ? failure.message
              : "Escribe una fecha y hora válidas.",
          );
          timeRef.current?.focus();
          return;
        }
      }
    }
    await onSave(
      task
        ? {
            title: title.trim(),
            assigneeUid: selectedAssignee,
            status,
            deadline,
          }
        : {
            title: title.trim(),
            assigneeUid: selectedAssignee,
            deadline,
            visibility,
          },
    );
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent
        aria-labelledby="form-title"
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          titleRef.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
        }}
        onPointerDownOutside={(event) => {
          event.preventDefault();
        }}
        onEscapeKeyDown={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        <form onSubmit={(event) => void submit(event)} noValidate>
          <DialogTitle asChild>
            <h2 id="form-title">{task ? "Editar tarea" : "Nueva tarea"}</h2>
          </DialogTitle>
          {error && (
            <p role="alert" id="form-error">
              {error}
            </p>
          )}
          <Label htmlFor="title">Título</Label>
          <Input
            id="title"
            ref={titleRef}
            required
            aria-invalid={titleInvalid}
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
            }}
            aria-describedby={titleInvalid ? "form-error" : undefined}
          />
          {!task ? (
            <fieldset className="visibility-options !mt-2 !mb-0 flex flex-wrap gap-x-6 gap-y-0 !border-0 !p-0 [&_legend]:!p-0 [&_legend]:font-bold [&_label]:!m-0 [&_label]:inline-flex [&_label]:min-h-[44px] [&_label]:cursor-pointer [&_label]:items-center [&_label]:gap-2 [&_input]:!m-0 [&_input]:!h-4 [&_input]:!min-h-0 [&_input]:!w-4 [&_input]:!p-0 [&_input]:accent-[#315b47]">
              <legend>Visibilidad</legend>
              <RadioGroup
                name="visibility"
                value={visibility}
                onValueChange={(value) => {
                  if (value === "shared" || value === "private")
                    setVisibility(value);
                }}
                className="flex flex-wrap gap-x-6 gap-y-0"
              >
                <Label htmlFor="task-shared">
                  <RadioGroupItem id="task-shared" value="shared" /> Compartida
                </Label>
                <Label htmlFor="task-private">
                  <RadioGroupItem id="task-private" value="private" /> Privada
                </Label>
              </RadioGroup>
            </fieldset>
          ) : task.visibility === "private" ? (
            <p>Privada</p>
          ) : null}
          <Label htmlFor="assignee">Responsable</Label>
          <NativeSelect
            id="assignee"
            ref={assigneeRef}
            required
            aria-invalid={assigneeInvalid}
            aria-describedby={assigneeInvalid ? "form-error" : undefined}
            value={visibility === "private" ? currentUid : assignee}
            disabled={visibility === "private"}
            onChange={(event) => {
              setAssignee(event.target.value);
            }}
          >
            <option value="">Selecciona una persona</option>
            {partners.map((partner) => (
              <option key={partner.uid} value={partner.uid}>
                {partner.displayName}
              </option>
            ))}
          </NativeSelect>
          {task && (
            <>
              <Label htmlFor="status">Estado</Label>
              <NativeSelect
                id="status"
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value as TaskStatus);
                }}
              >
                {STATUSES.map((item) => (
                  <option key={item} value={item}>
                    {STATUS_LABELS[item]}
                  </option>
                ))}
              </NativeSelect>
            </>
          )}
          <Label htmlFor="deadline-date">Fecha límite</Label>
          <DatePicker
            id="deadline-date"
            calendarLabel="Abrir calendario"
            ref={dateRef}
            aria-invalid={deadlineInvalid}
            aria-describedby={deadlineInvalid ? "form-error" : undefined}
            value={date}
            onValueChange={(value) => {
              setDate(value);
              setChanged(true);
              setFoldNotice("");
              setZoneWarning("");
            }}
          />
          <Label htmlFor="deadline-time">Hora límite</Label>
          <Input
            id="deadline-time"
            ref={timeRef}
            aria-invalid={deadlineInvalid}
            aria-describedby={deadlineInvalid ? "form-error" : undefined}
            type="time"
            value={time}
            onChange={(event) => {
              setTime(event.target.value);
              setChanged(true);
              setFoldNotice("");
              setZoneWarning("");
            }}
          />
          <p>
            {zone} (UTC{offset.replace("-", "−")})
          </p>
          <Button
            type="button"
            className="secondary"
            onClick={() => {
              setDate("");
              setTime("");
              setChanged(true);
              setFoldNotice("");
            }}
          >
            Quitar fecha límite
          </Button>
          {zoneWarning && <p role="alert">{zoneWarning}</p>}
          {foldNotice && <p role="status">{foldNotice}</p>}
          {offline && <p>Necesitas conexión para guardar cambios.</p>}
          {saveError && (
            <>
              <p role="alert">{saveError}</p>
              <Button
                type="button"
                className="secondary"
                onClick={onRefresh}
                disabled={offline}
              >
                Actualizar
              </Button>
            </>
          )}
          <div className="actions mt-4 flex items-center justify-end gap-4">
            <Button
              type="button"
              className="secondary"
              onClick={onClose}
              disabled={busy}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={busy || offline || reconciling}>
              {busy ? "Guardando…" : "Guardar"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
