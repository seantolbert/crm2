import { initials } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

export function Avatar({ name, size = 40, className }: { name: string | null | undefined; size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("flex flex-none items-center justify-center rounded-full border border-border bg-elevated font-semibold text-muted-foreground", className)}
      style={{ width: size, height: size, fontSize: size * 0.35 }}
    >
      {initials(name) || "·"}
    </span>
  );
}
