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
          return (
            <div className="duration-part" key={part}>
              <label htmlFor={`duration-${part}`}>
                {part === "hours" ? "Horas" : "Minutos"}
              </label>
              <div className="duration-stepper">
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
              </div>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
