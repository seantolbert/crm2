import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";

/** 1a empty state: dashed card, icon tile, title, body, mint text action. */
export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  body?: string;
  action?: { label: string; href?: string; onClick?: () => void };
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-2 rounded-lg border border-dashed border-border p-[22px] text-center", className)}>
      <div className="flex size-10 items-center justify-center rounded-md border border-border bg-card text-muted-foreground">
        <Icon className="size-5" strokeWidth={1.75} aria-hidden />
      </div>
      <div className="text-body font-semibold">{title}</div>
      {body ? <div className="max-w-60 text-[13px] text-muted-foreground">{body}</div> : null}
      {action ? (
        action.href ? (
          <Link href={action.href} className="mt-0.5 text-[13px] font-semibold text-primary hover:text-primary-hover">
            {action.label}
          </Link>
        ) : (
          <button type="button" onClick={action.onClick} className="mt-0.5 text-[13px] font-semibold text-primary hover:text-primary-hover">
            {action.label}
          </button>
        )
      ) : null}
    </div>
  );
}
