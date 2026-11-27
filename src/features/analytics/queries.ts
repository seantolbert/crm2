import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Summary = {
  pipelineValue: number;
  wonValue: number;
  wonCount: number;
  lostCount: number;
  collected: number;
  outstanding: number;
  mrr: number;
  visits: number;
  funnel: { stage: string; reached: number }[];
};
export type Point = { label: string; value: number; secondary: number | null };

export async function getSummary(from: string, to: string): Promise<Summary> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("analytics_summary", { p_from: from, p_to: to });
  if (error) throw error;
  const m = (data ?? {}) as Record<string, unknown>;
  const n = (k: string) => Number(m[k] ?? 0);
  return {
    pipelineValue: n("pipeline_value"),
    wonValue: n("won_value"),
    wonCount: n("won_count"),
    lostCount: n("lost_count"),
    collected: n("collected"),
    outstanding: n("outstanding"),
    mrr: n("mrr"),
    visits: n("visits"),
    funnel: ((m.funnel as { stage: string; reached: number }[] | null) ?? []).map((f) => ({ stage: f.stage, reached: Number(f.reached) })),
  };
}

export async function getSeries(kind: "visits_by_week" | "deals_by_industry" | "mrr_by_month", from: string, to: string): Promise<Point[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("analytics_series", { p_kind: kind, p_from: from, p_to: to });
  if (error) throw error;
  return (data ?? []).map((r) => ({ label: r.label, value: Number(r.value), secondary: r.secondary == null ? null : Number(r.secondary) }));
}
