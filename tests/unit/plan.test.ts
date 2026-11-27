import { describe, expect, it } from "vitest";
import type { DirectoryRow } from "@/features/businesses/directory";
import { eligible, pickStops, scoreRow, travelMinutes, type PlanCandidate } from "@/features/routes/plan";

const start = { lat: 38.88, lng: -77.18 };
// Points due east of start, ~0.5 km apart (0.0058° lng ≈ 500 m at this latitude).
const east = (n: number, o: Partial<PlanCandidate> = {}): PlanCandidate => ({ id: `e${n}`, lat: 38.88, lng: -77.18 + 0.0058 * n, score: 1, must: false, ...o });

describe("pickStops", () => {
  it("fills the time budget with nearby stops and stops when nothing else fits", () => {
    const cands = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => east(n));
    // Each 500 m walking leg ≈ 8.7 min: two stops ≈ 47 min fit in 60, a third (≈ 71) doesn't.
    const r = pickStops({ start, candidates: cands, minutes: 60, visitMinutes: 15, mode: "walking" });
    expect(r.ids).toEqual(["e1", "e2"]);
    expect(r.totalMinutes).toBeLessThanOrEqual(60);
  });
  it("puts must-visit stops in first, even when they're further", () => {
    const r = pickStops({ start, candidates: [east(1), east(2), east(6, { must: true })], minutes: 90, visitMinutes: 15, mode: "walking" });
    expect(r.ids).toContain("e6");
  });
  it("prefers higher value per minute", () => {
    const r = pickStops({ start, candidates: [east(1), { ...east(1), id: "west", lng: -77.18 - 0.0058, score: 5 }], minutes: 25, visitMinutes: 15, mode: "walking" });
    expect(r.ids).toEqual(["west"]);
  });
  it("returns stops in visiting order from the start", () => {
    const r = pickStops({ start, candidates: [east(3), east(1), east(2)], minutes: 240, visitMinutes: 10, mode: "walking" });
    expect(r.ids).toEqual(["e1", "e2", "e3"]);
  });
  it("handles no start, no budget and no candidates", () => {
    expect(pickStops({ start: null, candidates: [east(1), east(2)], minutes: 60, visitMinutes: 10, mode: "driving" }).ids.length).toBe(2);
    expect(pickStops({ start, candidates: [east(1)], minutes: 0, visitMinutes: 10, mode: "walking" }).ids).toEqual([]);
    expect(pickStops({ start, candidates: [], minutes: 60, visitMinutes: 10, mode: "walking" }).ids).toEqual([]);
  });
  it("estimates walking slower than driving", () => {
    expect(travelMinutes(start, east(2), "walking")).toBeGreaterThan(travelMinutes(start, east(2), "driving"));
  });
});

const row = (o: Partial<DirectoryRow>): DirectoryRow => ({
  id: "b", name: "Biz", industry: null, address: null, city: "Falls Church", website: null, lat: 38.88, lng: -77.18, score: null,
  assessment: "not_audited", priority: null, stage: "prospect", visitedAt: null, lastType: null, lastAt: null, nextTitle: null,
  nextDue: null, createdAt: "2026-11-01T00:00:00Z", productId: null, ...o,
});
const dayEnd = "2026-11-29T05:00:00.000Z";
const now = new Date("2026-11-28T00:00:00Z");

describe("candidate pool", () => {
  it("scores priority, unvisited and new", () => {
    expect(scoreRow(row({ priority: "high" }), dayEnd, now).score).toBeGreaterThan(scoreRow(row({ priority: "low" }), dayEnd, now).score);
    expect(scoreRow(row({ createdAt: "2026-11-27T20:00:00Z" }), dayEnd, now).score).toBeGreaterThan(scoreRow(row({}), dayEnd, now).score);
    expect(scoreRow(row({ nextTitle: "Visit", nextDue: "2026-11-28T14:00:00Z" }), dayEnd, now).must).toBe(true);
    expect(scoreRow(row({ nextTitle: "Send proposal", nextDue: "2026-11-28T14:00:00Z" }), dayEnd, now).must).toBe(false);
  });
  it("keeps located, open, unvisited (or due) businesses matching the filters", () => {
    const opts = { productIds: [], city: null, dayEndIso: dayEnd };
    expect(eligible(row({}), opts)).toBe(true);
    expect(eligible(row({ lat: null, lng: null }), opts)).toBe(false);
    expect(eligible(row({ stage: "lost" }), opts)).toBe(false);
    expect(eligible(row({ visitedAt: "2026-11-20T00:00:00Z" }), opts)).toBe(false);
    expect(eligible(row({ visitedAt: "2026-11-20T00:00:00Z", nextTitle: "Come back Tuesday", nextDue: "2026-11-28T14:00:00Z" }), opts)).toBe(true);
    expect(eligible(row({ productId: "p1" }), { ...opts, productIds: ["p2"] })).toBe(false);
    expect(eligible(row({ city: "Vienna" }), { ...opts, city: "falls church" })).toBe(false);
  });
});
