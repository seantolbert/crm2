"use client";
import * as React from "react";
import { cn } from "@/lib/utils/cn";

/** 1e segmented control: ground track, elevated active segment. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  className,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex gap-[3px] rounded-md border border-border bg-background p-[3px]", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "flex h-[34px] min-w-0 flex-1 items-center justify-center rounded-[7px] text-[13.5px] transition-colors",
              active ? "bg-elevated font-semibold text-foreground" : "font-medium text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
