import { Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Screen } from "@/components/layout/screen";
import { EmptyState } from "@/components/shared/empty-state";
import { MetricCard } from "@/components/shared/metric-card";
import { ONBOARDING_LABEL } from "@/config/domain";
import { ClientSheet } from "@/features/clients/components/client-sheet";
import { CLIENT_STATUS_LABEL, clientFigures, type ClientStatus } from "@/features/clients/logic";
import { getClients } from "@/features/clients/queries";
import { getSettings } from "@/features/settings/queries";
import { cn } from "@/lib/utils/cn";
import { ago } from "@/lib/utils/dates";
import { money, moneyCompact } from "@/lib/utils/format";

export const metadata: Metadata = { title: "Clients" };

const ONBOARDING_TONE = { not_started: "var(--warning)", in_progress: "var(--stage-contacted)", complete: "var(--success)" } as const;

/** Clients: who's paying, who still owes, and onboarding progress. */
export default async function ClientsPage(props: PageProps<"/clients">) {
  const search = await props.searchParams;
  const view: ClientStatus = search.status === "paused" || search.status === "churned" ? search.status : "active";
  const [clients, settings] = await Promise.all([getClients(), getSettings()]);
  const tz = settings.timezone;
  const withFigures = clients.map((c) => ({ ...c, fig: clientFigures(c) }));
  const total = withFigures.reduce((s, c) => ({ mrr: s.mrr + c.fig.mrr, outstanding: s.outstanding + c.fig.outstanding }), { mrr: 0, outstanding: 0 });
  const shown = withFigures.filter((c) => c.status === view);
  const count = (s: ClientStatus) => clients.filter((c) => c.status === s).length;

  return (
    <Screen className="lg:max-w-[640px]">
      <div className="flex flex-col gap-4">
        <h1 className="flex items-baseline gap-2">
          <span className="text-page font-semibold tracking-[-0.025em]">Clients</span>
          <span className="font-mono text-body font-medium text-subtle tnum">{count("active")}</span>
        </h1>

        {clients.length ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              <MetricCard label="MRR" value={moneyCompact(total.mrr)} accent foot={`${count("active")} active`} />
              <MetricCard label="Outstanding" value={moneyCompact(total.outstanding)} foot={total.outstanding ? "Unpaid project balances" : "All paid up"} />
            </div>

            <nav aria-label="Client status" className="flex gap-[3px] rounded-md border border-border bg-background p-[3px]">
              {(["active", "paused", "churned"] as const).map((s) => (
                <Link
                  key={s}
                  href={s === "active" ? "/clients" : `/clients?status=${s}`}
                  aria-current={view === s ? "page" : undefined}
                  className={cn("flex h-[34px] flex-1 items-center justify-center gap-1.5 rounded-[7px] text-[13.5px]", view === s ? "bg-elevated font-semibold" : "font-medium text-muted-foreground hover:text-foreground")}
                >
                  {CLIENT_STATUS_LABEL[s]}
                  <span className="font-mono text-label text-subtle tnum">{count(s)}</span>
                </Link>
              ))}
            </nav>

            {shown.length ? (
              <ul className="flex flex-col">
                {shown.map((c) => (
                  <li key={c.id}>
                    <Link href={`/clients?${view === "active" ? "" : `status=${view}&`}client=${c.id}`} scroll={false} className="flex flex-col gap-[5px] border-b border-divider py-[11px] hover:bg-card/60">
                      <span className="flex items-baseline gap-2">
                        <span className="min-w-0 flex-1 truncate text-name font-semibold">{c.name}</span>
                        <span className="font-mono text-body font-medium tnum">
                          {c.fig.mrr ? (
                            <>
                              {money(c.fig.mrr)}
                              <span className="text-meta text-subtle">/mo</span>
                            </>
                          ) : null}
                        </span>
                      </span>
                      <span className="flex items-center gap-2 text-meta">
                        <span className="inline-flex items-center gap-[5px] font-medium" style={{ color: ONBOARDING_TONE[c.onboarding] }}>
                          <span className="size-[5px] rounded-full" style={{ background: ONBOARDING_TONE[c.onboarding] }} />
                          {ONBOARDING_LABEL[c.onboarding]}
                        </span>
                        <span className="truncate text-subtle">{[c.industry, `since ${ago(new Date(c.since), tz)}`].filter(Boolean).join(" · ")}</span>
                        {c.fig.outstanding ? <span className="ml-auto flex-none font-medium text-warning tnum">{money(c.fig.outstanding)} due</span> : null}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-4 text-center text-[13px] text-subtle">No {CLIENT_STATUS_LABEL[view].toLowerCase()} clients.</p>
            )}
          </>
        ) : (
          <EmptyState icon={Users} title="No clients yet" body="Move a deal to Won in the pipeline and the business becomes a client here." action={{ label: "Open pipeline", href: "/pipeline" }} />
        )}
      </div>
      <ClientSheet clients={clients} tz={tz} />
    </Screen>
  );
}
