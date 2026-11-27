import "server-only";
import type { LatLng } from "./geo";

/**
 * Google Geocoding API for imported addresses. Server key only; returns null for every
 * address when it's missing or a lookup fails, so an import never blocks on geocoding.
 */
export async function geocode(address: string, signal?: AbortSignal): Promise<(LatLng & { placeId: string | null }) | null> {
  const key = process.env.GOOGLE_MAPS_SERVER_KEY;
  if (!key || !address.trim()) return null;
  const url = `https://maps.googleapis.com/maps/api/geocode/json?${new URLSearchParams({ address, key })}`;
  try {
    const res = await fetch(url, { signal: signal ?? AbortSignal.timeout(8000), cache: "no-store" });
    if (!res.ok) return null;
    const json = (await res.json()) as { status: string; results?: { geometry: { location: LatLng }; place_id?: string }[] };
    const hit = json.status === "OK" ? json.results?.[0] : undefined;
    return hit ? { lat: hit.geometry.location.lat, lng: hit.geometry.location.lng, placeId: hit.place_id ?? null } : null;
  } catch {
    return null;
  }
}

/** Geocodes many addresses with bounded concurrency (Google allows 50 QPS). Index-aligned results. */
export async function geocodeAll(addresses: (string | null)[], concurrency = 10, budgetMs = 120_000) {
  const out: Awaited<ReturnType<typeof geocode>>[] = addresses.map(() => null);
  if (!process.env.GOOGLE_MAPS_SERVER_KEY) return out;
  const deadline = Date.now() + budgetMs;
  let next = 0;
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (next < addresses.length && Date.now() < deadline) {
        const i = next++;
        const a = addresses[i];
        if (a) out[i] = await geocode(a);
      }
    }),
  );
  return out;
}

export const canGeocode = () => Boolean(process.env.GOOGLE_MAPS_SERVER_KEY);

export type Area = { label: string; city: string | null; state: string | null; bounds: { north: number; south: number; east: number; west: number }; center: LatLng };

/**
 * A town or neighborhood typed by the user → its name parts and boundary rectangle
 * (Geocoding `bounds`, else `viewport`). Null when Google can't find it.
 */
export async function geocodeArea(text: string): Promise<Area | null> {
  const key = process.env.GOOGLE_MAPS_SERVER_KEY;
  if (!key || !text.trim()) return null;
  const url = `https://maps.googleapis.com/maps/api/geocode/json?${new URLSearchParams({ address: text, components: "country:US", key })}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!res.ok) return null;
    type Box = { northeast: LatLng; southwest: LatLng };
    const json = (await res.json()) as {
      status: string;
      results?: {
        formatted_address: string;
        address_components: { long_name: string; short_name: string; types: string[] }[];
        geometry: { location: LatLng; bounds?: Box; viewport: Box };
      }[];
    };
    const r = json.status === "OK" ? json.results?.[0] : undefined;
    if (!r) return null;
    const part = (t: string, short = false) => r.address_components.find((c) => c.types.includes(t))?.[short ? "short_name" : "long_name"] ?? null;
    const box = r.geometry.bounds ?? r.geometry.viewport;
    return {
      label: r.formatted_address.replace(/, USA$/, ""),
      city: part("locality") ?? part("sublocality") ?? part("neighborhood") ?? part("administrative_area_level_3"),
      state: part("administrative_area_level_1", true),
      bounds: { north: box.northeast.lat, east: box.northeast.lng, south: box.southwest.lat, west: box.southwest.lng },
      center: r.geometry.location,
    };
  } catch {
    return null;
  }
}
