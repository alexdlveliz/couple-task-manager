import { useState, type ComponentProps } from "react";
import { Button } from "./button";
import { Calendar } from "./calendar";
import { Input } from "./input";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

type DatePickerProps = Omit<
  ComponentProps<"input">,
  "type" | "value" | "onChange"
> & {
  value: string;
  onValueChange: (value: string) => void;
  calendarLabel: string;
};

function DatePicker({
  value,
  onValueChange,
  calendarLabel,
  ...props
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const [year, month, day] = value.split("-").map(Number);
  let selected: Date | undefined;
  if (year && month && day) {
    selected = new Date(0);
    selected.setHours(12, 0, 0, 0);
    selected.setFullYear(year, month - 1, day);
  }
  return (
    <div className="relative w-full">
      <Input
        {...props}
        type="date"
        value={value}
        onChange={(event) => {
          onValueChange(event.target.value);
        }}
      />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            className="secondary !absolute !top-0 !right-0 !h-11 !w-11 !min-w-0 !border-0 !bg-transparent !p-0"
            aria-label={calendarLabel}
          />
        </PopoverTrigger>
        <PopoverContent>
          <Calendar
            mode="single"
            selected={selected}
            defaultMonth={selected}
            onSelect={(date) => {
              if (!date) return;
              onValueChange(
                `${String(date.getFullYear()).padStart(4, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
              );
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}
export { DatePicker };
