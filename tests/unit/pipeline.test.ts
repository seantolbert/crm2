import { describe, expect, it } from "vitest";
import { columns, daysInStage, moveConsequence, openTotals, type PipelineDeal } from "@/features/pipeline/logic";

const deal = (o: Partial<PipelineDeal>): PipelineDeal => ({
  id: "d", title: "Website project", stage: "qualified", oneTimeValue: 1000, monthlyValue: 75, businessId: "b", businessName: "Biz",
  industry: null, stageSince: "2026-11-20T00:00:00Z", closedAt: null, lostReason: null, nextTaskTitle: null, nextTaskDue: null, productId: null, ...o,
});

describe("pipeline", () => {
  const deals = [
    deal({ id: "a", stage: "qualified", stageSince: "2026-11-22T00:00:00Z", oneTimeValue: 4800, monthlyValue: 150 }),
    deal({ id: "b", stage: "qualified", stageSince: "2026-11-10T00:00:00Z" }),
    deal({ id: "c", stage: "won", oneTimeValue: 3000 }),
    deal({ id: "d", stage: "lost" }),
  ];
  it("builds a column per stage with totals, oldest in stage first", () => {
    const cols = columns(deals);
    expect(cols.map((c) => c.stage)).toEqual(["prospect", "contacted", "qualified", "demo_scheduled", "proposal_sent", "won", "lost"]);
    const q = cols.find((c) => c.stage === "qualified")!;
    expect(q.deals.map((d) => d.id)).toEqual(["b", "a"]);
    expect([q.total, q.monthly]).toEqual([5800, 225]);
  });
  it("totals only open deals", () => {
    expect(openTotals(deals)).toEqual({ count: 2, value: 5800, monthly: 225 });
  });
  it("counts whole days in stage and explains automations", () => {
    expect(daysInStage({ stageSince: "2026-11-20T00:00:00Z" }, new Date("2026-11-27T12:00:00Z"))).toBe(7);
    expect(moveConsequence("won", "Tinted Edge")).toMatch(/client/);
    expect(moveConsequence("qualified", "x")).toBeNull();
  });
});
