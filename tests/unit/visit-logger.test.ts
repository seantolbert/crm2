import { describe, expect, it } from "vitest";
import { followUpInstant, matchPreset, presetDay, suggestFollowUp, suggestStage } from "@/features/interactions/logic";

const tz = "America/New_York";
// Fri Nov 27 2026, 10:42 local.
const now = new Date("2026-11-27T15:42:00Z");

describe("suggestStage", () => {
  it("moves a prospect to contacted on any outcome but not interested", () => {
    expect(suggestStage("prospect", null)).toBe("contacted");
    expect(suggestStage("prospect", "interested")).toBe("contacted");
    expect(suggestStage("prospect", "not_interested")).toBe("prospect");
  });
  it("lifts earlier stages to qualified on a Qualified outcome", () => {
    expect(suggestStage("prospect", "qualified")).toBe("qualified");
    expect(suggestStage("contacted", "qualified")).toBe("qualified");
  });
  it("never moves backwards or touches closed deals", () => {
    expect(suggestStage("proposal_sent", "qualified")).toBe("proposal_sent");
    expect(suggestStage("demo_scheduled", "not_interested")).toBe("demo_scheduled");
    expect(suggestStage("won", "qualified")).toBe("won");
    expect(suggestStage("lost", "interested")).toBe("lost");
  });
});

describe("follow-up", () => {
  it("defaults by outcome", () => {
    expect(suggestFollowUp(null)).toBe("2d");
    expect(suggestFollowUp("come_back_later")).toBe("1w");
    expect(suggestFollowUp("not_interested")).toBe("none");
  });
  it("maps presets to local days and back", () => {
    expect(presetDay("tomorrow", tz, now)).toBe("2026-11-28");
    expect(presetDay("2d", tz, now)).toBe("2026-11-29");
    expect(presetDay("1w", tz, now)).toBe("2026-12-04");
    expect(presetDay("none", tz, now)).toBe("");
    expect(matchPreset("2026-11-29", tz, now)).toBe("2d");
    expect(matchPreset("", tz, now)).toBe("none");
    expect(matchPreset("2026-12-25", tz, now)).toBeNull();
  });
  it("schedules 9:00 local on the chosen day", () => {
    expect(followUpInstant("2026-11-29", tz)).toBe("2026-11-29T14:00:00.000Z");
    expect(followUpInstant("2026-07-01", tz)).toBe("2026-07-01T13:00:00.000Z");
    expect(followUpInstant("", tz)).toBeNull();
    expect(followUpInstant("nope", tz)).toBeNull();
  });
});
