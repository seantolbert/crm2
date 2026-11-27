import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Screen } from "@/components/layout/screen";
import { Section } from "@/components/shared/section";
import { FindScreen } from "@/features/find/components/find-screen";
import type { Existing } from "@/features/find/logic";
import { getProducts } from "@/features/products/queries";
import { productLabel } from "@/features/products/types";
import { getSettings } from "@/features/settings/queries";
import { createClient } from "@/lib/supabase/server";
import { ago } from "@/lib/utils/dates";

export const metadata: Metadata = { title: "Find businesses" };

/** Find: search a town for each product's buyers and add them as prospects. */
export default async function FindPage(props: PageProps<"/find">) {
  const search = await props.searchParams;
  const supabase = await createClient();
  const [products, settings, { data: existing }, { data: history }] = await Promise.all([
    getProducts(),
    getSettings(),
    supabase.from("businesses").select("id, name, phone, website, postal_code, google_place_id").limit(20000),
    supabase.from("prospect_searches").select("id, town, product_id, found, added, searched_at").order("searched_at", { ascending: false }).limit(12),
  ]);
  const byId = new Map(products.map((p) => [p.id, p]));
  const defaultTown = [settings.defaultCity, settings.defaultState].filter(Boolean).join(", ");
  const next = search.next === "plan" ? "/plan?step=route" : undefined;

  return (
    <Screen className="lg:max-w-[720px]">
      <nav className="-mx-2 flex h-11 items-center">
        <Link href={next ? "/plan" : "/prospects"} className="flex min-h-11 items-center gap-0.5 pr-3 text-[15px] text-muted-foreground hover:text-foreground">
          <ChevronLeft className="size-[22px]" strokeWidth={1.75} aria-hidden />
          {next ? "Plan" : "Prospects"}
        </Link>
      </nav>
      <div className="flex flex-col gap-4 pt-1.5">
        <header className="flex flex-col gap-1">
          <h1 className="text-page font-semibold tracking-[-0.025em]">Find businesses</h1>
          <p className="text-[13.5px] text-muted-foreground">Search a town for the businesses each product is for. Nothing is saved until you add them.</p>
        </header>
        <FindScreen
          products={products}
          existing={(existing ?? []) as Existing[]}
          tz={settings.timezone}
          defaultTown={defaultTown}
          apiKey={process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY ?? null}
          mapId={process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID"}
          next={next}
        />
        {history?.length ? (
          <Section title="Recent searches" className="gap-1.5">
            <ul className="flex flex-col">
              {history.map((h) => {
                const p = h.product_id ? byId.get(h.product_id) : null;
                return (
                  <li key={h.id} className="flex items-baseline gap-2 border-b border-divider py-2 text-[13.5px] last:border-b-0">
                    <span className="min-w-0 flex-1 truncate">
                      {h.town}
                      <span className="text-subtle"> · {p ? productLabel(p) : "deleted product"}</span>
                    </span>
                    <span className="flex-none text-meta text-subtle tnum">
                      {h.added ? `${h.added} added of ${h.found}` : `${h.found} found`} · {ago(new Date(h.searched_at), settings.timezone)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Section>
        ) : null}
      </div>
    </Screen>
  );
}
