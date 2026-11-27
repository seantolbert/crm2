import type { CLIENT_STATUSES, ONBOARDING_STATUSES, PAYMENT_TYPES } from "@/config/domain";

export type ClientStatus = (typeof CLIENT_STATUSES)[number];
export type OnboardingStatus = (typeof ONBOARDING_STATUSES)[number];
export type PaymentType = (typeof PAYMENT_TYPES)[number];

export type WonDeal = { id: string; title: string; oneTimeValue: number; monthlyValue: number; closedAt: string; recurringEndsAt: string | null };
export type Payment = {
  id: string;
  dealId: string | null;
  amount: number;
  refundedAmount: number;
  type: PaymentType;
  status: "pending" | "succeeded" | "failed" | "refunded";
  method: string | null;
  paidAt: string | null;
};

export type ClientRow = {
  id: string;
  businessId: string;
  name: string;
  industry: string | null;
  city: string | null;
  status: ClientStatus;
  onboarding: OnboardingStatus;
  since: string;
  notes: string | null;
  deals: WonDeal[];
  payments: Payment[];
};

const counts = (p: Payment) => p.status === "succeeded" || p.status === "refunded";
const net = (p: Payment) => p.amount - p.refundedAmount;

/**
 * Per-deal balance, same rule as private.outstanding_total(): project value minus net
 * non-subscription payments recorded against that deal, floored at zero.
 */
export function dealBalance(deal: WonDeal, payments: Payment[]): number {
  const paid = payments.filter((p) => p.dealId === deal.id && counts(p) && p.type !== "subscription").reduce((s, p) => s + net(p), 0);
  return Math.max(0, deal.oneTimeValue - paid);
}

/** A client's figures, matching the dashboard's definitions (MRR only while the client is active). */
export function clientFigures(c: Pick<ClientRow, "status" | "deals" | "payments">, now = new Date()) {
  const t = now.getTime();
  const mrr =
    c.status === "active"
      ? c.deals.filter((d) => Date.parse(d.closedAt) <= t && (!d.recurringEndsAt || Date.parse(d.recurringEndsAt) > t)).reduce((s, d) => s + d.monthlyValue, 0)
      : 0;
  const outstanding = c.deals.reduce((s, d) => s + dealBalance(d, c.payments), 0);
  const collected = c.payments.filter(counts).reduce((s, p) => s + net(p), 0);
  const lastPaidAt = c.payments.filter((p) => counts(p) && p.paidAt).map((p) => p.paidAt!).sort().at(-1) ?? null;
  return { mrr, outstanding, collected, lastPaidAt };
}

/** The deal a new payment most likely belongs to: the oldest won deal with a balance, else the newest. */
export function defaultPaymentDeal(deals: WonDeal[], payments: Payment[]): string | null {
  const open = [...deals].sort((a, b) => a.closedAt.localeCompare(b.closedAt)).find((d) => dealBalance(d, payments) > 0);
  return open?.id ?? [...deals].sort((a, b) => b.closedAt.localeCompare(a.closedAt))[0]?.id ?? null;
}

export const CLIENT_STATUS_LABEL: Record<ClientStatus, string> = { active: "Active", paused: "Paused", churned: "Churned" };
export const PAYMENT_TYPE_LABEL: Record<PaymentType, string> = { deposit: "Deposit", final: "Final payment", subscription: "Monthly", other: "Other" };
