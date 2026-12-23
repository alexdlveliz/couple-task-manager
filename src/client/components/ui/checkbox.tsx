import * as React from "react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";
import { Check } from "lucide-react";
import { cn } from "../../lib/utils";

function Checkbox({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "!m-0 !inline-flex !h-5 !min-h-0 !w-5 shrink-0 items-center justify-center !rounded-[3px] !border !border-solid !border-[#767676] !bg-white !p-0 data-[state=checked]:!border-[#315b47] data-[state=checked]:!bg-[#315b47] disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator data-slot="checkbox-indicator">
        <Check size={15} strokeWidth={3} className="text-white" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}
export { Checkbox };
