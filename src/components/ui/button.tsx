import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils/cn";
import { Spinner } from "./spinner";

/** Buttons from 1a: primary (mint), secondary (elevated), ghost (dashed), destructive (tinted). */
export const buttonVariants = cva(
  "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-primary font-semibold text-primary-foreground hover:bg-primary-hover active:bg-primary-hover",
        secondary: "border border-border bg-elevated text-foreground hover:bg-[#2a3c46] active:bg-[#2a3c46]",
        ghost: "border border-dashed border-border text-muted-foreground hover:bg-card",
        quiet: "text-muted-foreground hover:text-foreground",
        destructive: "bg-destructive/12 text-destructive hover:bg-destructive/20",
      },
      size: {
        md: "h-11 rounded-md px-4 text-body", // 44 · radius 10
        sm: "h-8 rounded-sm px-3 text-[13px]",
        lg: "h-12 rounded-lg px-5 text-[15px]", // 48 · radius 12
        xl: "h-[52px] rounded-xl px-5 text-[16px]", // 52 · radius 14 — sheet/footer CTAs
        icon: "size-10 rounded-md",
        "icon-sm": "size-8 rounded-sm",
      },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean; pending?: boolean; pendingLabel?: string };

export function Button({ className, variant, size, asChild, pending, pendingLabel, children, disabled, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={asChild ? undefined : disabled || pending}
      aria-busy={pending || undefined}
      {...props}
    >
      {pending && !asChild ? (
        <>
          <Spinner tone={variant === "primary" || variant == null ? "dark" : "light"} />
          {pendingLabel ?? children}
        </>
      ) : (
        children
      )}
    </Comp>
  );
}
