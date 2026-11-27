"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { INTERACTION_TYPES, OUTCOMES, STAGES } from "@/config/domain";
import { createClient } from "@/lib/supabase/server";
import { dbError, fromZod, ok, uuid, type ActionResult } from "@/lib/validation/action";

const logSchema = z.object({
  business_id: z.uuid(),
  interaction_type: z.enum(INTERACTION_TYPES),
  outcome: z.enum(OUTCOMES).nullable().optional(),
  notes: z.string().trim().max(10000, "Notes are too long").optional(),
  stage: z.enum(STAGES).nullable().optional(),
  follow_up_at: z.iso.datetime({ offset: true }).nullable().optional(),
  follow_up_title: z.string().trim().max(200).optional(),
  contact_id: z.uuid().nullable().optional(),
  client_request_id: z.uuid(),
});
export type LogInteractionInput = z.input<typeof logSchema>;
export type LogInteractionResult = { interactionId: string; taskId: string | null; stageChanged: boolean; undoable: boolean };

/**
 * Visit logger (1e). One transactional RPC: interaction, visited/route-stop bookkeeping,
 * stage change (with its automations) and the follow-up task. `client_request_id` makes
 * a retried save return the first result instead of logging twice.
 */
export async function logInteraction(input: LogInteractionInput): Promise<ActionResult<LogInteractionResult>> {
  const parsed = logSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("log_interaction", {
    p_business_id: v.business_id,
    p_interaction_type: v.interaction_type,
    p_outcome: v.outcome ?? undefined,
    p_notes: v.notes || undefined,
    p_stage: v.stage ?? undefined,
    p_follow_up_at: v.follow_up_at ?? undefined,
    p_follow_up_title: v.follow_up_title || undefined,
    p_contact_id: v.contact_id ?? undefined,
    p_client_request_id: v.client_request_id,
  });
  if (error) return dbError(error);
  const r = (data ?? {}) as Record<string, unknown>;
  revalidatePath("/", "layout");
  return ok({
    interactionId: String(r.interaction_id),
    taskId: (r.task_id as string | null) ?? null,
    stageChanged: Boolean(r.stage_changed),
    undoable: Boolean(r.undoable),
  });
}

/** Undo within 10 minutes; the RPC refuses once proposal/won automations have run. */
export async function undoInteraction(interactionId: string): Promise<ActionResult<{ id: string }>> {
  const id = uuid.safeParse(interactionId);
  if (!id.success) return fromZod(id.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("undo_interaction", { p_interaction_id: id.data });
  if (error) return dbError(error, "Couldn't undo.");
  revalidatePath("/", "layout");
  return ok({ id: id.data });
}
