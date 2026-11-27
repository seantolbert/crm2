import { describe, expect, it } from "vitest";
import { funnelSteps, niceMax, rangeDates, sixMonthsFrom, winRate } from "@/features/analytics/logic";

const tz = "America/New_York";
const now = new Date("2026-11-28T03:00:00Z"); // Nov 27 local

describe("analytics", () => {
  it("builds [from, to) ranges in the user's zone including today", () => {
    expect(rangeDates("30d", tz, now)).toEqual({ from: "2026-10-29", to: "2026-11-28" });
    expect(rangeDates("ytd", tz, now)).toEqual({ from: "2026-01-01", to: "2026-11-28" });
    expect(sixMonthsFrom(tz, now)).toBe("2026-06-01");
  });
  it("computes win rate and funnel conversion", () => {
    expect(winRate(3, 1)).toBe(0.75);
    expect(winRate(0, 0)).toBeNull();
    expect(funnelSteps([{ stage: "a", reached: 10 }, { stage: "b", reached: 4 }, { stage: "c", reached: 0 }, { stage: "d", reached: 0 }]).map((s) => s.conversion)).toEqual([null, 0.4, 0, null]);
  });
  it("rounds axis maxima to clean numbers", () => {
    expect([niceMax(0), niceMax(7), niceMax(13), niceMax(240), niceMax(4800)]).toEqual([1, 10, 20, 250, 5000]);
  });
});
