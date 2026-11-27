import { priorityLevel, type Priority } from "@/config/domain";
import { cn } from "@/lib/utils/cn";

/** Signal-style priority indicator (1a): three rising bars, lit up to the level. */
export function PriorityBars({ priority, size = "sm", className }: { priority: Priority | null; size?: "sm" | "md"; className?: string }) {
  const level = priorityLevel(priority);
  const heights = size === "md" ? [5, 8, 12] : [4, 7, 11];
  const width = size === "md" ? 3 : 2.5;
  return (
    <span
      role="img"
      aria-label={priority ? `${priority} priority` : "Priority not set"}
      className={cn("flex flex-none items-end gap-[1.5px]", className)}
      style={{ height: heights[2] }}
    >
      {heights.map((h, i) => (
        <span key={h} className="rounded-[1px]" style={{ width, height: h, background: i < level ? "var(--foreground)" : "var(--border)" }} />
      ))}
    </span>
  );
}
