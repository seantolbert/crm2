import "server-only";
import { cache } from "react";
import type { AssessmentStatus, Priority, Stage } from "@/config/domain";
import { getActivity, toTaskItem, type ActivityItem, type TaskItem } from "@/features/dashboard/queries";
import { createClient } from "@/lib/supabase/server";

export type WebsiteIssue = { text: string; severity: "critical" | "warning" | "info" };

export type BusinessProfile = {
  id: string;
  name: string;
  industry: string | null;
  phone: string | null;
  website: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  latitude: number | null;
  longitude: number | null;
  googlePlaceId: string | null;
  priority: Priority | null;
  stage: Stage;
  assessment: {
    status: AssessmentStatus;
    score: number | null;
    summary: string | null;
    assessedAt: string | null;
    issues: WebsiteIssue[];
    opportunities: string[];
    screenshotUrl: string | null;
  };
  sales: {
    primaryDeal: { id: string; title: string; oneTimeValue: number; monthlyValue: number; stage: Stage } | null;
    openDealCount: number;
    proposalStatus: string | null;
  };
  contacts: { id: string; name: string; role: string | null; email: string | null; phone: string | null; isPrimary: boolean }[];
  nextTask: TaskItem | null;
  activity: ActivityItem[];
};

function parseIssues(raw: unknown): WebsiteIssue[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((i) => {
    if (typeof i === "string") return [{ text: i, severity: "warning" as const }];
    if (i && typeof i === "object" && typeof (i as { text?: unknown }).text === "string") {
      const sev = (i as { severity?: unknown }).severity;
      return [{ text: (i as { text: string }).text, severity: sev === "critical" || sev === "info" ? sev : "warning" }];
    }
    return [];
  });
}

const parseStrings = (raw: unknown): string[] => (Array.isArray(raw) ? raw.filter((s): s is string => typeof s === "string") : []);

/** Everything the business profile (1d) shows, in one round of parallel reads. Null when not found or not yours. */
export const getBusinessProfile = cache(async (id: string): Promise<BusinessProfile | null> => {
  const supabase = await createClient();
  const [biz, pipeline, contacts, proposal, task, screenshot, activity] = await Promise.all([
    supabase.from("businesses").select("*").eq("id", id).maybeSingle(),
    supabase.from("business_pipeline").select("stage, primary_deal_id, open_deal_count").eq("business_id", id).maybeSingle(),
    supabase
      .from("contacts")
      .select("id, name, role, email, phone, is_primary")
      .eq("business_id", id)
      .order("is_primary", { ascending: false })
      .order("created_at"),
    supabase.from("proposals").select("status").eq("business_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabase
      .from("tasks")
      .select("id, title, due_at, status, priority, task_type, business_id, deal_id, completed_at, description")
      .eq("business_id", id)
      .in("status", ["pending", "in_progress"])
      .order("due_at", { ascending: true, nullsFirst: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("attachments")
      .select("storage_path")
      .eq("business_id", id)
      .eq("attachment_type", "website_screenshot")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    getActivity({ businessId: id, limit: 50 }),
  ]);
  if (biz.error) throw biz.error;
  const b = biz.data;
  if (!b) return null;

  const dealId = pipeline.data?.primary_deal_id ?? null;
  const [deal, signed] = await Promise.all([
    dealId
      ? supabase.from("deals").select("id, title, one_time_value, monthly_recurring_value, stage").eq("id", dealId).maybeSingle()
      : Promise.resolve({ data: null }),
    screenshot.data ? supabase.storage.from("attachments").createSignedUrl(screenshot.data.storage_path, 60 * 60) : Promise.resolve({ data: null }),
  ]);

  return {
    id: b.id,
    name: b.name,
    industry: b.industry,
    phone: b.phone,
    website: b.website,
    address: b.address,
    city: b.city,
    state: b.state,
    latitude: b.latitude,
    longitude: b.longitude,
    googlePlaceId: b.google_place_id,
    priority: (b.priority as Priority | null) ?? null,
    stage: (pipeline.data?.stage as Stage | undefined) ?? "prospect",
    assessment: {
      status: b.website_assessment_status as AssessmentStatus,
      score: b.website_score,
      summary: b.website_summary,
      assessedAt: b.website_assessed_at,
      issues: parseIssues(b.website_issues),
      opportunities: parseStrings(b.improvement_opportunities),
      screenshotUrl: signed.data?.signedUrl ?? null,
    },
    sales: {
      primaryDeal: deal.data
        ? {
            id: deal.data.id,
            title: deal.data.title,
            oneTimeValue: Number(deal.data.one_time_value),
            monthlyValue: Number(deal.data.monthly_recurring_value),
            stage: deal.data.stage as Stage,
          }
        : null,
      openDealCount: pipeline.data?.open_deal_count ?? 0,
      proposalStatus: proposal.data?.status ?? null,
    },
    contacts: (contacts.data ?? []).map((c) => ({ id: c.id, name: c.name, role: c.role, email: c.email, phone: c.phone, isPrimary: c.is_primary })),
    nextTask: task.data ? toTaskItem({ ...task.data, businesses: { name: b.name } }) : null,
    activity,
  };
});
