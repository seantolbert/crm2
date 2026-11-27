import { Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Screen } from "@/components/layout/screen";
import { Directory } from "@/features/businesses/components/directory";
import { NewBusinessButton } from "@/features/businesses/components/edit-sheets";
import { getDirectory } from "@/features/businesses/queries";
import { getProducts } from "@/features/products/queries";
import { getSettings } from "@/features/settings/queries";

export const metadata: Metadata = { title: "Prospects" };

/** Prospect directory (1f). */
export default async function ProspectsPage() {
  const [{ rows, truncated }, settings, products] = await Promise.all([getDirectory(), getSettings(), getProducts()]);
  return (
    <Screen>
      <div className="flex flex-col gap-3">
        <header className="flex items-center justify-between">
          <h1 className="flex items-baseline gap-2">
            <span className="text-page font-semibold tracking-[-0.025em]">Prospects</span>
            <span className="font-mono text-body font-medium text-subtle tnum">{rows.length.toLocaleString()}</span>
          </h1>
          <span className="flex items-center gap-2">
            <Link href="/find" aria-label="Find businesses" className="flex size-10 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:bg-elevated hover:text-foreground">
              <Search className="size-[18px]" strokeWidth={1.75} />
            </Link>
          <NewBusinessButton defaults={{ city: settings.defaultCity, state: settings.defaultState }} products={products} />
          </span>
        </header>
        <Directory rows={rows} tz={settings.timezone} truncated={truncated} products={products} />
      </div>
    </Screen>
  );
}
