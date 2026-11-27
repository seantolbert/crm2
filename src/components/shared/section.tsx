import Link from "next/link";
import { cn } from "@/lib/utils/cn";

/** Section heading row (1b/1d): 17/600 title, quiet action on the right. */
export function Section({
  title,
  action,
  className,
  children,
}: {
  title: string;
  action?: { label: string; href?: string; onClick?: () => void } | React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  let actionEl: React.ReactNode = null;
  if (action && typeof action === "object" && "label" in (action as object)) {
    const a = action as { label: string; href?: string; onClick?: () => void };
    actionEl = a.href ? (
      <Link href={a.href} className="text-[13px] text-muted-foreground hover:text-foreground">
        {a.label}
      </Link>
    ) : (
      <button type="button" onClick={a.onClick} className="text-[13px] text-muted-foreground hover:text-foreground">
        {a.label}
      </button>
    );
  } else {
    actionEl = action as React.ReactNode;
  }
  return (
    <section className={cn("flex flex-col gap-3", className)}>
      <div className="flex items-baseline justify-between">
        <h2 className="text-section font-semibold">{title}</h2>
        {actionEl}
      </div>
      {children}
    </section>
  );
}
