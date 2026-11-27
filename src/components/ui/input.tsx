import * as React from "react";
import { cn } from "@/lib/utils/cn";

/** 1a input: 44px, card fill, border; focus = mint border + 3px ring; error = red border. */
export const inputClass =
  "h-11 w-full rounded-md border border-border bg-card px-3 text-body text-foreground placeholder:text-subtle outline-none transition-[border-color,box-shadow] focus-visible:border-primary focus-visible:shadow-[0_0_0_3px_rgba(116,224,188,0.15)] focus-visible:outline-none aria-[invalid=true]:border-destructive disabled:opacity-50";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input className={cn(inputClass, className)} {...props} />;
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea className={cn(inputClass, "h-auto min-h-[66px] resize-y py-2.5 leading-[1.45]", className)} {...props} />;
}
