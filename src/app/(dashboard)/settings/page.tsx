import type { Metadata } from "next";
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
        }}
        timezones={Intl.supportedValuesOf("timeZone")}
      />
    </Screen>
  );
}
