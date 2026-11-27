import { ChevronRight, Package } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Screen } from "@/components/layout/screen";
import { getSettings } from "@/features/settings/queries";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const s = await getSettings();
  return (
    <Screen>
      <h1 className="text-page font-semibold">Settings</h1>
      <p className="mt-1 text-[13.5px] text-muted-foreground">Defaults for new deals, your territory and route timing.</p>
      <Link href="/settings/products" className="mt-5 flex items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-3 hover:bg-elevated">
        <Package className="size-[18px] text-muted-foreground" strokeWidth={1.75} aria-hidden />
        <span className="flex flex-1 flex-col gap-0.5">
          <span className="text-name font-semibold">Products</span>
          <span className="text-meta text-subtle">What you sell, who buys it, and its prices</span>
        </span>
        <ChevronRight className="size-4 text-subtle" strokeWidth={1.75} aria-hidden />
      </Link>
      <SettingsForm
        initial={{
          display_name: s.displayName ?? "",
          default_city: s.defaultCity ?? "",
          default_state: s.defaultState ?? "",
          default_deal_value: s.defaultDealValue,
          default_monthly_value: s.defaultMonthlyValue,
          timezone: s.timezone,
          travel_mode: s.travelMode,
          visit_minutes: s.visitMinutes,
          start_address: s.startAddress ?? "",
          field_hours: s.fieldHours,
        }}
        timezones={Intl.supportedValuesOf("timeZone")}
      />
    </Screen>
  );
}
