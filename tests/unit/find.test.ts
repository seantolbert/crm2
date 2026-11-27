import { describe, expect, it } from "vitest";
import { csvFileName, DEFAULT_FIND_FILTERS, filterReason, hasRealWebsite, importBatches, listedUrl, matchExisting, mergeCandidates, toCandidate, toFieldworkCsv } from "@/features/find/logic";
import { autoMap, buildCandidates } from "@/features/import/logic";
import { parseCsv } from "@/lib/utils/csv";
import { dedupe, searchRect, splitRect, type Place } from "@/lib/maps/places";

const place = (o: Partial<Place> & { id: string }): Place => ({
  displayName: { text: "Seven Corners Auto Repair" },
  formattedAddress: "6201 Arlington Blvd, Falls Church, VA 22044, USA",
  addressComponents: [
    { longText: "6201", shortText: "6201", types: ["street_number"] },
    { longText: "Arlington Boulevard", shortText: "Arlington Blvd", types: ["route"] },
    { longText: "Falls Church", shortText: "Falls Church", types: ["locality", "political"] },
    { longText: "Virginia", shortText: "VA", types: ["administrative_area_level_1", "political"] },
    { longText: "22044", shortText: "22044", types: ["postal_code"] },
  ],
  location: { latitude: 38.8611, longitude: -77.1478 },
  nationalPhoneNumber: "(703) 555-0154",
  websiteUri: "https://www.facebook.com/sevencornersauto",
  rating: 4.6,
  userRatingCount: 212,
  businessStatus: "OPERATIONAL",
  ...o,
});

describe("websites", () => {
  it("unwraps Google redirects and ignores social/booking pages", () => {
    expect(listedUrl("https://www.google.com/url?q=https%3A%2F%2Facme.com%2F")).toBe("https://acme.com/");
    expect(hasRealWebsite("https://facebook.com/x")).toBe(false);
    expect(hasRealWebsite("https://booksy.com/en-us/123")).toBe(false);
    expect(hasRealWebsite("https://acme-auto.com")).toBe(true);
    expect(hasRealWebsite(null)).toBe(false);
  });
});

describe("candidates", () => {
  it("splits the address and keeps only a real website", () => {
    const c = toCandidate(place({ id: "p1" }), "prod-a")!;
    expect(c).toMatchObject({ street: "6201 Arlington Blvd", city: "Falls Church", state: "VA", zip: "22044", phone: "(703) 555-0154", website: null, reviews: 212, open: true, franchise: false });
    expect(c.listedUrl).toBe("https://www.facebook.com/sevencornersauto");
    expect(toCandidate(place({ id: "p2", location: undefined }), "x")).toBeNull();
    expect(toCandidate(place({ id: "p3", displayName: { text: "Jiffy Lube #1234" } }), "x")!.franchise).toBe(true);
  });
  it("merges a place found for two products", () => {
    const a = toCandidate(place({ id: "p1" }), "repair")!;
    const b = toCandidate(place({ id: "p1" }), "tint")!;
    expect(mergeCandidates([a, b, a]).map((c) => c.productIds)).toEqual([["repair", "tint"]]);
  });
  it("filters with a reason, in a fixed order", () => {
    const [c] = matchExisting([toCandidate(place({ id: "p1" }), "x")!], []);
    expect(filterReason(c!, DEFAULT_FIND_FILTERS, "Falls Church")).toBeNull();
    expect(filterReason(c!, DEFAULT_FIND_FILTERS, "Vienna")).toBe("Outside the town");
    expect(filterReason({ ...c!, open: false }, DEFAULT_FIND_FILTERS, "Falls Church")).toBe("Closed");
    expect(filterReason({ ...c!, website: "https://a.com/" }, { ...DEFAULT_FIND_FILTERS, noSiteOnly: true }, null)).toBe("Has a website");
    expect(filterReason(c!, { ...DEFAULT_FIND_FILTERS, minReviews: 500 }, null)).toBe("Too few reviews");
  });
  it("matches businesses you already have and builds import batches per product", () => {
    const cands = [toCandidate(place({ id: "p1" }), "repair")!, toCandidate(place({ id: "p2", nationalPhoneNumber: "(703) 555-0999", displayName: { text: "New Garage" } }), "tint")!];
    const m = matchExisting(cands, [{ id: "e1", name: "Seven Corners Auto", phone: "703-555-0154", website: null, postal_code: "22044", google_place_id: null }]);
    expect(m.map((x) => x.existing?.by ?? null)).toEqual(["phone", null]);
    const batches = importBatches(m);
    expect(batches.map((b) => [b.productId, b.rows.map((r) => r.action)])).toEqual([["repair", ["update"]], ["tint", ["create"]]]);
    expect(batches[1]!.rows[0]).toMatchObject({ business: { name: "New Garage", target_product_id: "tint", latitude: 38.8611 } });
  });
});

