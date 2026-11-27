import "server-only";
import { cache } from "react";
import { createClient, getUser } from "@/lib/supabase/server";
import { DEFAULT_TZ, startOfDay } from "@/lib/utils/dates";

export type Settings = {
  displayName: string | null;
  defaultCity: string | null;
  defaultState: string | null;
  defaultDealValue: number;
  defaultMonthlyValue: number;
  timezone: string;
  travelMode: "walking" | "driving";
  visitMinutes: number;
  startAddress: string | null;
  start: { lat: number; lng: number } | null;
  fieldHours: number;
};

export const getSettings = cache(async (): Promise<Settings> => {
  const user = await getUser();
  const supabase = await createClient();
  const { data } = user
    ? await supabase.from("user_settings").select("*").eq("user_id", user.id).maybeSingle()
    : { data: null };
  return {
    displayName: data?.display_name ?? null,
    defaultCity: data?.default_city ?? null,
    defaultState: data?.default_state ?? null,
    defaultDealValue: Number(data?.default_deal_value ?? 1000),
    defaultMonthlyValue: Number(data?.default_monthly_value ?? 75),
    timezone: data?.timezone ?? DEFAULT_TZ,
    travelMode: (data?.travel_mode as Settings["travelMode"]) ?? "walking",
    visitMinutes: data?.visit_minutes ?? 20,
    startAddress: data?.start_address ?? null,
    start: data?.start_latitude != null && data.start_longitude != null ? { lat: data.start_latitude, lng: data.start_longitude } : null,
    fieldHours: Number(data?.field_hours ?? 4),
  };
});

/** Tasks badge: open tasks due by the end of today (including overdue). */
export const getDueTaskCount = cache(async (): Promise<number> => {
  const { timezone } = await getSettings();
  const supabase = await createClient();
  const { count } = await supabase
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .in("status", ["pending", "in_progress"])
    .lt("due_at", startOfDay(timezone, 1).toISOString());
  return count ?? 0;
});
