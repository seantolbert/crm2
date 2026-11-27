import "server-only";
import { toTaskItem, type TaskItem } from "@/features/dashboard/queries";
import { createClient } from "@/lib/supabase/server";

const COLUMNS = "id, title, due_at, status, priority, task_type, business_id, deal_id, completed_at, description, businesses(name)";

/** Open tasks, soonest first, undated last. */
export async function getOpenTasks(limit = 500): Promise<TaskItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .select(COLUMNS)
    .in("status", ["pending", "in_progress"])
    .order("due_at", { ascending: true, nullsFirst: false })
    .order("created_at")
    .limit(limit);
  if (error) throw error;
  return (data ?? []).map(toTaskItem);
}

/** Completed in the last 30 days, most recent first. */
export async function getDoneTasks(limit = 200): Promise<TaskItem[]> {
  const supabase = await createClient();
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const { data, error } = await supabase
    .from("tasks")
    .select(COLUMNS)
    .eq("status", "completed")
    .gte("completed_at", since)
    .order("completed_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []).map(toTaskItem);
}

export async function getTask(id: string): Promise<TaskItem | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("tasks").select(COLUMNS).eq("id", id).maybeSingle();
  return data ? toTaskItem(data) : null;
}

export type BusinessOption = { id: string; name: string; city: string | null };

/** Lean list for the task sheet's business picker. */
export async function getBusinessOptions(): Promise<BusinessOption[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("businesses").select("id, name, city").order("name").limit(5000);
  return data ?? [];
}
