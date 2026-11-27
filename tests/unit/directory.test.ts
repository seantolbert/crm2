import { describe, expect, it } from "vitest";
import { industryGroup, lastTouch, matchesFilter, matchesQuery, nextUp, sortRows, streetOf, topIndustries, type DirectoryRow } from "@/features/businesses/directory";

const tz = "America/New_York";
const now = new Date("2026-11-27T15:00:00Z"); // Fri

const row = (o: Partial<DirectoryRow>): DirectoryRow => ({
  id: o.name ?? "x", name: "Biz", industry: null, address: null, city: null, website: null, lat: null, lng: null,
  score: null, assessment: "not_audited", priority: null, stage: "prospect", visitedAt: null, lastType: null,
  lastAt: null, nextTitle: null, nextDue: null, createdAt: "2026-11-01T00:00:00Z", productId: null, ...o,
});

describe("directory formatting", () => {
  it("strips house numbers and units from streets", () => {
    expect(streetOf("1120 W Broad St")).toBe("W Broad St");
    expect(streetOf("6631A Lee Hwy, Falls Church")).toBe("Lee Hwy");
    expect(streetOf("210 N Maple Ave Suite 4")).toBe("N Maple Ave");
    expect(streetOf(null)).toBeNull();
  });
  it("groups industries by first word", () => {
    expect(industryGroup("Auto detailing")).toBe("Auto");
    expect(industryGroup("Lawn & Landscape")).toBe("Lawn");
    expect(topIndustries([row({ industry: "Auto repair" }), row({ industry: "Auto detailing" }), row({ industry: "Salon" })])).toEqual(["Auto"]);
  });
  it("describes the last touch", () => {
    expect(lastTouch(row({}), tz, now)).toBe("Not visited");
    expect(lastTouch(row({ lastType: "email", lastAt: "2026-11-26T15:00:00Z" }), tz, now)).toBe("Emailed yesterday");
    expect(lastTouch(row({ lastType: "walk_in", lastAt: "2026-11-25T15:00:00Z" }), tz, now)).toBe("Visited 2d ago");
  });
  it("flags overdue next tasks but not ones due later today", () => {
    expect(nextUp(row({ nextTitle: "Send proposal", nextDue: "2026-11-25T14:00:00Z" }), tz, now)).toEqual({ label: "Send proposal overdue", overdue: true });
    expect(nextUp(row({ nextTitle: "Call", nextDue: "2026-11-27T14:00:00Z" }), tz, now)).toEqual({ label: "Call today", overdue: false });
    expect(nextUp(row({ nextTitle: "Demo", nextDue: "2026-11-28T14:00:00Z" }), tz, now)?.label).toBe("Demo tomorrow");
  });
});

describe("directory filtering and sorting", () => {
  const a = row({ name: "Tinted Edge", industry: "Window tinting", address: "1120 W Broad St", priority: "high", website: "https://x.com", lat: 38.8848, lng: -77.1794, visitedAt: "2026-11-25T00:00:00Z" });
  const b = row({ name: "Café Lumière", industry: "Cafe", address: "10 Park Ave", priority: "low", lat: 38.9, lng: -77.2 });
  const c = row({ name: "Oakridge", industry: "Contractor", assessment: "no_website", priority: "medium", lastAt: "2026-11-20T00:00:00Z", lastType: "call" });

  it("matches every query word across fields, ignoring accents", () => {
    expect(matchesQuery(a, "broad tint")).toBe(true);
    expect(matchesQuery(b, "cafe lumiere")).toBe(true);
    expect(matchesQuery(a, "broad salon")).toBe(false);
  });
  it("applies quick filters", () => {
    expect([a, b, c].filter((r) => matchesFilter(r, "high")).map((r) => r.name)).toEqual(["Tinted Edge"]);
    expect([a, b, c].filter((r) => matchesFilter(r, "unvisited")).map((r) => r.name)).toEqual(["Café Lumière", "Oakridge"]);
    expect([a, b, c].filter((r) => matchesFilter(r, "no_site")).map((r) => r.name)).toEqual(["Café Lumière", "Oakridge"]);
    expect(matchesFilter(a, "industry:window")).toBe(true);
    expect(matchesFilter({ ...a, productId: "p1" }, "product:p1")).toBe(true);
    expect(matchesFilter(b, "product:p1")).toBe(false);
  });
  it("sorts nearest first with unlocated rows last", () => {
    const out = sortRows([c, b, a], "nearest", { lat: 38.8848, lng: -77.1794 });
    expect(out.map((r) => r.name)).toEqual(["Tinted Edge", "Café Lumière", "Oakridge"]);
    expect(out[0]!.meters).toBeLessThan(1);
    expect(out[2]!.meters).toBeNull();
  });
  it("sorts by priority and staleness", () => {
    expect(sortRows([b, c, a], "priority", null).map((r) => r.name)).toEqual(["Tinted Edge", "Oakridge", "Café Lumière"]);
    // Never contacted is stalest; ties break on priority.
    expect(sortRows([c, a, b], "stale", null).map((r) => r.name)).toEqual(["Tinted Edge", "Café Lumière", "Oakridge"]);
  });
});
