import { cn } from "@/lib/utils/cn";

/** "Pitch: Auto repair" chip: product color dot + label on an elevated fill. Text stays in text colors. */
export function ProductChip({ label, color, prefix = true, className }: { label: string; color: string | null; prefix?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex max-w-full flex-none items-center gap-1.5 rounded-xs bg-elevated px-2 py-[3px] text-label font-medium", className)}>
      <span aria-hidden className="size-1.5 flex-none rounded-full" style={{ background: color ?? "var(--muted-foreground)" }} />
      <span className="truncate">
        {prefix ? <span className="text-muted-foreground">Pitch: </span> : null}
        {label}
      </span>
    </span>
  );
}
