import * as React from "react";
import { cn } from "@/lib/utils/cn";

export function Field({
  label,
  htmlFor,
  error,
  hint,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label htmlFor={htmlFor} className="text-label font-medium text-muted-foreground">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="-mt-0.5 text-label text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p className="-mt-0.5 text-label text-subtle">{hint}</p>
      ) : null}
    </div>
  );
}
