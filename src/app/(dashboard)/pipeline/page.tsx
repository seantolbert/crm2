import { SquareKanban } from "lucide-react";
import type { Metadata } from "next";
import { Screen } from "@/components/layout/screen";
import { EmptyState } from "@/components/shared/empty-state";
import { Board } from "@/features/pipeline/components/board";
import { openTotals } from "@/features/pipeline/logic";
import { getPipeline } from "@/features/pipeline/queries";
import { getProducts } from "@/features/products/queries";
import { getSettings } from "@/features/settings/queries";
import { money, moneyCompact, pluralize } from "@/lib/utils/format";

export const metadata: Metadata = { title: "Pipeline" };

/** Deals by stage. */
export default async function PipelinePage() {
  const [deals, settings, products] = await Promise.all([getPipeline(), getSettings(), getProducts()]);
  const t = openTotals(deals);
  return (
    <Screen className="lg:max-w-none">
      <div className="flex flex-col gap-4">
        <header className="flex flex-col gap-1">
          <h1 className="flex items-baseline gap-2">
            <span className="text-page font-semibold tracking-[-0.025em]">Pipeline</span>
            <span className="font-mono text-body font-medium text-subtle tnum">{t.count}</span>
          </h1>
          {t.count ? (
            <p className="text-[13.5px] text-muted-foreground tnum">
              <span className="font-semibold text-foreground">{moneyCompact(t.value)}</span> open across {pluralize(t.count, "deal")}
              {t.monthly ? ` · ${money(t.monthly)}/mo recurring` : ""}
            </p>
          ) : null}
        </header>
        {deals.length ? (
          <Board deals={deals} tz={settings.timezone} products={products} />
        ) : (
          <EmptyState icon={SquareKanban} title="No deals yet" body="Set a stage past Prospect when you log a visit, and the deal shows up here." action={{ label: "Open prospects", href: "/prospects" }} />
        )}
      </div>
    </Screen>
  );
}
