import * as React from "react";
import { cn } from "@/lib/utils";

// shadcn's Switch, on a plain button: on/off is all it does.
export const Switch = React.forwardRef<
  HTMLButtonElement,
  Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onChange"> & { checked: boolean; onCheckedChange: (checked: boolean) => void }
>(({ checked, onCheckedChange, className, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onCheckedChange(!checked)}
    className={cn(
      "inline-flex h-5 w-9 shrink-0 items-center rounded-full px-0.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-50",
      checked ? "bg-brand" : "bg-muted-foreground/40",
      className
    )}
    {...props}
  >
    <span className={cn("block size-4 rounded-full bg-white shadow-sm transition-transform", checked && "translate-x-4")} />
  </button>
));
Switch.displayName = "Switch";
