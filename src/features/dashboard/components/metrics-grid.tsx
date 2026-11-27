"use client";
import Link from "next/link";
import { useState } from "react";
import { MetricCard } from "@/components/shared/metric-card";
import { money, moneyCompact, moneyDelta, pluralize } from "@/lib/utils/format";
import type { DashboardMetrics } from "../queries";

/**
 * 1b metric grid. The four designed cards stay as-is; "Details" expands a second
 * grid of identical cards with the remaining spec metrics.
 */
export function MetricsGrid({ m, visited, totalStops }: { m: DashboardMetrics; visited: number; totalStops: number }) {
  const [open, setOpen] = useState(false);
  const mrrDelta = m.mrr - m.mrrMonthStart;
  const dueToday = m.followupsDue - m.followupsOverdue;
  return (
    <>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <MetricCard label="Visited today" value={visited} suffix={totalStops ? ` / ${totalStops}` : undefined} progress={totalStops ? visited / totalStops : 0} />
        <MetricCard
          label="Follow-ups due"
          value={m.followupsDue}
          foot={
            m.followupsDue ? (
              <>
                {m.followupsOverdue ? <span className="text-warning">{m.followupsOverdue} overdue</span> : null}
                {m.followupsOverdue && dueToday ? " · " : null}
                {dueToday ? `${dueToday} today` : null}
              </>
            ) : (
              "None due"
            )
          }
        />
        <MetricCard label="Open pipeline" value={moneyCompact(m.openPipelineValue)} foot={pluralize(m.openDealCount, "deal")} />
        <MetricCard
          label="MRR"
          value={money(m.mrr)}
          accent
          foot={mrrDelta ? (<><span className={mrrDelta > 0 ? "text-success" : "text-destructive"}>{moneyDelta(mrrDelta)}</span> this month</>) : "No change this month"}
        />
      </div>
      <div className="-mt-1.5 mx-0.5 flex items-center justify-between text-label text-subtle">
        <span>
          {m.remainingInTerritory} {m.remainingInTerritory === 1 ? "prospect" : "prospects"} remaining{m.territoryCity ? " in territory" : ""}
        </span>
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="text-muted-foreground hover:text-foreground">
          {open ? "Hide" : "Details"}
        </button>
      </div>
      {open ? (
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <MetricCard label="Prospects visited" value={m.visitedProspects} suffix={` / ${m.totalProspects}`} progress={m.totalProspects ? m.visitedProspects / m.totalProspects : 0} />
          <MetricCard label="Won deals" value={m.wonDealCount} foot={`${moneyCompact(m.wonDealValue)} est. value`} />
          <MetricCard label="Collected" value={moneyCompact(m.collectedRevenue)} foot="Net of refunds" />
          <MetricCard label="Outstanding" value={moneyCompact(m.outstanding)} foot={<Link href="/analytics" className="text-muted-foreground hover:text-foreground">Analytics →</Link>} />
        </div>
      ) : null}
    </>
  );
}
