"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { TASK_TYPES } from "@/config/domain";
import { createClient } from "@/lib/supabase/server";
import { dbError, fromZod, ok, uuid, type ActionResult } from "@/lib/validation/action";

function revalidateAll() {
  revalidatePath("/", "layout");
}

export async function completeTask(taskId: string): Promise<ActionResult<{ id: string }>> {
  const id = uuid.safeParse(taskId);
  if (!id.success) return fromZod(id.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_task", { p_task_id: id.data });
  if (error) return dbError(error);
  revalidateAll();
  return ok({ id: id.data });
}

export async function reopenTask(taskId: string): Promise<ActionResult<{ id: string }>> {
  const id = uuid.safeParse(taskId);
  if (!id.success) return fromZod(id.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("reopen_task", { p_task_id: id.data });
  if (error) return dbError(error);
  revalidateAll();
  return ok({ id: id.data });
}

const taskSchema = z.object({
  id: z.uuid().optional(),
  title: z.string().trim().min(1, "Give the task a title").max(200),
  description: z.string().trim().max(5000).optional().transform((v) => v || null),
  task_type: z.enum(TASK_TYPES).default("follow_up"),
  priority: z.enum(["low", "medium", "high"]).nullable().optional(),
  due_at: z.iso.datetime({ offset: true }).nullable().optional(),
  business_id: z.uuid().nullable().optional(),
  deal_id: z.uuid().nullable().optional(),
});
export type TaskInput = z.input<typeof taskSchema>;

export async function saveTask(input: TaskInput): Promise<ActionResult<{ id: string }>> {
  const parsed = taskSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const { id, ...values } = parsed.data;
  const supabase = await createClient();
  const row = { ...values, priority: values.priority ?? null, due_at: values.due_at ?? null, business_id: values.business_id ?? null, deal_id: values.deal_id ?? null };
  const res = id
    ? await supabase.from("tasks").update(row).eq("id", id).select("id").single()
    : await supabase.from("tasks").insert(row).select("id").single();
  if (res.error) return dbError(res.error);
  revalidateAll();
  return ok({ id: res.data.id });
}

export async function rescheduleTask(taskId: string, dueAt: string | null): Promise<ActionResult<{ id: string }>> {
  const parsed = z.object({ id: z.uuid(), due: z.iso.datetime({ offset: true }).nullable() }).safeParse({ id: taskId, due: dueAt });
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("tasks").update({ due_at: parsed.data.due }).eq("id", parsed.data.id);
  if (error) return dbError(error);
  revalidateAll();
  return ok({ id: parsed.data.id });
}

export async function deleteTask(taskId: string): Promise<ActionResult<{ id: string }>> {
  const id = uuid.safeParse(taskId);
  if (!id.success) return fromZod(id.error);
  const supabase = await createClient();
  const { error } = await supabase.from("tasks").delete().eq("id", id.data);
  if (error) return dbError(error);
  revalidateAll();
  return ok({ id: id.data });
}
