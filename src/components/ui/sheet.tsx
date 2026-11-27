"use client";
import * as React from "react";
import { Drawer } from "vaul";
import { cn } from "@/lib/utils/cn";

/**
 * Bottom sheet (1c/1e): surface fill, 20px top radius, grab handle, sheet shadow.
 * Built on vaul (shadcn Drawer). On ≥1024px it docks as a right-side panel.
 */
export function Sheet({
  open,
  onOpenChange,
  children,
  title,
  description,
  className,
  snapPoints,
  modal = true,
  dismissible = true,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
  title: string;
  description?: string;
  className?: string;
  snapPoints?: (number | string)[];
  modal?: boolean;
  dismissible?: boolean;
}) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} snapPoints={snapPoints} modal={modal} dismissible={dismissible} repositionInputs={false}>
      <Drawer.Portal>
        {modal ? <Drawer.Overlay className="fixed inset-0 z-40 bg-scrim" /> : null}
        <Drawer.Content
          aria-describedby={description ? undefined : undefined}
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 flex max-h-[calc(100dvh-var(--safe-top)-16px)] flex-col rounded-t-sheet border-t border-border bg-card shadow-sheet outline-none",
            "lg:inset-x-auto lg:right-4 lg:bottom-4 lg:top-4 lg:max-h-none lg:w-[420px] lg:rounded-sheet lg:border",
            className,
          )}
        >
          <div aria-hidden className="mx-auto mt-2 h-[5px] w-9 flex-none rounded-full bg-border lg:hidden" />
          <Drawer.Title className="sr-only">{title}</Drawer.Title>
          {description ? <Drawer.Description className="sr-only">{description}</Drawer.Description> : null}
          {children}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
