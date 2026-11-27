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
