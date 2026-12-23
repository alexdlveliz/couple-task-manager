import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import { Label } from "./components/ui/label";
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
      className="duration-picker min-w-0 !border-0 !p-0"
      aria-describedby={invalid ? "event-form-error" : undefined}
    >
      <legend>Duración</legend>
      <div
        className="duration-presets my-[0.5rem_0.75rem] flex flex-wrap gap-2"
        aria-label="Duraciones frecuentes"
      >
        {presets.map((value) => (
          <Button
            className="!border !border-solid !border-[#b9ccbb] !bg-[#edf3ec] !text-[#234535] aria-pressed:!bg-[#244a35] aria-pressed:!text-white hover:enabled:!bg-[#dce9dc]"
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
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-3">
        {(["hours", "minutes"] as const).map((part) => {
          return (
            <div className="min-w-0" key={part}>
              <Label htmlFor={`duration-${part}`}>
                {part === "hours" ? "Horas" : "Minutos"}
              </Label>
              <div className="duration-stepper flex items-center gap-1">
                <Input
                  className="!w-20 !min-w-0 !text-center"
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
