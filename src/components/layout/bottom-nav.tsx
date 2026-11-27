"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils/cn";
import { activeKey, PRIMARY_NAV } from "./nav-items";

/**
 * Mobile tab bar (1b–1f): five tabs, 22px Lucide icons at 1.75 stroke, 10.5px labels,
 * mint for the active tab, a count badge on Tasks. Height = 50 + home-indicator inset.
 */
export function BottomNav({ taskCount, surface = "translucent" }: { taskCount: number; surface?: "translucent" | "solid" | "card" }) {
  const pathname = usePathname();
  const from = useSearchParams().get("from");
  const active = activeKey(pathname, from);
  return (
    <nav
      aria-label="Primary"
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 flex border-t border-elevated px-2 pt-2 lg:hidden",
        surface === "translucent" && "bg-[var(--nav-translucent)] backdrop-blur-[16px]",
        surface === "solid" && "bg-background",
        surface === "card" && "bg-card",
      )}
      style={{ height: "calc(var(--nav-height) + var(--safe-bottom))", paddingBottom: "var(--safe-bottom)" }}
    >
      {PRIMARY_NAV.map((item) => {
        const isActive = item.key === active;
        const Icon = item.icon;
        return (
          <Link
            key={item.key}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "relative flex flex-1 flex-col items-center gap-1 text-tab font-medium",
              isActive ? "text-primary" : "text-subtle hover:text-muted-foreground",
            )}
          >
            <Icon className="size-[22px]" strokeWidth={1.75} aria-hidden />
            {item.label}
            {item.key === "tasks" && taskCount > 0 ? (
              <span
                aria-label={`${taskCount} due`}
                className="absolute -top-0.5 left-1/2 ml-1.5 flex h-4 min-w-4 items-center justify-center rounded-full border border-border bg-elevated px-1 text-[10px] font-semibold text-foreground tnum"
              >
                {taskCount}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
