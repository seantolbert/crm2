import { haversine, type LatLng } from "./geo";

/** Length of the open path origin → points[order[0]] → … (straight-line meters). */
export function pathLength(points: LatLng[], order: number[], origin: LatLng | null = null): number {
  let total = 0;
  let prev = origin;
  for (const i of order) {
    if (prev) total += haversine(prev, points[i]!);
    prev = points[i]!;
  }
  return total;
}

/**
 * Visiting order without the Routes API: nearest neighbour from the origin (or the first
 * point), then 2-opt until no swap shortens the path. Straight-line distances, so it's a
 * good walking order, not a road-exact one. Returns indexes into `points`.
 */
export function orderStops(points: LatLng[], origin: LatLng | null = null): number[] {
  const n = points.length;
  if (n < 3) return points.map((_, i) => i);

  const left = new Set(points.map((_, i) => i));
  const order: number[] = [];
  let cur = origin;
  if (!cur) {
    order.push(0);
    left.delete(0);
    cur = points[0]!;
  }
  while (left.size) {
    let best = -1;
    let bestD = Infinity;
    for (const i of left) {
      const d = haversine(cur, points[i]!);
      if (d < bestD) [best, bestD] = [i, d];
    }
    order.push(best);
    left.delete(best);
    cur = points[best]!;
  }

  // 2-opt on an open path. When there's no origin the first stop stays fixed.
  const fixed = origin ? 0 : 1;
  let improved = true;
  for (let pass = 0; improved && pass < 50; pass++) {
    improved = false;
    for (let i = fixed; i < n - 1; i++) {
      for (let k = i + 1; k < n; k++) {
        const next = [...order.slice(0, i), ...order.slice(i, k + 1).reverse(), ...order.slice(k + 1)];
        if (pathLength(points, next, origin) + 1e-6 < pathLength(points, order, origin)) {
          order.splice(0, n, ...next);
          improved = true;
        }
      }
    }
  }
  return order;
}
