import "server-only";
import type { Stage } from "@/config/domain";
import { createClient } from "@/lib/supabase/server";
import type { PipelineDeal } from "./logic";

/** Open deals plus deals won or lost in the last 30 days, with when each entered its stage. */
export async function getPipeline(): Promise<PipelineDeal[]> {
  const supabase = await createClient();
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const { data: deals, error } = await supabase
    .from("deals")
    .select("id, title, stage, one_time_value, monthly_recurring_value, business_id, created_at, closed_at, lost_reason, product_id, businesses(name, industry)")
    .or(`closed_at.is.null,closed_at.gte.${since}`)
    .order("created_at")
    .limit(1000);
  if (error) throw error;
  if (!deals?.length) return [];

  const ids = deals.map((d) => d.id);
  const bizIds = [...new Set(deals.map((d) => d.business_id))];
  const [{ data: history }, { data: next }] = await Promise.all([
    supabase.from("deal_stage_history").select("deal_id, to_stage, changed_at").in("deal_id", ids).order("changed_at", { ascending: false }),
    supabase.from("business_list").select("id, next_task_title, next_task_due_at").in("id", bizIds),
  ]);
  const entered = new Map<string, string>();
  for (const h of history ?? []) if (!entered.has(`${h.deal_id}:${h.to_stage}`)) entered.set(`${h.deal_id}:${h.to_stage}`, h.changed_at);
  const nextBy = new Map((next ?? []).map((n) => [n.id!, n]));

  return deals.map((d) => ({
    id: d.id,
    title: d.title,
    stage: d.stage as Stage,
    oneTimeValue: Number(d.one_time_value),
    monthlyValue: Number(d.monthly_recurring_value),
    businessId: d.business_id,
    businessName: d.businesses?.name ?? "Unknown business",
    industry: d.businesses?.industry ?? null,
    stageSince: entered.get(`${d.id}:${d.stage}`) ?? d.closed_at ?? d.created_at,
    closedAt: d.closed_at,
    lostReason: d.lost_reason,
    nextTaskTitle: nextBy.get(d.business_id)?.next_task_title ?? null,
    nextTaskDue: nextBy.get(d.business_id)?.next_task_due_at ?? null,
    productId: d.product_id,
  }));
}
