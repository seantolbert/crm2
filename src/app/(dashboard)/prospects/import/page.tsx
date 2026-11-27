import type { Metadata } from "next";
import { Screen } from "@/components/layout/screen";
import { ImportWizard } from "@/features/import/components/import-wizard";
import type { Existing } from "@/features/import/logic";
import { getSettings } from "@/features/settings/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Import businesses" };

/** CSV import (1g/1h). Existing businesses come down as duplicate keys only. */
export default async function ImportPage() {
  const supabase = await createClient();
  const [{ data }, settings] = await Promise.all([
    supabase.from("businesses").select("id, name, phone, website, postal_code, google_place_id").limit(20000),
    getSettings(),
  ]);
  const existing: Existing[] = data ?? [];
  return (
    <Screen className="lg:max-w-[640px]">
      <ImportWizard existing={existing} defaultCity={settings.defaultCity} />
    </Screen>
  );
}
