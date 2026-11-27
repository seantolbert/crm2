import { MapPinOff } from "lucide-react";
import type { Metadata } from "next";
import { Screen } from "@/components/layout/screen";
import { EmptyState } from "@/components/shared/empty-state";
import { getDirectory } from "@/features/businesses/queries";
import { TerritoryMap, type MapRoute } from "@/features/map/components/territory-map";
import { getTodayRoute } from "@/features/routes/queries";
import { getProducts } from "@/features/products/queries";
import { getSettings } from "@/features/settings/queries";

export const metadata: Metadata = { title: "Map" };

/** Territory map (1c). `?b=<business id>` opens with that business selected. */
export default async function MapPage(props: PageProps<"/map">) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY;
  if (!apiKey) {
    return (
      <Screen>
        <EmptyState
          className="mt-10"
          icon={MapPinOff}
          title="Map isn't set up"
          body="Add NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY to .env.local and restart the dev server."
        />
      </Screen>
    );
  }
  const [{ rows }, today, settings, search, products] = await Promise.all([getDirectory(), getTodayRoute(), getSettings(), props.searchParams, getProducts()]);
  const route: MapRoute | null = today
    ? {
        polyline: today.summary?.polyline ?? null,
        stops: today.stops.map((s) => ({
          stopId: s.id,
          businessId: s.business.id,
          order: s.order,
          status: s.status,
          lat: s.business.lat,
          lng: s.business.lng,
        })),
      }
    : null;
  return (
    <TerritoryMap
      apiKey={apiKey}
      mapId={process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID"}
      rows={rows}
      route={route}
      travelMode={settings.travelMode}
      tz={settings.timezone}
      initialSelected={typeof search.b === "string" ? search.b : null}
      products={products}
    />
  );
}
