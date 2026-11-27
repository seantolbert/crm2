import { describe, expect, it } from "vitest";
import type { DirectoryRow } from "@/features/businesses/directory";
import { boundsOf, DEFAULT_FILTERS, inBounds, matchesMapFilters, searchMap, sheetFilterCount } from "@/features/map/logic";

const row = (o: Partial<DirectoryRow>): DirectoryRow => ({
  id: o.name ?? "x", name: "Biz", industry: null, address: null, city: null, website: "https://x.com", lat: 38.88, lng: -77.17,
  score: null, assessment: "not_audited", priority: null, stage: "prospect", visitedAt: null, lastType: null,
  lastAt: null, nextTitle: null, nextDue: null, createdAt: "2026-11-01T00:00:00Z", productId: null, ...o,
});

describe("map filters", () => {
  const visited = row({ name: "A", visitedAt: "2026-11-20T00:00:00Z", industry: "Auto repair", stage: "qualified", priority: "high" });
  const fresh = row({ name: "B", industry: "Salon", website: null });
  it("passes everything by default", () => {
    expect([visited, fresh].every((r) => matchesMapFilters(r, DEFAULT_FILTERS))).toBe(true);
    expect(sheetFilterCount(DEFAULT_FILTERS)).toBe(0);
  });
  it("combines chip and sheet filters", () => {
    expect(matchesMapFilters(visited, { ...DEFAULT_FILTERS, unvisited: true })).toBe(false);
    expect(matchesMapFilters(visited, { ...DEFAULT_FILTERS, industry: "auto" })).toBe(true);
    expect(matchesMapFilters(fresh, { ...DEFAULT_FILTERS, stages: ["qualified"] })).toBe(false);
    expect(matchesMapFilters(visited, { ...DEFAULT_FILTERS, highOnly: true, stages: ["qualified", "won"] })).toBe(true);
    expect(matchesMapFilters(visited, { ...DEFAULT_FILTERS, noSiteOnly: true })).toBe(false);
    expect(matchesMapFilters(fresh, { ...DEFAULT_FILTERS, noSiteOnly: true })).toBe(true);
    expect(sheetFilterCount({ ...DEFAULT_FILTERS, stages: ["won", "lost"], highOnly: true, unvisited: true })).toBe(2);
    expect(matchesMapFilters({ ...fresh, productId: "p1" }, { ...DEFAULT_FILTERS, productId: "p1" })).toBe(true);
    expect(matchesMapFilters(fresh, { ...DEFAULT_FILTERS, productId: "p1" })).toBe(false);
  });
});

describe("bounds", () => {
  it("pads around points and widens a single point", () => {
    const b = boundsOf([{ lat: 38.88, lng: -77.17 }])!;
    expect(b.north - b.south).toBeGreaterThanOrEqual(0.003);
    expect(inBounds(38.88, -77.17, b)).toBe(true);
    expect(boundsOf([])).toBeNull();
  });
  it("handles the antimeridian", () => {
    const b = { north: 10, south: -10, east: -170, west: 170 };
    expect(inBounds(0, 175, b)).toBe(true);
    expect(inBounds(0, -175, b)).toBe(true);
    expect(inBounds(0, 0, b)).toBe(false);
  });
});

describe("searchMap", () => {
  it("returns located matches, name-prefix first", () => {
    const rows = [row({ name: "Broad Ink Tattoo", address: "W Broad St" }), row({ name: "Tinted Edge", address: "1120 W Broad St" }), row({ name: "Broadway Cafe", lat: null, lng: null })];
    expect(searchMap(rows, "broad").map((r) => r.name)).toEqual(["Broad Ink Tattoo", "Tinted Edge"]);
    expect(searchMap(rows, "  ")).toEqual([]);
  });
});
