import * as React from "react";
import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import { cn } from "../../lib/utils";

function RadioGroup({
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
  return (
    <RadioGroupPrimitive.Root
      data-slot="radio-group"
      className={cn(className)}
      {...props}
    />
  );
}

function RadioGroupItem({
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Item>) {
  return (
    <RadioGroupPrimitive.Item
      data-slot="radio-group-item"
      className={cn(
        "!m-0 !inline-flex !h-4 !min-h-0 !w-4 shrink-0 items-center justify-center !rounded-full !border !border-solid !border-[#767676] !bg-white !p-0 data-[state=checked]:!border-[#315b47] disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <RadioGroupPrimitive.Indicator
        data-slot="radio-group-indicator"
        className="block h-2 w-2 rounded-full bg-[#315b47]"
      />
    </RadioGroupPrimitive.Item>
  );
}
export { RadioGroup, RadioGroupItem };
