import type { Metadata } from "next";
import { Screen } from "@/components/layout/screen";
import { Directory } from "@/features/businesses/components/directory";
import { NewBusinessButton } from "@/features/businesses/components/edit-sheets";
import { getDirectory } from "@/features/businesses/queries";
import { getSettings } from "@/features/settings/queries";

export const metadata: Metadata = { title: "Prospects" };

/** Prospect directory (1f). */
export default async function ProspectsPage() {
  const [{ rows, truncated }, settings] = await Promise.all([getDirectory(), getSettings()]);
  return (
    <Screen>
      <div className="flex flex-col gap-3">
        <header className="flex items-center justify-between">
          <h1 className="flex items-baseline gap-2">
            <span className="text-page font-semibold tracking-[-0.025em]">Prospects</span>
            <span className="font-mono text-body font-medium text-subtle tnum">{rows.length.toLocaleString()}</span>
          </h1>
          <NewBusinessButton defaults={{ city: settings.defaultCity, state: settings.defaultState }} />
        </header>
        <Directory rows={rows} tz={settings.timezone} truncated={truncated} />
      </div>
    </Screen>
  );
}
