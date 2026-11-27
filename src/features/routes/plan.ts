import { priorityLevel } from "@/config/domain";
import type { DirectoryRow } from "@/features/businesses/directory";
import { haversine, type LatLng } from "@/lib/maps/geo";
import { orderStops } from "@/lib/maps/optimize";

/**
 * Evening route planning: which stops fit tomorrow, before Google orders them by real
 * travel time. Straight-line distance × a detour factor stands in for travel here, so the
 * pick is fast and works without a server key; the final order and times come from the
 * Routes API when available.
 */

/** Average door-to-door speed, metres per minute, including parking or crossings. */
export const SPEED = { walking: 75, driving: 400 } as const;
const DETOUR = 1.3;

export const travelMinutes = (a: LatLng, b: LatLng, mode: keyof typeof SPEED) => (haversine(a, b) * DETOUR) / SPEED[mode];

export type PlanCandidate = { id: string; lat: number; lng: number; score: number; must: boolean };

/**
 * How much a stop is worth tomorrow. A follow-up visit due by that day is a must; otherwise
 * priority, never visited, and recently added (tonight's Find) raise the score.
 */
export function scoreRow(r: DirectoryRow, dayEndIso: string, now = new Date()): { score: number; must: boolean } {
  const due = !!r.nextDue && r.nextDue <= dayEndIso && /visit|stop|drop|come back|back/i.test(r.nextTitle ?? "");
  const fresh = now.getTime() - Date.parse(r.createdAt) < 3 * 86_400_000;
  const score = 1 + priorityLevel(r.priority) * 0.75 + (r.visitedAt ? 0 : 1) + (fresh ? 0.75 : 0);
  return { score, must: due };
}

/** Rows that can go on a route: located, not lost, and either never visited or with a visit due. */
export function eligible(r: DirectoryRow, opts: { productIds: string[]; city: string | null; dayEndIso: string }): boolean {
  if (r.lat == null || r.lng == null || r.stage === "lost" || r.stage === "won") return false;
  if (opts.productIds.length && (!r.productId || !opts.productIds.includes(r.productId))) return false;
  if (opts.city && (r.city ?? "").trim().toLowerCase() !== opts.city.trim().toLowerCase()) return false;
  return !r.visitedAt || scoreRow(r, opts.dayEndIso).must;
}

/** Extra travel minutes to insert `c` at its cheapest position in the open path start → stops. */
function insertion(path: LatLng[], c: LatLng, mode: keyof typeof SPEED): { cost: number; at: number } {
  let best = { cost: Infinity, at: path.length };
  for (let i = 0; i < path.length; i++) {
    const a = path[i]!;
    const b = path[i + 1];
    const cost = b ? travelMinutes(a, c, mode) + travelMinutes(c, b, mode) - travelMinutes(a, b, mode) : travelMinutes(a, c, mode);
    if (cost < best.cost) best = { cost, at: i + 1 };
  }
  return best;
}

/**
 * Picks stops that fit `minutes` (travel + `visitMinutes` per stop) from `start`, best value
 * per extra minute first; must-visit stops go in before anything else. Returns them in
 * visiting order with the estimated minutes.
 */
export function pickStops(input: {
  start: LatLng | null;
  candidates: PlanCandidate[];
  minutes: number;
  visitMinutes: number;
  mode: keyof typeof SPEED;
  maxStops?: number;
}): { ids: string[]; travelMinutes: number; totalMinutes: number } {
  const { candidates, minutes, visitMinutes, mode, maxStops = 40 } = input;
  if (!candidates.length || minutes <= 0) return { ids: [], travelMinutes: 0, totalMinutes: 0 };
  const origin = input.start ?? [...candidates].sort((a, b) => Number(b.must) - Number(a.must) || b.score - a.score)[0]!;
  const path: LatLng[] = [{ lat: origin.lat, lng: origin.lng }];
  const chosen: PlanCandidate[] = [];
  const left = new Set(candidates);
  let travel = 0;

  while (left.size && chosen.length < maxStops) {
    let best: { c: PlanCandidate; cost: number; at: number; value: number } | null = null;
    for (const c of left) {
      const ins = insertion(path, c, mode);
      if (travel + ins.cost + (chosen.length + 1) * visitMinutes > minutes) continue;
      const value = (c.must ? 1000 : c.score) / (ins.cost + visitMinutes);
      if (!best || value > best.value) best = { c, cost: ins.cost, at: ins.at, value };
    }
    if (!best) break;
    path.splice(best.at, 0, { lat: best.c.lat, lng: best.c.lng });
    chosen.splice(best.at - 1, 0, best.c);
    travel += best.cost;
    left.delete(best.c);
  }

  // Tidy the order (2-opt from the start), then recompute travel for the final order.
  const order = orderStops(chosen.map((c) => ({ lat: c.lat, lng: c.lng })), input.start);
  const ordered = order.map((i) => chosen[i]!);
  let t = 0;
  let prev: LatLng | null = input.start;
  for (const c of ordered) {
    if (prev) t += travelMinutes(prev, c, mode);
    prev = c;
  }
  return { ids: ordered.map((c) => c.id), travelMinutes: t, totalMinutes: t + ordered.length * visitMinutes };
}
