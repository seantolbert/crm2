import * as React from "react";
import { cn } from "@/lib/utils/cn";

/** Filter chips (1a/1c/1f): selected = light fill, default = outlined, hover = elevated. */
export function Chip({
  selected,
  surface = "none",
  size = "md",
  className,
  ...props
}: React.ComponentProps<"button"> & { selected?: boolean; surface?: "none" | "card"; size?: "md" | "sm" }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        "flex flex-none items-center gap-1.5 rounded-sm font-medium transition-colors",
        size === "md" ? "h-8 px-3 text-[13px]" : "h-[30px] px-2.5 text-[12.5px]",
        selected
          ? "bg-foreground text-background"
          : cn(
              "border border-border text-muted-foreground hover:bg-elevated hover:text-foreground",
              surface === "card" && "bg-card",
            ),
        className,
      )}
      {...props}
    />
  );
}

/** The map's "Unvisited" chip with an inline switch. */
export function ToggleChip({ checked, label, onCheckedChange }: { checked: boolean; label: string; onCheckedChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onCheckedChange(!checked)}
      className="flex h-8 flex-none items-center gap-1.5 rounded-sm border border-border bg-elevated px-2.5 text-[13px] font-medium"
    >
      {label}
      <span className={cn("relative h-4 w-[26px] rounded-full transition-colors", checked ? "bg-primary" : "bg-border")}>
        <span
          className={cn(
            "absolute top-0.5 size-3 rounded-full transition-[left]",
            checked ? "left-[12px] bg-primary-foreground" : "left-0.5 bg-muted-foreground",
          )}
        />
      </span>
    </button>
  );
}
