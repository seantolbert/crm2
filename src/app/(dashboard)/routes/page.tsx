import { ChevronRight, Route as RouteIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Screen } from "@/components/layout/screen";
import { EmptyState } from "@/components/shared/empty-state";
import { Section } from "@/components/shared/section";
import { getRecentRoutes, getTodayRoute } from "@/features/routes/queries";
import { getSettings } from "@/features/settings/queries";
import { routeTitle } from "@/lib/utils/dates";
import { pluralize } from "@/lib/utils/format";

export const metadata: Metadata = { title: "Routes" };

/** Opens today's route when there is one; otherwise explains how to start one and lists past routes. */
export default async function RoutesPage() {
  const today = await getTodayRoute();
  if (today) redirect(`/routes/${today.id}`);
  const [recent, { timezone }] = await Promise.all([getRecentRoutes(), getSettings()]);

  return (
    <Screen className="lg:max-w-[640px]">
      <div className="flex flex-col gap-[18px]">
        <h1 className="text-page font-semibold tracking-[-0.025em]">Routes</h1>
        <EmptyState icon={RouteIcon} title="No route today" body="Tap businesses on the map and choose Add to Route to plan today's stops." action={{ label: "Open map", href: "/map" }} />
        {recent.length ? (
          <Section title="Past routes" className="gap-1.5">
            <ul className="flex flex-col">
              {recent.map((r) => (
                <li key={r.id}>
                  <Link href={`/routes/${r.id}`} className="flex items-center gap-3 border-b border-divider py-3 last:border-b-0">
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-name font-semibold">{r.name ?? routeTitle(r.date, timezone)}</span>
                      <span className="text-meta text-subtle tnum">
                        {pluralize(r.stopCount, "stop")} · {r.visitedCount} visited
                      </span>
                    </span>
                    <ChevronRight className="size-4 text-subtle" strokeWidth={1.75} aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}
      </div>
    </Screen>
  );
}
