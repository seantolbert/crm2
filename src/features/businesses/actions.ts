"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { PRIORITIES, STAGES, type AssessmentStatus } from "@/config/domain";
import { geocode } from "@/lib/maps/geocode";
import { createClient } from "@/lib/supabase/server";
import { isEmail, isValidPhone, safeUrl } from "@/lib/utils/normalize";
import { dbError, fail, fromZod, ok, uuid, type ActionResult } from "@/lib/validation/action";
import { nextWebsiteStatus } from "./edit-logic";

const stageSchema = z.object({ businessId: z.uuid(), stage: z.enum(STAGES), lostReason: z.string().trim().max(1000).optional() });

/** Profile stage pill (1d): moves the primary open deal, or creates one from the user's defaults. */
export async function setBusinessStage(input: z.input<typeof stageSchema>): Promise<ActionResult<{ dealId: string | null }>> {
  const parsed = stageSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_business_stage", {
    p_business_id: parsed.data.businessId,
    p_stage: parsed.data.stage,
    p_lost_reason: parsed.data.lostReason || undefined,
  });
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return ok({ dealId: data ?? null });
}

// Editing --------------------------------------------------------------------------

const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || null);

const businessSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, "Give the business a name").max(200),
  industry: opt(100),
  address: opt(300),
  city: opt(100),
  state: opt(50),
  postal_code: opt(20),
  phone: opt(40).refine((v) => !v || isValidPhone(v), "Enter a 10-digit phone number"),
  website: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => (v ? safeUrl(v) : null) ?? (v ? "invalid" : null))
    .refine((v) => v !== "invalid", "Enter a website like example.com"),
  no_website: z.boolean().default(false),
  priority: z.enum(PRIORITIES).nullable().optional(),
  target_product_id: z.uuid().nullable().optional(),
  notes: z.string().trim().max(10000).optional().transform((v) => v || null),
});
export type BusinessInput = z.input<typeof businessSchema>;

/**
 * Add or edit a business. Website status follows the URL: a confirmed "no website" clears the
 * URL; adding a URL to an unverified or no-site business makes it "not assessed"; removing
 * one makes it "unverified". A new or changed address is located when a server key exists;
 * if that fails the old pin stays.
 */
export async function saveBusiness(input: BusinessInput): Promise<ActionResult<{ id: string; located: boolean | null }>> {
  const parsed = businessSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const { id, no_website, website, ...v } = parsed.data;
  const supabase = await createClient();

  const current = id
    ? (await supabase.from("businesses").select("address, city, state, postal_code, website_assessment_status, latitude").eq("id", id).maybeSingle()).data
    : null;
  if (id && !current) return fail("That business no longer exists.");

  const status = nextWebsiteStatus((current?.website_assessment_status as AssessmentStatus | undefined) ?? null, website, no_website);

  const addressKey = (a: { address: string | null; city: string | null; state: string | null; postal_code: string | null }) =>
    [a.address, a.city, a.state, a.postal_code].filter(Boolean).join(", ");
  const newAddress = addressKey(v);
  const moved = !current || addressKey(current) !== newAddress;
  let coords: { latitude: number; longitude: number; geocoded_at: string } | null = null;
  let located: boolean | null = null;
  if (moved && newAddress) {
    const g = await geocode(newAddress);
    located = !!g;
    if (g) coords = { latitude: g.lat, longitude: g.lng, geocoded_at: new Date().toISOString() };
  }

  const row = {
    ...v,
    priority: v.priority ?? null,
    target_product_id: v.target_product_id ?? null,
    website: no_website ? null : website,
    website_assessment_status: status,
    ...(coords ?? {}),
  };
  const res = id
    ? await supabase.from("businesses").update(row).eq("id", id).select("id").single()
    : await supabase.from("businesses").insert({ ...row, source: "manual" }).select("id").single();
  if (res.error) return dbError(res.error);
  revalidatePath("/", "layout");
  return ok({ id: res.data.id, located });
}

/** Deletes a business and everything under it (contacts, deals, visits, tasks, route stops). */
export async function deleteBusiness(businessId: string): Promise<ActionResult<{ id: string }>> {
  const id = uuid.safeParse(businessId);
  if (!id.success) return fromZod(id.error);
  const supabase = await createClient();
  const { error } = await supabase.from("businesses").delete().eq("id", id.data);
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return ok({ id: id.data });
}

const assessmentSchema = z.object({
  businessId: z.uuid(),
  score: z.number().int().min(0, "0 to 100").max(100, "0 to 100").nullable(),
  status: z.enum(["draft", "completed"]),
  summary: z.string().trim().max(200, "Keep it under 200 characters").optional().transform((v) => v || null),
  issues: z.array(z.object({ text: z.string().trim().min(1).max(300), severity: z.enum(["critical", "warning", "info"]) })).max(30),
  opportunities: z.array(z.string().trim().min(1).max(100)).max(20),
});

/** Saves the website assessment card (score, verdict, problems, recommended work). */
export async function saveAssessment(input: z.input<typeof assessmentSchema>): Promise<ActionResult<{ id: string }>> {
  const parsed = assessmentSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const a = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("businesses")
    .update({
      website_score: a.score,
      website_assessment_status: a.status,
      website_summary: a.summary,
      website_issues: a.issues,
      improvement_opportunities: a.opportunities,
      website_assessed_at: new Date().toISOString(),
    })
    .eq("id", a.businessId)
    .not("website", "is", null)
    .select("id")
    .maybeSingle();
  if (error) return dbError(error);
  if (!data) return fail("Add the business's website before assessing it.");
  revalidatePath("/", "layout");
  return ok({ id: data.id });
}

const contactSchema = z.object({
  id: z.uuid().optional(),
  business_id: z.uuid(),
  name: z.string().trim().min(1, "Enter a name").max(200),
  role: opt(100),
  email: z
    .string()
    .trim()
    .max(320)
    .optional()
    .transform((v) => v?.toLowerCase() || null)
    .refine((v) => !v || isEmail(v), "Enter a valid email"),
  phone: opt(40).refine((v) => !v || isValidPhone(v), "Enter a 10-digit phone number"),
  is_primary: z.boolean().default(false),
  notes: z.string().trim().max(5000).optional().transform((v) => v || null),
});
export type ContactInput = z.input<typeof contactSchema>;

/** Add or edit a contact. Making one primary clears the previous primary first (one per business). */
export async function saveContact(input: ContactInput): Promise<ActionResult<{ id: string }>> {
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const { id, ...row } = parsed.data;
  const supabase = await createClient();
  if (row.is_primary) {
    let clear = supabase.from("contacts").update({ is_primary: false }).eq("business_id", row.business_id).eq("is_primary", true);
    if (id) clear = clear.neq("id", id);
    const { error } = await clear;
    if (error) return dbError(error);
  }
  const res = id
    ? await supabase.from("contacts").update(row).eq("id", id).select("id").single()
    : await supabase.from("contacts").insert(row).select("id").single();
  if (res.error) return dbError(res.error);
  revalidatePath("/", "layout");
  return ok({ id: res.data.id });
}

export async function deleteContact(contactId: string): Promise<ActionResult<{ id: string }>> {
  const id = uuid.safeParse(contactId);
  if (!id.success) return fromZod(id.error);
  const supabase = await createClient();
  const { error } = await supabase.from("contacts").delete().eq("id", id.data);
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return ok({ id: id.data });
}
