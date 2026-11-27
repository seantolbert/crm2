import { STAGES, type Stage } from "@/config/domain";

export type PipelineDeal = {
  id: string;
  title: string;
  stage: Stage;
  oneTimeValue: number;
  monthlyValue: number;
  businessId: string;
  businessName: string;
  industry: string | null;
  stageSince: string; // when it entered its current stage
  closedAt: string | null;
  lostReason: string | null;
  nextTaskTitle: string | null;
  nextTaskDue: string | null;
  productId: string | null;
};

export type Column = { stage: Stage; deals: PipelineDeal[]; total: number; monthly: number };

/** One column per stage in pipeline order, open stages first, then Won and Lost. Deals oldest-in-stage first. */
export function columns(deals: PipelineDeal[]): Column[] {
  return STAGES.map((stage) => {
    const ds = deals.filter((d) => d.stage === stage).sort((a, b) => a.stageSince.localeCompare(b.stageSince));
    return {
      stage,
      deals: ds,
      total: ds.reduce((s, d) => s + d.oneTimeValue, 0),
      monthly: ds.reduce((s, d) => s + d.monthlyValue, 0),
    };
  });
}

export function openTotals(deals: PipelineDeal[]) {
  const open = deals.filter((d) => d.stage !== "won" && d.stage !== "lost");
  return { count: open.length, value: open.reduce((s, d) => s + d.oneTimeValue, 0), monthly: open.reduce((s, d) => s + d.monthlyValue, 0) };
}

/** Whole days since the deal entered its stage. */
export function daysInStage(d: Pick<PipelineDeal, "stageSince">, now = new Date()): number {
  return Math.max(0, Math.floor((now.getTime() - Date.parse(d.stageSince)) / 86_400_000));
}

/** What the database will do when a deal moves to `to`, for the confirmation line. */
export function moveConsequence(to: Stage, businessName: string): string | null {
  if (to === "proposal_sent") return "Marks the proposal as sent and adds a follow-up task for 3 days out.";
  if (to === "won") return `Makes ${businessName} a client and adds an onboarding task.`;
  return null;
}