describe("Fieldwork CSV contract", () => {
  it("imports with every column mapped and no warnings", () => {
    const c = toCandidate(place({ id: "p1", websiteUri: "https://sevencornersauto.com" }), "x")!;
    const { headers, rows } = parseCsv(toFieldworkCsv([c], () => "Auto repair"));
    const mapping = autoMap(headers);
    expect(mapping.every(Boolean)).toBe(true);
    const built = buildCandidates(rows, mapping);
    expect(built.skipped).toEqual([]);
    expect(built.warnings).toEqual({ invalidPhone: [], invalidWebsite: [], invalidEmail: [], badCoordinates: [] });
    expect(built.candidates[0]!.business).toMatchObject({ name: "Seven Corners Auto Repair", city: "Falls Church", google_place_id: "p1", latitude: 38.8611 });
    expect(csvFileName("Falls Church, VA", "Auto repair website", "2026-11-27")).toBe("falls-church-va_auto-repair-website_2026-11-27.csv");
  });
});

describe("tiling", () => {
  const rect = { north: 1, south: 0, east: 1, west: 0 };
  it("splits a rectangle into four quadrants", () => {
    expect(splitRect(rect)).toEqual([
      { north: 1, south: 0.5, west: 0, east: 0.5 },
      { north: 1, south: 0.5, west: 0.5, east: 1 },
      { north: 0.5, south: 0, west: 0, east: 0.5 },
      { north: 0.5, south: 0, west: 0.5, east: 1 },
    ]);
  });
  it("searches quadrants when a query fills all 60 results, within the request budget", async () => {
    // Fake Google: the whole town (height 1) has 3 full pages; each quadrant has one page of 20.
    const fetcher = async (body: Record<string, unknown>) => {
      const { low, high } = (body.locationRestriction as { rectangle: { low: { latitude: number; longitude: number }; high: { latitude: number } } }).rectangle;
      const page = Number(body.pageToken ?? 0);
      const whole = high.latitude - low.latitude === 1;
      const places = Array.from({ length: 20 }, (_, i) => ({ id: whole ? `t-${page}-${i}` : `${low.latitude}:${low.longitude}-${i}` }) as Place);
      return { places, nextPageToken: whole && page < 2 ? String(page + 1) : undefined };
    };
    const budget = { left: 40, used: 0 };
    const out = await searchRect({ textQuery: "auto repair" }, rect, budget, 0, fetcher);
    expect(budget.used).toBe(3 + 4); // 3 pages for the town, 1 per quadrant
    expect(out.length).toBe(60 + 4 * 20);
    const tight = { left: 3, used: 0 };
    expect((await searchRect({ textQuery: "x" }, rect, tight, 0, fetcher)).length).toBe(60); // budget spent: no tiling
    expect(dedupe([{ id: "a" } as Place, { id: "a" } as Place]).length).toBe(1);
  });
});
