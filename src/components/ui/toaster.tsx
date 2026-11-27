"use client";
import { Toaster as Sonner } from "sonner";

/** 1a toast: elevated surface, 12px radius, mint check, mint action ("Undo"). 4s. */
export function Toaster() {
  return (
    <Sonner
      position="bottom-center"
      duration={4000}
      offset={{ bottom: "calc(var(--nav-height) + var(--safe-bottom) + 16px)" }}
      mobileOffset={{ bottom: "calc(var(--nav-height) + var(--safe-bottom) + 16px)" }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "flex w-[calc(100vw-32px)] max-w-[358px] items-center gap-2.5 rounded-lg border border-border bg-elevated px-3 py-2.5 shadow-toast",
          title: "flex-1 text-[13px] font-medium text-foreground",
          description: "text-[12px] text-muted-foreground",
          icon: "flex size-[22px] items-center justify-center",
          actionButton: "text-[13px] font-semibold text-primary hover:text-primary-hover",
          error: "[&_[data-icon]]:text-destructive",
        },
      }}
      icons={{
        success: (
          <span className="flex size-[22px] items-center justify-center rounded-full bg-primary text-primary-foreground">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </span>
        ),
        error: (
          <span className="flex size-[22px] items-center justify-center rounded-full bg-destructive/15 text-destructive">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
              <path d="M12 7v6M12 17h.01" />
            </svg>
          </span>
        ),
      }}
    />
  );
}
