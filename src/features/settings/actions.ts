"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { geocode } from "@/lib/maps/geocode";
import { createClient, getUser } from "@/lib/supabase/server";
import { dbError, fromZod, ok, fail, type ActionResult } from "@/lib/validation/action";

const money = z.coerce.number().min(0, "Must be 0 or more").max(1_000_000);
const settingsSchema = z.object({
  display_name: z.string().trim().max(80).transform((v) => v || null),
  default_city: z.string().trim().max(80).transform((v) => v || null),
  default_state: z.string().trim().max(40).transform((v) => v || null),
  default_deal_value: money,
  default_monthly_value: money,
  timezone: z.string().refine((tz) => {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "Unknown time zone"),
  travel_mode: z.enum(["walking", "driving"]),
  visit_minutes: z.coerce.number().int().min(0).max(240),
  start_address: z.string().trim().max(300).transform((v) => v || null),
  field_hours: z.coerce.number().min(0.5, "At least half an hour").max(12, "12 hours at most"),
});
export type SettingsInput = z.input<typeof settingsSchema>;

export async function saveSettings(input: SettingsInput): Promise<ActionResult<null>> {
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const user = await getUser();
  if (!user) return fail("Your session expired. Sign in again.");
  const supabase = await createClient();
  // Locate the start address only when it changes; keep the old point if lookup fails.
  const { data: current } = await supabase.from("user_settings").select("start_address, start_latitude").eq("user_id", user.id).maybeSingle();
  let point: { start_latitude: number | null; start_longitude: number | null } | null = null;
  if (!parsed.data.start_address) point = { start_latitude: null, start_longitude: null };
  else if (parsed.data.start_address !== current?.start_address || current?.start_latitude == null) {
    const g = await geocode(parsed.data.start_address);
    if (!g) return fail("Couldn't find that start address. Check it, or leave it blank.", { start_address: "Address not found" });
    point = { start_latitude: g.lat, start_longitude: g.lng };
  }
  const { error } = await supabase.from("user_settings").upsert({ user_id: user.id, ...parsed.data, ...(point ?? {}) });
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return ok(null);
}
