import { Building2, ChartColumn, House, ListChecks, Map, Settings, SquareKanban, Users, type LucideIcon } from "lucide-react";

export type NavItem = { key: string; href: string; label: string; icon: LucideIcon; match: string[] };

/** The five tabs from the designs (1b–1f), in order. */
export const PRIMARY_NAV: NavItem[] = [
  { key: "home", href: "/dashboard", label: "Home", icon: House, match: ["/dashboard"] },
  { key: "map", href: "/map", label: "Map", icon: Map, match: ["/map", "/routes"] },
  { key: "prospects", href: "/prospects", label: "Prospects", icon: Building2, match: ["/prospects"] },
  { key: "pipeline", href: "/pipeline", label: "Pipeline", icon: SquareKanban, match: ["/pipeline"] },
  { key: "tasks", href: "/tasks", label: "Tasks", icon: ListChecks, match: ["/tasks"] },
];

/** Not in the mobile tab bar (account menu on mobile, rail on desktop). */
export const SECONDARY_NAV: NavItem[] = [
  { key: "clients", href: "/clients", label: "Clients", icon: Users, match: ["/clients"] },
  { key: "analytics", href: "/analytics", label: "Analytics", icon: ChartColumn, match: ["/analytics"] },
  { key: "settings", href: "/settings", label: "Settings", icon: Settings, match: ["/settings"] },
];

/** Which tab is active: `from` (e.g. profile opened from the map) wins, then the path. */
export function activeKey(pathname: string, from?: string | null): string | null {
  if (from && PRIMARY_NAV.some((n) => n.key === from)) return from;
  const all = [...PRIMARY_NAV, ...SECONDARY_NAV];
  return all.find((n) => n.match.some((m) => pathname === m || pathname.startsWith(`${m}/`)))?.key ?? null;
}
