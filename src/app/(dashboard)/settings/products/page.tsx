import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Screen } from "@/components/layout/screen";
import { ProductsManager } from "@/features/products/components/products-manager";
import { getProducts } from "@/features/products/queries";
import { getSettings } from "@/features/settings/queries";

export const metadata: Metadata = { title: "Products" };

/** What you sell, who buys it (search words for Find), and default prices for new deals. */
export default async function ProductsPage() {
  const [products, settings] = await Promise.all([getProducts(), getSettings()]);
  return (
    <Screen className="lg:max-w-[640px]">
      <nav className="-mx-2 flex h-11 items-center">
        <Link href="/settings" className="flex min-h-11 items-center gap-0.5 pr-3 text-[15px] text-muted-foreground hover:text-foreground">
          <ChevronLeft className="size-[22px]" strokeWidth={1.75} aria-hidden />
          Settings
        </Link>
      </nav>
      <div className="flex flex-col gap-4 pt-1.5">
        <header className="flex flex-col gap-1">
          <h1 className="text-page font-semibold tracking-[-0.025em]">Products</h1>
          <p className="text-[13.5px] leading-[1.45] text-muted-foreground">
            What you sell and who buys it. Businesses tagged with a product get its name and prices when a deal starts, and Find uses its search words.
          </p>
        </header>
        <ProductsManager products={products} defaults={{ oneTime: settings.defaultDealValue, monthly: settings.defaultMonthlyValue }} />
      </div>
    </Screen>
  );
}
