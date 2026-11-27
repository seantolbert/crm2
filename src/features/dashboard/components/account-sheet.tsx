"use client";
import { CalendarPlus, ChevronRight, LogOut, Search, Upload } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { SECONDARY_NAV } from "@/components/layout/nav-items";
import { Avatar } from "@/components/shared/avatar";
import { Sheet } from "@/components/ui/sheet";
import { signOut } from "@/features/auth/actions";

/** Account menu (extension): reaches Clients, Analytics, Import and Settings on mobile. */
export function AccountButton({ name }: { name: string | null }) {
  const [open, setOpen] = useState(false);
  const rows = [
    ...SECONDARY_NAV.filter((n) => n.key !== "settings"),
    { key: "plan", href: "/plan", label: "Plan tomorrow", icon: CalendarPlus },
    { key: "find", href: "/find", label: "Find businesses", icon: Search },
    { key: "import", href: "/prospects/import", label: "Import CSV", icon: Upload },
    ...SECONDARY_NAV.filter((n) => n.key === "settings"),
  ];
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Account menu" className="rounded-full">
        <Avatar name={name} />
      </button>
      <Sheet open={open} onOpenChange={setOpen} title="Account">
        <div className="flex flex-col gap-1 px-5 pt-3" style={{ paddingBottom: "calc(var(--safe-bottom) + 20px)" }}>
          <div className="mb-2 flex items-center gap-3">
            <Avatar name={name} />
            <span className="text-name font-semibold">{name ?? "Your account"}</span>
          </div>
          {rows.map((r) => {
            const Icon = r.icon;
            return (
              <Link key={r.key} href={r.href} onClick={() => setOpen(false)} className="flex h-12 items-center gap-3 border-b border-divider text-[15px]">
                <Icon className="size-[18px] text-muted-foreground" strokeWidth={1.75} aria-hidden />
                <span className="flex-1">{r.label}</span>
                <ChevronRight className="size-4 text-subtle" strokeWidth={1.75} aria-hidden />
              </Link>
            );
          })}
          <form action={signOut}>
            <button type="submit" className="flex h-12 w-full items-center gap-3 text-[15px] text-destructive">
              <LogOut className="size-[18px]" strokeWidth={1.75} aria-hidden />
              Sign out
            </button>
          </form>
        </div>
      </Sheet>
    </>
  );
}
