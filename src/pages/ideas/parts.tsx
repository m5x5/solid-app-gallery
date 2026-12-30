import { Eye, Pencil, Trash2 } from "lucide-react";
import type { Op } from "./data";
import { cn } from "@/lib/utils";

const OPS = {
  read: { Icon: Eye, label: "reads", color: "text-muted-foreground" },
  write: { Icon: Pencil, label: "writes", color: "text-sky-700 dark:text-sky-400" },
  delete: { Icon: Trash2, label: "deletes", color: "text-red-700 dark:text-red-400" },
} as const;

export function OpMark({ op, className }: { op: Op; className?: string }) {
  const { Icon, label, color } = OPS[op];
  return (
    <span className={cn("relative inline-flex", color, className)} title={label}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export const Legend = () => (
  <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
    {(["read", "write", "delete"] as const).map((op) => (
      <span key={op} className="inline-flex items-center gap-1.5">
        <OpMark op={op} /> {OPS[op].label}
      </span>
    ))}
  </p>
);

export const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    className={cn("shrink-0 rounded-full px-3 py-1.5 text-sm", on ? "bg-foreground text-background" : "bg-secondary text-secondary-foreground hover:bg-accent")}
  >
    {children}
  </button>
);
