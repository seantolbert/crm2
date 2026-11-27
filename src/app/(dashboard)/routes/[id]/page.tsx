import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Screen } from "@/components/layout/screen";
import { RouteMiniMap } from "@/features/routes/components/route-mini-map";
import { RoutePlanner } from "@/features/routes/components/route-planner";
import { getRoute } from "@/features/routes/queries";
import { getProducts } from "@/features/products/queries";
import { getSettings } from "@/features/settings/queries";
import { routeTitle } from "@/lib/utils/dates";
import { duration, miles, pluralize } from "@/lib/utils/format";
import { uuid } from "@/lib/validation/action";

export const metadata: Metadata = { title: "Route" };

/** Route planner: one day's stops, in order, with navigate / optimize / reorder. */
export default async function RoutePage(props: PageProps<"/routes/[id]">) {
  const { id } = await props.params;
  const [route, settings, products] = await Promise.all([uuid.safeParse(id).success ? getRoute(id) : null, getSettings(), getProducts()]);
  if (!route) notFound();
  const tz = settings.timezone;
  const pending = route.stops.filter((s) => s.status === "pending").length;
  const facts = [
    pluralize(route.stops.length, "stop"),
    route.visitedCount ? `${route.visitedCount} visited` : null,
    route.summary ? `${miles(route.summary.distanceMeters)} ${settings.travelMode}` : null,
    route.remainingSeconds != null && pending ? `${duration(route.remainingSeconds, { approx: true })} left` : null,
  ].filter(Boolean);

  return (
    <Screen className="lg:max-w-[640px]">
      <nav className="-mx-2 flex h-11 items-center">
        <Link href="/dashboard" className="flex min-h-11 items-center gap-0.5 pr-3 text-[15px] text-muted-foreground hover:text-foreground">
          <ChevronLeft className="size-[22px]" strokeWidth={1.75} aria-hidden />
          Home
        </Link>
      </nav>
      <div className="flex flex-col gap-[18px] pt-1.5">
        <header className="flex flex-col gap-1.5">
          <h1 className="text-profile leading-[1.15] font-semibold tracking-[-0.025em]">{route.name ?? routeTitle(route.date, tz)}</h1>
          <p className="text-body text-muted-foreground tnum">{facts.join(" · ")}</p>
        </header>
        {route.stops.some((s) => s.business.lat != null) ? (
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <RouteMiniMap stops={route.stops} polyline={route.summary?.polyline ?? null} height={150} />
          </div>
        ) : null}
        <RoutePlanner route={route} tz={tz} travelMode={settings.travelMode} products={products} />
      </div>
    </Screen>
  );
}
