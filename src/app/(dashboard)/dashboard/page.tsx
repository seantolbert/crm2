import { ChevronDown, MapPin, Navigation, Route as RouteIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Screen } from "@/components/layout/screen";
import { EmptyState } from "@/components/shared/empty-state";
import { Section } from "@/components/shared/section";
import { AccountButton } from "@/features/dashboard/components/account-sheet";
import { MetricsGrid } from "@/features/dashboard/components/metrics-grid";
import { getActivity, getDashboardMetrics, getUpcomingTasks } from "@/features/dashboard/queries";
import { Timeline } from "@/features/interactions/components/timeline";
import { RouteMiniMap } from "@/features/routes/components/route-mini-map";
import { StopRow } from "@/features/routes/components/stop-row";
import { getTodayRoute } from "@/features/routes/queries";
import { getSettings } from "@/features/settings/queries";
import { TaskRow } from "@/features/tasks/components/task-row";
import { greeting, longDay } from "@/lib/utils/dates";
import { duration, miles, pluralize } from "@/lib/utils/format";

export const metadata: Metadata = { title: "Home" };

export default async function DashboardPage() {
  const [settings, metrics, route, tasks, activity] = await Promise.all([
    getSettings(),
    getDashboardMetrics(),
    getTodayRoute(),
    getUpcomingTasks(5),
    getActivity({ limit: 5 }),
  ]);
  const tz = settings.timezone;
  const now = new Date();
  const firstName = settings.displayName?.split(/\s+/)[0];
  const nextStops = route?.stops.filter((s) => s.status === "pending") ?? [];
  const territory = [route?.name, settings.defaultCity].filter(Boolean).join(", ");

  return (
    <Screen>
      <div className="flex flex-col gap-[18px]">
        <header className="flex items-start justify-between">
          <div className="flex flex-col gap-1">
            <div className="text-[13px] text-subtle">{longDay(now, tz)}</div>
            <h1 className="text-page font-semibold leading-[1.15]">
              {greeting(tz, now)}
              {firstName ? `, ${firstName}` : ""}
            </h1>
            <Link href={route ? `/routes/${route.id}` : "/routes"} className="mt-0.5 flex items-center gap-[5px] text-[13px] text-muted-foreground">
              <MapPin className="size-3.5" strokeWidth={1.75} aria-hidden />
              {territory || "Plan today's route"}
              <ChevronDown className="size-3.5" strokeWidth={1.75} aria-hidden />
            </Link>
          </div>
          <AccountButton name={settings.displayName} />
        </header>

        <MetricsGrid m={metrics} visited={route?.visitedCount ?? 0} totalStops={route?.stops.length ?? 0} />

        <Section
          title="Today's route"
          action={
            <span className="flex items-baseline gap-3">
              <Link href="/plan" className="text-[13px] font-medium text-primary hover:text-primary-hover">
                Plan tomorrow
              </Link>
              {route ? (
                <Link href={`/routes/${route.id}`} className="text-[13px] text-muted-foreground hover:text-foreground">
                  Edit
                </Link>
              ) : null}
            </span>
          }
          className="gap-2.5"
        >
          {route && route.stops.length ? (
            <Link href={`/routes/${route.id}`} className="overflow-hidden rounded-lg border border-border bg-card">
              <RouteMiniMap stops={route.stops} polyline={route.summary?.polyline ?? null} />
              <div className="flex items-center gap-3 px-3.5 py-2.5 text-[13px] text-muted-foreground">
                <span className="font-medium text-foreground">{pluralize(route.stops.length, "stop")}</span>
                {route.summary ? <span className="tnum">{miles(route.summary.distanceMeters)} {settings.travelMode}</span> : null}
                {route.remainingSeconds != null && nextStops.length ? <span className="tnum">{duration(route.remainingSeconds, { approx: true })} left</span> : null}
              </div>
            </Link>
          ) : (
            <EmptyState icon={RouteIcon} title="No route planned" body="Pick businesses on the map to build today's route." action={{ label: "Open map", href: "/map" }} />
          )}
        </Section>

        {nextStops.length ? (
          <Section title="Next up" action={{ label: `All ${nextStops.length}`, href: `/routes/${route!.id}` }} className="gap-1.5">
            <div className="flex flex-col">
              {nextStops.slice(0, 3).map((s) => (
                <StopRow key={s.id} stop={s} tz={tz} />
              ))}
            </div>
          </Section>
        ) : null}

        <Section title="Upcoming tasks" action={{ label: "All", href: "/tasks" }} className="gap-1.5">
          {tasks.length ? (
            <div className="flex flex-col">
              {tasks.map((t) => (
                <TaskRow key={t.id} task={t} tz={tz} compact />
              ))}
            </div>
          ) : (
            <p className="text-[13px] text-subtle">Nothing scheduled.</p>
          )}
        </Section>

        <Section title="Recent activity" className="gap-3">
          {activity.length ? <Timeline items={activity} tz={tz} showBusiness /> : <p className="text-[13px] text-subtle">No activity yet.</p>}
        </Section>

        {/* Spacer so the floating CTA never covers the last row. */}
        <div aria-hidden className="h-16 lg:hidden" />
      </div>

      <Link
        href="/map"
        className="fixed inset-x-4 z-20 flex h-[52px] items-center justify-center gap-2 rounded-xl bg-primary text-[16px] font-semibold text-primary-foreground shadow-fab hover:bg-primary-hover lg:static lg:mt-6 lg:inline-flex lg:px-6"
        style={{ bottom: "calc(var(--nav-height) + var(--safe-bottom) + 16px)" }}
      >
        <Navigation className="size-[18px]" strokeWidth={2} aria-hidden />
        Start Prospecting
      </Link>
    </Screen>
  );
}
