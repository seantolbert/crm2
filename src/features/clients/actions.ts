"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CLIENT_STATUSES, ONBOARDING_STATUSES, PAYMENT_TYPES } from "@/config/domain";
import { createClient } from "@/lib/supabase/server";
import { dbError, fromZod, ok, uuid, type ActionResult } from "@/lib/validation/action";

const clientSchema = z.object({
  id: z.uuid(),
  status: z.enum(CLIENT_STATUSES),
  onboarding_status: z.enum(ONBOARDING_STATUSES),
  notes: z.string().trim().max(10000).transform((v) => v || null),
});

export async function updateClient(input: z.input<typeof clientSchema>): Promise<ActionResult<{ id: string }>> {
  const parsed = clientSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const { id, ...values } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("clients").update(values).eq("id", id);
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return ok({ id });
}

const paymentSchema = z.object({
  business_id: z.uuid(),
  deal_id: z.uuid().nullable(),
  amount: z.number({ error: "Enter an amount" }).positive("Enter an amount above $0").max(10_000_000),
  payment_type: z.enum(PAYMENT_TYPES),
  payment_method: z.string().trim().max(50).transform((v) => v || null),
  paid_at: z.iso.datetime({ offset: true }),
});

/** Records a received payment by hand (cash, check, Zelle…). Stripe payments will arrive by webhook. */
export async function recordPayment(input: z.input<typeof paymentSchema>): Promise<ActionResult<{ id: string }>> {
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payments")
    .insert({ ...parsed.data, status: "succeeded" })
    .select("id")
    .single();
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return ok({ id: data.id });
}

/** Removes a payment recorded by mistake (the toast's Undo). */
export async function deletePayment(paymentId: string): Promise<ActionResult<{ id: string }>> {
  const id = uuid.safeParse(paymentId);
  if (!id.success) return fromZod(id.error);
  const supabase = await createClient();
  const { error } = await supabase.from("payments").delete().eq("id", id.data).is("external_payment_id", null);
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return ok({ id: id.data });
}
