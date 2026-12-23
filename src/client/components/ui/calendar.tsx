import * as React from "react";
import { DayPicker, DayButton } from "react-day-picker";
import { es } from "react-day-picker/locale";
import { cn } from "../../lib/utils";

function Calendar({
  className,
  ...props
}: React.ComponentProps<typeof DayPicker>) {
  return (
    <DayPicker
      locale={es}
      weekStartsOn={1}
      showOutsideDays
      className={cn("w-fit rounded-lg bg-white py-2 text-[#203a35]", className)}
      classNames={{
        months: "relative flex flex-col",
        month: "flex flex-col gap-2",
        nav: "absolute inset-x-0 top-0 flex justify-between",
        button_previous: "secondary !h-11 !w-11 !p-2",
        button_next: "secondary !h-11 !w-11 !p-2",
        month_caption: "flex h-11 items-center justify-center font-bold",
        month_grid: "border-collapse",
        weekdays: "flex",
        weekday: "w-11 text-center text-sm font-normal text-[#506b61]",
        week: "flex",
        day: "h-11 w-11 p-0 text-center",
        day_button:
          "!h-11 !w-11 !min-w-0 !border-0 !bg-transparent !p-0 !font-normal !text-[#203a35] hover:!bg-[#e5f1e9]",
        selected:
          "[&_button]:!bg-[#316d5a] [&_button]:!font-bold [&_button]:!text-white",
        today:
          "[&_button]:!border [&_button]:!border-solid [&_button]:!border-[#416d4f]",
        outside: "opacity-50",
        disabled: "opacity-50",
        hidden: "invisible",
      }}
      components={{
        DayButton: ({ day, ...buttonProps }) => (
          <DayButton
            {...buttonProps}
            day={day}
            data-day={`${String(day.date.getFullYear()).padStart(4, "0")}-${String(day.date.getMonth() + 1).padStart(2, "0")}-${String(day.date.getDate()).padStart(2, "0")}`}
          />
        ),
      }}
      {...props}
    />
  );
}

export { Calendar };
