import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ClientRow, ClientStatus, OnboardingStatus, Payment } from "./logic";

/** Every client with its won deals and payments, newest client first. */
export async function getClients(): Promise<ClientRow[]> {
  const supabase = await createClient();
  const { data: clients, error } = await supabase
    .from("clients")
    .select("id, business_id, status, onboarding_status, became_client_at, notes, businesses(name, industry, city)")
    .order("became_client_at", { ascending: false })
    .limit(1000);
  if (error) throw error;
  if (!clients?.length) return [];
  const ids = clients.map((c) => c.business_id);
  const [{ data: deals }, { data: payments }] = await Promise.all([
    supabase.from("deals").select("id, business_id, title, one_time_value, monthly_recurring_value, closed_at, recurring_ends_at").eq("stage", "won").in("business_id", ids),
    supabase
      .from("payments")
      .select("id, business_id, deal_id, amount, refunded_amount, payment_type, status, payment_method, paid_at, created_at")
      .in("business_id", ids)
      .order("paid_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false }),
  ]);
  return clients.map((c) => ({
    id: c.id,
    businessId: c.business_id,
    name: c.businesses?.name ?? "Unknown business",
    industry: c.businesses?.industry ?? null,
    city: c.businesses?.city ?? null,
    status: c.status as ClientStatus,
    onboarding: c.onboarding_status as OnboardingStatus,
    since: c.became_client_at,
    notes: c.notes,
    deals: (deals ?? [])
      .filter((d) => d.business_id === c.business_id)
      .map((d) => ({
        id: d.id,
        title: d.title,
        oneTimeValue: Number(d.one_time_value),
        monthlyValue: Number(d.monthly_recurring_value),
        closedAt: d.closed_at!,
        recurringEndsAt: d.recurring_ends_at,
      })),
    payments: (payments ?? [])
      .filter((p) => p.business_id === c.business_id)
      .map(
        (p): Payment => ({
          id: p.id,
          dealId: p.deal_id,
          amount: Number(p.amount),
          refundedAmount: Number(p.refunded_amount),
          type: p.payment_type as Payment["type"],
          status: p.status as Payment["status"],
          method: p.payment_method,
          paidAt: p.paid_at,
        }),
      ),
  }));
}
