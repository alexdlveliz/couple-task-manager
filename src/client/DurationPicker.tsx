export function DurationPicker({
  hours,
  minutes,
  onChange,
  invalid,
}: {
  hours: string;
  minutes: string;
  onChange: (hours: string, minutes: string) => void;
  invalid: boolean;
}) {
  const presets = [15, 30, 60, 120];
  const total = Number(hours) * 60 + Number(minutes);
  const adjust = (part: "hours" | "minutes", delta: number) => {
    const current = Number(part === "hours" ? hours : minutes);
    const next = Math.max(
      0,
      Math.min(
        part === "minutes" ? 59 : Number.MAX_SAFE_INTEGER,
        (Number.isSafeInteger(current) ? current : 0) + delta,
      ),
    );
    onChange(
      part === "hours" ? String(next) : hours,
      part === "minutes" ? String(next) : minutes,
    );
  };
  return (
    <fieldset
      className="duration-picker"
      aria-describedby={invalid ? "event-form-error" : undefined}
    >
      <legend>Duración</legend>
      <div className="duration-presets" aria-label="Duraciones frecuentes">
        {presets.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={hours !== "" && minutes !== "" && total === value}
            onClick={() => {
              onChange(String(Math.floor(value / 60)), String(value % 60));
            }}
          >
            {value < 60
              ? `${String(value)} minutos`
              : `${String(value / 60)} ${value === 60 ? "hora" : "horas"}`}
          </button>
        ))}
      </div>
      <div className="duration-fields">
        {(["hours", "minutes"] as const).map((part) => {
          const label = part === "hours" ? "horas" : "minutos";
          return (
            <div className="duration-part" key={part}>
              <label htmlFor={`duration-${part}`}>
                {part === "hours" ? "Horas" : "Minutos"}
              </label>
              <div className="duration-stepper">
                <button
                  type="button"
                  aria-label={`Disminuir ${label}`}
                  onClick={() => {
                    adjust(part, -1);
                  }}
                >
                  −
                </button>
                <input
                  id={`duration-${part}`}
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max={part === "minutes" ? 59 : undefined}
                  step="1"
                  required
                  aria-invalid={invalid}
                  aria-describedby={invalid ? "event-form-error" : undefined}
                  value={part === "hours" ? hours : minutes}
                  onChange={(e) => {
                    onChange(
                      part === "hours" ? e.target.value : hours,
                      part === "minutes" ? e.target.value : minutes,
                    );
                  }}
                />
                <button
                  type="button"
                  aria-label={`Aumentar ${label}`}
                  onClick={() => {
                    adjust(part, 1);
                  }}
                >
                  +
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
