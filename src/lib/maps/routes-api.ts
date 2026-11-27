import "server-only";
import { haversine, type LatLng } from "./geo";

/**
 * Google Routes API (computeRoutes) with a short in-memory cache keyed by the exact
 * stop coordinates, so a route is recomputed only when it changes. Without a
 * server key it falls back to straight-line distances and no durations.
 */
export type RouteLeg = { distanceMeters: number; durationSeconds: number | null };
export type RouteSummary = {
  distanceMeters: number;
  durationSeconds: number | null;
  legs: RouteLeg[];
  polyline: string | null;
  source: "routes_api" | "straight_line";
};

const CACHE_TTL_MS = 15 * 60 * 1000;
const cache = new Map<string, { at: number; value: RouteSummary }>();

const parseSeconds = (d: string | undefined) => (d ? Number(d.replace(/s$/, "")) : null);

export async function computeRoute(points: LatLng[], mode: "walking" | "driving"): Promise<RouteSummary | null> {
  if (points.length < 2) return null;
  const key = `${mode}:${points.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join(";")}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;

  const apiKey = process.env.GOOGLE_MAPS_SERVER_KEY;
  let value: RouteSummary | null = null;
  if (apiKey && points.length <= 27) {
    value = await fetchRoutes(points, mode, apiKey).catch((error) => {
      console.warn("Routes API failed, using straight-line distances:", error);
      return null;
    });
  }
  value ??= straightLine(points);
  cache.set(key, { at: Date.now(), value });
  return value;
}

function straightLine(points: LatLng[]): RouteSummary {
  const legs = points.slice(1).map((p, i) => ({ distanceMeters: haversine(points[i]!, p), durationSeconds: null }));
  return { distanceMeters: legs.reduce((s, l) => s + l.distanceMeters, 0), durationSeconds: null, legs, polyline: null, source: "straight_line" };
}

const waypoint = (p: LatLng) => ({ location: { latLng: { latitude: p.lat, longitude: p.lng } } });

async function fetchRoutes(points: LatLng[], mode: "walking" | "driving", apiKey: string): Promise<RouteSummary | null> {
  const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.legs.distanceMeters,routes.legs.duration,routes.polyline.encodedPolyline",
    },
    body: JSON.stringify({
      origin: waypoint(points[0]!),
      destination: waypoint(points[points.length - 1]!),
      intermediates: points.slice(1, -1).map(waypoint),
      travelMode: mode === "walking" ? "WALK" : "DRIVE",
      ...(mode === "driving" ? { routingPreference: "TRAFFIC_UNAWARE" } : {}),
    }),
    signal: AbortSignal.timeout(6000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Routes API ${res.status}`);
  const json = (await res.json()) as {
    routes?: { distanceMeters?: number; duration?: string; legs?: { distanceMeters?: number; duration?: string }[]; polyline?: { encodedPolyline?: string } }[];
  };
  const r = json.routes?.[0];
  if (!r) return null;
  return {
    distanceMeters: r.distanceMeters ?? 0,
    durationSeconds: parseSeconds(r.duration),
    legs: (r.legs ?? []).map((l) => ({ distanceMeters: l.distanceMeters ?? 0, durationSeconds: parseSeconds(l.duration) })),
    polyline: r.polyline?.encodedPolyline ?? null,
    source: "routes_api",
  };
}

/** Optimized stop order via Routes API (optimizeWaypointOrder). Returns indexes into `intermediates`. */
export async function optimizeOrder(origin: LatLng, stops: LatLng[], mode: "walking" | "driving"): Promise<number[] | null> {
  const apiKey = process.env.GOOGLE_MAPS_SERVER_KEY;
  if (!apiKey || stops.length < 3 || stops.length > 25) return null;
  const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": apiKey, "X-Goog-FieldMask": "routes.optimizedIntermediateWaypointIndex" },
    body: JSON.stringify({
      origin: waypoint(origin),
      destination: waypoint(stops[stops.length - 1]!),
      intermediates: stops.slice(0, -1).map(waypoint),
      travelMode: mode === "walking" ? "WALK" : "DRIVE",
      optimizeWaypointOrder: true,
    }),
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { routes?: { optimizedIntermediateWaypointIndex?: number[] }[] };
  const idx = json.routes?.[0]?.optimizedIntermediateWaypointIndex;
  return idx ? [...idx, stops.length - 1] : null;
}
