import type { Metadata } from "next";
import Link from "next/link";
import { Screen } from "@/components/layout/screen";
import { MetricCard } from "@/components/shared/metric-card";
import { Section } from "@/components/shared/section";
import { STAGE_META, type Stage } from "@/config/domain";
import { BarList, ColumnChart } from "@/features/analytics/components/charts";
import { funnelSteps, RANGE_LABEL, RANGES, rangeDates, sixMonthsFrom, winRate, type Range } from "@/features/analytics/logic";
import { getSeries, getSummary } from "@/features/analytics/queries";
import { getSettings } from "@/features/settings/queries";
import { cn } from "@/lib/utils/cn";
import { money, moneyCompact, pluralize } from "@/lib/utils/format";

export const metadata: Metadata = { title: "Analytics" };

const pct = (n: number | null) => (n == null ? "—" : `${Math.round(n * 100)}%`);
const shortDate = (key: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...opts }).format(new Date(`${key}T12:00:00Z`));

/** Analytics: activity and revenue over a chosen period. All figures use the dashboard's definitions. */
export default async function AnalyticsPage(props: PageProps<"/analytics">) {
  const search = await props.searchParams;
  const range: Range = RANGES.includes(search.range as Range) ? (search.range as Range) : "30d";
  const { timezone: tz } = await getSettings();
  const { from, to } = rangeDates(range, tz);
  const [summary, visits, industries, mrr] = await Promise.all([
    getSummary(from, to),
    getSeries("visits_by_week", from, to),
    getSeries("deals_by_industry", from, to),
    getSeries("mrr_by_month", sixMonthsFrom(tz), to),
  ]);
  const rate = winRate(summary.wonCount, summary.lostCount);
  const steps = funnelSteps(summary.funnel).filter((s) => s.stage !== "prospect");

  return (
    <Screen className="lg:max-w-[880px]">
      <div className="flex flex-col gap-5">
        <header className="flex flex-col gap-3">
          <h1 className="text-page font-semibold tracking-[-0.025em]">Analytics</h1>
          <nav aria-label="Period" className="flex gap-[3px] rounded-md border border-border bg-background p-[3px] lg:max-w-[360px]">
            {RANGES.map((r) => (
              <Link
                key={r}
                href={r === "30d" ? "/analytics" : `/analytics?range=${r}`}
                aria-current={range === r ? "page" : undefined}
                className={cn("flex h-[34px] flex-1 items-center justify-center rounded-[7px] text-[13.5px]", range === r ? "bg-elevated font-semibold" : "font-medium text-muted-foreground hover:text-foreground")}
              >
                {RANGE_LABEL[r]}
              </Link>
            ))}
          </nav>
        </header>

        <div className="grid grid-cols-2 gap-2 lg:grid-cols-3">
          <MetricCard label="Visits" value={summary.visits.toLocaleString()} foot={RANGE_LABEL[range].toLowerCase()} />
          <MetricCard label="Won" value={moneyCompact(summary.wonValue)} foot={pluralize(summary.wonCount, "deal")} />
          <MetricCard label="Win rate" value={pct(rate)} foot={summary.wonCount + summary.lostCount ? `${summary.wonCount} won · ${summary.lostCount} lost` : "No deals closed"} />
          <MetricCard label="Collected" value={moneyCompact(summary.collected)} foot={summary.outstanding ? `${moneyCompact(summary.outstanding)} outstanding` : "Nothing outstanding"} />
          <MetricCard label="MRR" value={moneyCompact(summary.mrr)} accent foot="Active clients" />
          <MetricCard label="Open pipeline" value={moneyCompact(summary.pipelineValue)} foot="All open deals" />
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <Section title="Visits per week" className="rounded-xl border border-border bg-card p-4">
            <ColumnChart
              points={visits.map((p) => ({
                label: p.label,
                value: p.value,
                tick: shortDate(p.label, { month: "short", day: "numeric" }),
                full: `Week of ${shortDate(p.label, { month: "short", day: "numeric" })}`,
              }))}
              format={(n) => n.toLocaleString()}
              periodHead="Week"
              valueHead="Visits"
              empty="No visits logged in this period."
            />
          </Section>

          <Section title="MRR" action={<span className="text-label text-subtle">Last 6 months</span>} className="rounded-xl border border-border bg-card p-4">
            <ColumnChart
              points={mrr.map((p) => ({
                label: p.label,
                value: p.value,
                tick: shortDate(`${p.label}-01`, { month: "short" }),
                full: shortDate(`${p.label}-01`, { month: "long", year: "numeric" }),
              }))}
              format={(n) => moneyCompact(n)}
              periodHead="Month"
              valueHead="MRR"
              empty="No recurring revenue yet. It starts when a deal with a monthly value is won."
            />
          </Section>

          <Section title="Funnel" action={<span className="text-label text-subtle">Deals reaching each stage</span>} className="rounded-xl border border-border bg-card p-4">
            {steps.some((s) => s.reached) ? (
              <BarList
                rows={steps.map((s) => ({
                  label: STAGE_META[s.stage as Stage]?.label ?? s.stage,
                  value: s.reached,
                  dot: STAGE_META[s.stage as Stage]?.color,
                  note: s.conversion == null ? null : pct(s.conversion),
                }))}
                format={(n) => n.toLocaleString()}
                labelHead="Stage"
                valueHead="Deals"
              />
            ) : (
              <p className="text-[13px] text-subtle">No deals yet.</p>
            )}
          </Section>

          <Section title="New deals by industry" className="rounded-xl border border-border bg-card p-4">
            {industries.length ? (
              <BarList
                rows={industries.slice(0, 8).map((p) => ({ label: p.label, value: p.value, note: p.secondary ? money(p.secondary) : null }))}
                format={(n) => n.toLocaleString()}
                labelHead="Industry"
                valueHead="Deals"
              />
            ) : (
              <p className="text-[13px] text-subtle">No deals started in this period.</p>
            )}
          </Section>
        </div>
        <p className="text-label text-subtle">
          {shortDate(from, { month: "short", day: "numeric", year: "numeric" })} – today. Funnel conversion is from the stage above. Win rate counts deals closed in the period.
        </p>
      </div>
    </Screen>
  );
}
