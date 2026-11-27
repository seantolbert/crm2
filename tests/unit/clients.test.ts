import { describe, expect, it } from "vitest";
import { clientFigures, dealBalance, defaultPaymentDeal, type Payment, type WonDeal } from "@/features/clients/logic";

const d1: WonDeal = { id: "d1", title: "Website", oneTimeValue: 4800, monthlyValue: 150, closedAt: "2026-10-01T00:00:00Z", recurringEndsAt: null };
const d2: WonDeal = { id: "d2", title: "SEO add-on", oneTimeValue: 600, monthlyValue: 50, closedAt: "2026-11-01T00:00:00Z", recurringEndsAt: "2026-11-15T00:00:00Z" };
const pay = (o: Partial<Payment>): Payment => ({ id: "p", dealId: "d1", amount: 100, refundedAmount: 0, type: "deposit", status: "succeeded", method: null, paidAt: "2026-10-02T00:00:00Z", ...o });
const now = new Date("2026-11-27T00:00:00Z");

describe("client figures", () => {
  it("nets refunds, ignores subscriptions and other deals in a deal's balance", () => {
    const payments = [
      pay({ amount: 2400 }),
      pay({ amount: 500, refundedAmount: 100 }),
      pay({ amount: 150, type: "subscription" }),
      pay({ amount: 999, status: "pending" }),
      pay({ amount: 300, dealId: "d2" }),
    ];
    expect(dealBalance(d1, payments)).toBe(2000);
    expect(dealBalance(d2, payments)).toBe(300);
    const f = clientFigures({ status: "active", deals: [d1, d2], payments }, now);
    // d2's recurring ended before now, so only d1 counts toward MRR.
    expect(f).toEqual({ mrr: 150, outstanding: 2300, collected: 3250, lastPaidAt: "2026-10-02T00:00:00Z" });
  });
  it("counts no MRR for paused or churned clients", () => {
    expect(clientFigures({ status: "paused", deals: [d1], payments: [] }, now).mrr).toBe(0);
  });
  it("defaults a new payment to the oldest deal with a balance", () => {
    expect(defaultPaymentDeal([d2, d1], [])).toBe("d1");
    expect(defaultPaymentDeal([d1, d2], [pay({ amount: 4800 })])).toBe("d2");
    expect(defaultPaymentDeal([d1], [pay({ amount: 4800 })])).toBe("d1");
    expect(defaultPaymentDeal([], [])).toBeNull();
  });
});
