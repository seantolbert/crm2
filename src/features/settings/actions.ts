"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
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
});
export type SettingsInput = z.input<typeof settingsSchema>;

export async function saveSettings(input: SettingsInput): Promise<ActionResult<null>> {
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const user = await getUser();
  if (!user) return fail("Your session expired. Sign in again.");
  const supabase = await createClient();
  const { error } = await supabase.from("user_settings").upsert({ user_id: user.id, ...parsed.data });
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return ok(null);
}
