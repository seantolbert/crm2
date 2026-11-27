"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { LogoMark } from "@/components/shared/logo";
import { cn } from "@/lib/utils/cn";
import { activeKey, PRIMARY_NAV, SECONDARY_NAV } from "./nav-items";

/** Desktop (≥1024px) extension of the tab bar: same icons and states as a left rail. */
export function Rail({ taskCount }: { taskCount: number }) {
  const pathname = usePathname();
  const active = activeKey(pathname, useSearchParams().get("from"));
  const link = (item: (typeof PRIMARY_NAV)[number]) => {
    const Icon = item.icon;
    const isActive = item.key === active;
    return (
      <Link
        key={item.key}
        href={item.href}
        aria-current={isActive ? "page" : undefined}
        className={cn(
          "flex h-10 items-center gap-3 rounded-md px-3 text-body font-medium transition-colors",
          isActive ? "bg-card text-primary" : "text-muted-foreground hover:bg-card hover:text-foreground",
        )}
      >
        <Icon className="size-5" strokeWidth={1.75} aria-hidden />
        <span className="flex-1">{item.label}</span>
        {item.key === "tasks" && taskCount > 0 ? (
          <span className="flex h-4 min-w-4 items-center justify-center rounded-full border border-border bg-elevated px-1 text-[10px] font-semibold text-foreground tnum">
            {taskCount}
          </span>
        ) : null}
      </Link>
    );
  };
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 flex-none flex-col gap-6 border-r border-divider px-3 py-6 lg:flex">
      <Link href="/dashboard" className="flex items-center gap-2.5 px-3">
        <LogoMark size={28} />
        <span className="text-[20px] font-semibold tracking-[-0.03em]">fieldwork</span>
      </Link>
      <nav aria-label="Primary" className="flex flex-col gap-1">
        {PRIMARY_NAV.map(link)}
      </nav>
      <nav aria-label="More" className="flex flex-col gap-1">
        <div className="eyebrow px-3 pb-1">More</div>
        {SECONDARY_NAV.map(link)}
      </nav>
    </aside>
  );
}
