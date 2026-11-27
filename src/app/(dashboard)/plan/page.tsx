import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Screen } from "@/components/layout/screen";
import { getDirectory } from "@/features/businesses/queries";
import { getProducts } from "@/features/products/queries";
import { PlanBuilder } from "@/features/routes/components/plan-builder";
import { getSettings } from "@/features/settings/queries";
import { dayFromToday } from "@/features/tasks/logic";
import { createClient } from "@/lib/supabase/server";
import { longDay } from "@/lib/utils/dates";

export const metadata: Metadata = { title: "Plan tomorrow" };

/** Evening planning: pick tomorrow's stops from your prospects (after finding new ones, optionally). */
export default async function PlanPage() {
  const [settings, products, { rows }] = await Promise.all([getSettings(), getProducts(), getDirectory()]);
  const tz = settings.timezone;
  const keys = [0, 1, 2].map((n) => dayFromToday(n, tz));
  const days = keys.map((key, n) => {
    const date = new Date(`${key}T12:00:00Z`);
    return {
      key,
      label: n === 0 ? "Today" : n === 1 ? "Tomorrow" : new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", day: "numeric" }).format(date),
      long: longDay(date, "UTC"),
    };
  });

  // Unvisited stops already planned on those days (creating a route replaces them).
  const supabase = await createClient();
  const { data: routes } = await supabase.from("routes").select("route_date, route_stops(status)").in("route_date", keys).neq("status", "completed");
  const existingStops: Record<string, number> = {};
  for (const r of routes ?? []) existingStops[r.route_date] = (existingStops[r.route_date] ?? 0) + r.route_stops.filter((s) => s.status !== "visited").length;

  // Towns you have unvisited prospects in, most first.
  const counts = new Map<string, number>();
  for (const r of rows) if (r.city && !r.visitedAt && r.lat != null) counts.set(r.city, (counts.get(r.city) ?? 0) + 1);
  const cities = [...counts].sort((a, b) => b[1] - a[1]).map(([c]) => c);

  return (
    <Screen className="lg:max-w-[720px]">
      <nav className="-mx-2 flex h-11 items-center">
        <Link href="/dashboard" className="flex min-h-11 items-center gap-0.5 pr-3 text-[15px] text-muted-foreground hover:text-foreground">
          <ChevronLeft className="size-[22px]" strokeWidth={1.75} aria-hidden />
          Home
        </Link>
      </nav>
      <div className="flex flex-col gap-4 pt-1.5">
        <header className="flex flex-col gap-1">
          <h1 className="text-page font-semibold tracking-[-0.025em]">Plan tomorrow</h1>
          <p className="text-[13.5px] text-muted-foreground">Fieldwork picks the best unvisited stops that fit your hours and puts them in order. Review, then create the route.</p>
        </header>
        <PlanBuilder
          products={products}
          cities={cities}
          days={days}
          defaults={{ hours: settings.fieldHours, city: settings.defaultCity, startAddress: settings.startAddress, travelMode: settings.travelMode }}
          existingStops={existingStops}
          apiKey={process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY ?? null}
          mapId={process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID"}
        />
      </div>
    </Screen>
  );
}
