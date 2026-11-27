import { type Stage } from "@/config/domain";
import { industryGroup, matchesQuery, type DirectoryRow } from "@/features/businesses/directory";

export type MapFilters = {
  unvisited: boolean;
  industry: string | null;
  stages: Stage[]; // empty = every stage
  highOnly: boolean;
  noSiteOnly: boolean;
  productId: string | null;
};

export const DEFAULT_FILTERS: MapFilters = { unvisited: false, industry: null, stages: [], highOnly: false, noSiteOnly: false, productId: null };

/** Filters behind the sliders button (the chips row shows the rest). */
export const sheetFilterCount = (f: MapFilters) => (f.stages.length ? 1 : 0) + (f.highOnly ? 1 : 0) + (f.noSiteOnly ? 1 : 0) + (f.productId ? 1 : 0);

export function matchesMapFilters(r: DirectoryRow, f: MapFilters): boolean {
  if (f.unvisited && r.visitedAt) return false;
  if (f.industry && industryGroup(r.industry)?.toLowerCase() !== f.industry.toLowerCase()) return false;
  if (f.stages.length && !f.stages.includes(r.stage)) return false;
  if (f.highOnly && r.priority !== "high") return false;
  if (f.noSiteOnly && r.website && r.assessment !== "no_website") return false;
  if (f.productId && r.productId !== f.productId) return false;
  return true;
}

export type Bounds = { north: number; south: number; east: number; west: number };

export function inBounds(lat: number, lng: number, b: Bounds): boolean {
  if (lat < b.south || lat > b.north) return false;
  // Bounds that cross the antimeridian have west > east.
  return b.west <= b.east ? lng >= b.west && lng <= b.east : lng >= b.west || lng <= b.east;
}

/** Smallest box around the points, padded so edge pins aren't under the overlays. Null when empty. */
export function boundsOf(points: { lat: number; lng: number }[], pad = 0.15): Bounds | null {
  if (!points.length) return null;
  let north = -90, south = 90, east = -180, west = 180;
  for (const p of points) {
    north = Math.max(north, p.lat);
    south = Math.min(south, p.lat);
    east = Math.max(east, p.lng);
    west = Math.min(west, p.lng);
  }
  // At least ~300 m across so a single business doesn't zoom to street level.
  const dLat = Math.max(north - south, 0.003) * pad + (north - south < 0.003 ? (0.003 - (north - south)) / 2 : 0);
  const dLng = Math.max(east - west, 0.004) * pad + (east - west < 0.004 ? (0.004 - (east - west)) / 2 : 0);
  return { north: north + dLat, south: south - dLat, east: east + dLng, west: west - dLng };
}

/** Business search in the map's search box: located matches first, best (prefix) name matches on top. */
export function searchMap(rows: DirectoryRow[], q: string, limit = 6): DirectoryRow[] {
  const t = q.trim().toLowerCase();
  if (!t) return [];
  return rows
    .filter((r) => r.lat != null && r.lng != null && matchesQuery(r, q))
    .sort((a, b) => Number(!a.name.toLowerCase().startsWith(t)) - Number(!b.name.toLowerCase().startsWith(t)) || a.name.localeCompare(b.name))
    .slice(0, limit);
}
