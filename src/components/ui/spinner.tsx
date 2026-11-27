import { cn } from "@/lib/utils/cn";

/** The 1a "Saving" spinner: 14px ring with a solid leading edge. */
export function Spinner({ tone = "dark", className }: { tone?: "dark" | "light"; className?: string }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={cn(
        "inline-block size-3.5 animate-spin rounded-full border-2",
        tone === "dark" ? "border-primary-foreground/30 border-t-primary-foreground" : "border-foreground/25 border-t-foreground",
        className,
      )}
    />
  );
}
