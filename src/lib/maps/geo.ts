export type LatLng = { lat: number; lng: number };

/** Great-circle distance in meters. Used for list sorting and as the no-key fallback. */
export function haversine(a: LatLng, b: LatLng): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** External Google Maps navigation (MVP): universal directions URL. */
export function directionsUrl(
  dest: { lat?: number | null; lng?: number | null; placeId?: string | null; address?: string | null; name?: string | null },
  mode: "walking" | "driving" = "driving",
): string | null {
  const params = new URLSearchParams({ api: "1", travelmode: mode });
  if (dest.lat != null && dest.lng != null) params.set("destination", `${dest.lat},${dest.lng}`);
  else if (dest.address) params.set("destination", [dest.name, dest.address].filter(Boolean).join(", "));
  else return null;
  if (dest.placeId) params.set("destination_place_id", dest.placeId);
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/** Multi-stop directions (route planner "Navigate route"); Google allows up to 9 waypoints. */
export function multiStopDirectionsUrl(stops: LatLng[], mode: "walking" | "driving" = "walking"): string | null {
  if (!stops.length) return null;
  const last = stops[stops.length - 1]!;
  const params = new URLSearchParams({ api: "1", travelmode: mode, destination: `${last.lat},${last.lng}` });
  const waypoints = stops.slice(0, -1).slice(0, 9);
  if (waypoints.length) params.set("waypoints", waypoints.map((s) => `${s.lat},${s.lng}`).join("|"));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
