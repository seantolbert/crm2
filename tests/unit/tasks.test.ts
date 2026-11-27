import { describe, expect, it } from "vitest";
import { dayFromToday, dueFields, dueGroup, dueInstant, groupByDue } from "@/features/tasks/logic";

const tz = "America/New_York";
const now = new Date("2026-11-27T15:00:00Z"); // Fri 10:00 local

describe("dueGroup", () => {
  it("buckets by calendar day in the user's zone", () => {
    expect(dueGroup(null, tz, now)).toBe("none");
    expect(dueGroup("2026-11-26T23:00:00Z", tz, now)).toBe("overdue");
    expect(dueGroup("2026-11-27T13:00:00Z", tz, now)).toBe("today"); // 8am, already past
    expect(dueGroup("2026-11-28T04:30:00Z", tz, now)).toBe("today"); // 11:30pm local
    expect(dueGroup("2026-11-28T14:00:00Z", tz, now)).toBe("tomorrow");
    expect(dueGroup("2026-12-03T14:00:00Z", tz, now)).toBe("week");
    expect(dueGroup("2026-12-04T14:00:00Z", tz, now)).toBe("later");
  });
  it("groups in display order and keeps item order", () => {
    const items = [
      { id: "a", dueAt: null },
      { id: "b", dueAt: "2026-11-28T14:00:00Z" },
      { id: "c", dueAt: "2026-11-20T14:00:00Z" },
      { id: "d", dueAt: "2026-11-28T15:00:00Z" },
    ];
    expect(groupByDue(items, tz, now).map((g) => [g.group, g.items.map((i) => i.id)])).toEqual([
      ["overdue", ["c"]],
      ["tomorrow", ["b", "d"]],
      ["none", ["a"]],
    ]);
  });
});

describe("due fields", () => {
  it("round-trips date and time in the user's zone, defaulting to 9:00", () => {
    expect(dueInstant("2026-11-30", "", tz)).toBe("2026-11-30T14:00:00.000Z");
    expect(dueInstant("2026-11-30", "16:30", tz)).toBe("2026-11-30T21:30:00.000Z");
    expect(dueInstant("", "10:00", tz)).toBeNull();
    expect(dueFields("2026-11-30T21:30:00.000Z", tz)).toEqual({ day: "2026-11-30", time: "16:30" });
    expect(dueFields(null, tz)).toEqual({ day: "", time: "" });
  });
  it("counts days from today", () => {
    expect(dayFromToday(0, tz, now)).toBe("2026-11-27");
    expect(dayFromToday(7, tz, now)).toBe("2026-12-04");
  });
});
