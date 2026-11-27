"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { STAGES } from "@/config/domain";
import { createClient } from "@/lib/supabase/server";
import { dbError, fromZod, ok, type ActionResult } from "@/lib/validation/action";

const moveSchema = z.object({ dealId: z.uuid(), stage: z.enum(STAGES), lostReason: z.string().trim().max(1000).optional() });

/** Board move. set_deal_stage runs the same automations as every other stage change. */
export async function moveDeal(input: z.input<typeof moveSchema>): Promise<ActionResult<{ id: string }>> {
  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_deal_stage", {
    p_deal_id: parsed.data.dealId,
    p_stage: parsed.data.stage,
    p_lost_reason: parsed.data.lostReason || undefined,
  });
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return ok({ id: parsed.data.dealId });
}

const money = z.number().min(0, "Can't be negative").max(10_000_000);
const dealSchema = z.object({
  id: z.uuid(),
  title: z.string().trim().min(1, "Give the deal a name").max(200),
  one_time_value: money,
  monthly_recurring_value: money,
});

export async function updateDeal(input: z.input<typeof dealSchema>): Promise<ActionResult<{ id: string }>> {
  const parsed = dealSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const { id, ...values } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("deals").update(values).eq("id", id);
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return ok({ id });
}
