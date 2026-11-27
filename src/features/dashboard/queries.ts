import "server-only";
import type { InteractionType, Outcome, Stage } from "@/config/domain";
import { createClient } from "@/lib/supabase/server";

export type DashboardMetrics = {
  today: string;
  timezone: string;
  totalProspects: number;
  visitedProspects: number;
  remainingInTerritory: number;
  territoryCity: string | null;
  followupsDue: number;
  followupsOverdue: number;
  openPipelineValue: number;
  openPipelineMonthly: number;
  openDealCount: number;
  wonDealCount: number;
  wonDealValue: number;
  collectedRevenue: number;
  outstanding: number;
  mrr: number;
  mrrMonthStart: number;
};

export async function getDashboardMetrics(): Promise<DashboardMetrics> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("dashboard_metrics");
  if (error) throw error;
  const m = (data ?? {}) as Record<string, unknown>;
  const n = (k: string) => Number(m[k] ?? 0);
  return {
    today: String(m.today ?? ""),
    timezone: String(m.timezone ?? ""),
    totalProspects: n("total_prospects"),
    visitedProspects: n("visited_prospects"),
    remainingInTerritory: n("remaining_in_territory"),
    territoryCity: (m.territory_city as string | null) ?? null,
    followupsDue: n("followups_due"),
    followupsOverdue: n("followups_overdue"),
    openPipelineValue: n("open_pipeline_value"),
    openPipelineMonthly: n("open_pipeline_monthly"),
    openDealCount: n("open_deal_count"),
    wonDealCount: n("won_deal_count"),
    wonDealValue: n("won_deal_value"),
    collectedRevenue: n("collected_revenue"),
    outstanding: n("outstanding"),
    mrr: n("mrr"),
    mrrMonthStart: n("mrr_month_start"),
  };
}

export type ActivityItem = {
  id: string;
  businessId: string;
  businessName: string | null;
  kind: "interaction" | "stage_change" | "proposal_sent" | "payment" | "task_completed";
  interactionType: InteractionType | null;
  outcome: Outcome | null;
  fromStage: Stage | null;
  toStage: Stage | null;
  body: string | null;
  amount: number | null;
  title: string | null;
  occurredAt: string;
};

export async function getActivity(opts: { businessId?: string; limit?: number } = {}): Promise<ActivityItem[]> {
  const supabase = await createClient();
  let q = supabase.from("business_activity").select("*").order("occurred_at", { ascending: false }).limit(opts.limit ?? 50);
  if (opts.businessId) q = q.eq("business_id", opts.businessId);
  const { data } = await q;
  const rows = data ?? [];
  let names = new Map<string, string>();
  if (!opts.businessId && rows.length) {
    const ids = [...new Set(rows.map((r) => r.business_id!))];
    const { data: biz } = await supabase.from("businesses").select("id, name").in("id", ids);
    names = new Map((biz ?? []).map((b) => [b.id, b.name]));
  }
  return rows.map((r) => ({
    id: r.id!,
    businessId: r.business_id!,
    businessName: names.get(r.business_id!) ?? null,
    kind: r.kind as ActivityItem["kind"],
    interactionType: (r.interaction_type as InteractionType) ?? null,
    outcome: (r.outcome as Outcome) ?? null,
    fromStage: (r.from_stage as Stage) ?? null,
    toStage: (r.to_stage as Stage) ?? null,
    body: r.body,
    amount: r.amount == null ? null : Number(r.amount),
    title: r.title,
    occurredAt: r.occurred_at!,
  }));
}

export type TaskItem = {
  id: string;
  title: string;
  dueAt: string | null;
  status: string;
  priority: string | null;
  taskType: string;
  businessId: string | null;
  businessName: string | null;
  dealId: string | null;
  completedAt: string | null;
  description: string | null;
};

export async function getUpcomingTasks(limit = 5): Promise<TaskItem[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("tasks")
    .select("id, title, due_at, status, priority, task_type, business_id, deal_id, completed_at, description, businesses(name)")
    .in("status", ["pending", "in_progress"])
    .order("due_at", { ascending: true, nullsFirst: false })
    .limit(limit);
  return (data ?? []).map(toTaskItem);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toTaskItem(t: any): TaskItem {
  return {
    id: t.id,
    title: t.title,
    dueAt: t.due_at,
    status: t.status,
    priority: t.priority,
    taskType: t.task_type,
    businessId: t.business_id,
    businessName: t.businesses?.name ?? null,
    dealId: t.deal_id,
    completedAt: t.completed_at,
    description: t.description,
  };
}
