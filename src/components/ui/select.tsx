import { ChevronDown } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils/cn";

/**
 * Native <select> styled as the 1e/1g dropdown (elevated fill, chevron). Native keeps the
 * iOS wheel picker and full accessibility; `leading` renders e.g. a stage dot.
 */
export function NativeSelect({
  className,
  leading,
  tone = "elevated",
  ...props
}: React.ComponentProps<"select"> & { leading?: React.ReactNode; tone?: "elevated" | "ground" }) {
  return (
    <span className={cn("relative flex items-center", className)}>
      {leading ? <span className="pointer-events-none absolute left-3 flex items-center">{leading}</span> : null}
      <select
        className={cn(
          "h-11 w-full appearance-none rounded-md border border-border pr-9 text-body font-medium text-foreground outline-none focus-visible:border-primary aria-[invalid=true]:border-warning",
          tone === "elevated" ? "bg-elevated" : "bg-background",
          leading ? "pl-7" : "pl-3",
        )}
        {...props}
      />
      <ChevronDown aria-hidden className="pointer-events-none absolute right-3 size-[15px] text-subtle" strokeWidth={1.75} />
    </span>
  );
}
