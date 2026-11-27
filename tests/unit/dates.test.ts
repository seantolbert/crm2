import { describe, expect, it } from "vitest";
import { ago, dayKey, followUpPreset, greeting, relativeDay, startOfDay } from "@/lib/utils/dates";
import { duration, miles, money, moneyCompact, moneyDelta } from "@/lib/utils/format";

const TZ = "America/New_York";

describe("dates", () => {
  it("computes today in the user's zone, not UTC", () => {
    // 2026-11-24 03:30 UTC is still Nov 23 in New York.
    expect(dayKey(new Date("2026-11-24T03:30:00Z"), TZ)).toBe("2026-11-23");
  });
  it("start of day is local midnight", () => {
    expect(startOfDay(TZ, 0, new Date("2026-11-24T15:00:00Z")).toISOString()).toBe("2026-11-24T05:00:00.000Z");
  });
  it("follow-up presets land at 9:00 local", () => {
    const from = new Date("2026-11-23T15:42:00Z"); // Mon 10:42 ET
    expect(followUpPreset("2d", TZ, from).toISOString()).toBe("2026-11-25T14:00:00.000Z");
    expect(followUpPreset("1w", TZ, from).toISOString()).toBe("2026-11-30T14:00:00.000Z");
  });
  it("handles DST boundaries", () => {
    // Day after US DST ends (Nov 1 2026): 9:00 EST = 14:00Z
    expect(followUpPreset("tomorrow", TZ, new Date("2026-10-31T16:00:00Z")).toISOString()).toBe("2026-11-01T14:00:00.000Z");
  });
  it("relative labels", () => {
    const now = new Date("2026-11-23T15:00:00Z");
    expect(ago(new Date("2026-11-21T15:00:00Z"), TZ, now)).toBe("2d ago");
    expect(relativeDay(new Date("2026-11-24T15:00:00Z"), TZ, now)).toBe("tomorrow");
    expect(relativeDay(new Date("2026-11-27T15:00:00Z"), TZ, now)).toBe("Fri");
    expect(greeting(TZ, now)).toBe("Morning");
  });
});

describe("format", () => {
  it("formats money like the design", () => {
    expect(moneyCompact(38400)).toBe("$38.4k");
    expect(money(2150)).toBe("$2,150");
    expect(moneyDelta(300)).toBe("+$300");
    expect(moneyDelta(4800)).toBe("+$4.8k");
  });
  it("formats distance and duration", () => {
    expect(miles(5472)).toBe("3.4 mi");
    expect(duration(360)).toBe("6 min");
    expect(duration(4 * 3600 - 600, { approx: true })).toBe("~4h");
  });
});
