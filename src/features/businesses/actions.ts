"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { STAGES } from "@/config/domain";
import { createClient } from "@/lib/supabase/server";
import { dbError, fromZod, ok, type ActionResult } from "@/lib/validation/action";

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
