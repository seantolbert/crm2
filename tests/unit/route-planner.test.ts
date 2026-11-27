import { describe, expect, it } from "vitest";
import { orderStops, pathLength } from "@/lib/maps/optimize";
import { routeTitle } from "@/lib/utils/dates";

// Points along a line, given out of order.
const P = (lng: number) => ({ lat: 38.88, lng });
const line = [P(-77.17), P(-77.14), P(-77.16), P(-77.13), P(-77.15)];

describe("orderStops", () => {
  it("keeps the first stop fixed and walks the line without an origin", () => {
    expect(orderStops(line)).toEqual([0, 2, 4, 1, 3]);
  });
  it("starts from the origin when given", () => {
    expect(orderStops(line, P(-77.12))).toEqual([3, 1, 4, 2, 0]);
  });
  it("never makes the path longer than the given order", () => {
    const pts = [P(-77.1), { lat: 38.9, lng: -77.2 }, P(-77.3), { lat: 38.85, lng: -77.15 }, { lat: 38.95, lng: -77.12 }, P(-77.25)];
    const ident = pts.map((_, i) => i);
    const out = orderStops(pts);
    expect([...out].sort()).toEqual(ident);
    expect(pathLength(pts, out)).toBeLessThanOrEqual(pathLength(pts, ident));
  });
  it("leaves tiny routes alone", () => {
    expect(orderStops([P(-77.1), P(-77.2)])).toEqual([0, 1]);
  });
});

describe("routeTitle", () => {
  const now = new Date("2026-11-28T03:00:00Z"); // still Nov 27 in New York
  it("names today and tomorrow in the user's zone", () => {
    expect(routeTitle("2026-11-27", "America/New_York", now)).toBe("Today's route");
    expect(routeTitle("2026-11-28", "America/New_York", now)).toBe("Tomorrow's route");
    expect(routeTitle("2026-11-23", "America/New_York", now)).toBe("Monday, Nov 23");
  });
});
