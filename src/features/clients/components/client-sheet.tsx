"use client";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { NativeSelect } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { CLIENT_STATUSES, ONBOARDING_LABEL, ONBOARDING_STATUSES, PAYMENT_TYPES } from "@/config/domain";
import { dueInstant } from "@/features/tasks/logic";
import { cn } from "@/lib/utils/cn";
import { dayKey, shortDay } from "@/lib/utils/dates";
import { money } from "@/lib/utils/format";
import { deletePayment, recordPayment, updateClient } from "../actions";
import { CLIENT_STATUS_LABEL, clientFigures, dealBalance, defaultPaymentDeal, PAYMENT_TYPE_LABEL, type ClientRow, type PaymentType } from "../logic";

const overline = "text-overline font-semibold tracking-[0.08em] text-subtle uppercase";

function PaymentForm({ client, tz, onDone }: { client: ClientRow; tz: string; onDone: () => void }) {
  const [f, setF] = useState(() => ({
    amount: "",
    type: (client.payments.some((p) => p.type === "deposit") ? "final" : "deposit") as PaymentType,
    method: "",
    day: dayKey(new Date(), tz),
    dealId: defaultPaymentDeal(client.deals, client.payments) ?? "",
  }));
  const [err, setErr] = useState<string | undefined>();
  const [pending, start] = useTransition();
  const save = () =>
    start(async () => {
      setErr(undefined);
      const res = await recordPayment({
        business_id: client.businessId,
        deal_id: f.dealId || null,
        amount: Number(f.amount),
        payment_type: f.type,
        payment_method: f.method,
        paid_at: dueInstant(f.day, "12:00", tz) ?? new Date().toISOString(),
      });
      if (!res.ok) return setErr(res.fieldErrors?.amount ?? res.error);
      const id = res.data.id;
      toast.success(`Payment recorded · ${money(Number(f.amount))}`, {
        action: { label: "Undo", onClick: () => void deletePayment(id).then((r) => !r.ok && toast.error(r.error)) },
      });
      onDone();
    });
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-background p-3">
      <div className="grid grid-cols-2 gap-2">
        <Field label="Amount" htmlFor="pay-amount" error={err}>
          <Input id="pay-amount" inputMode="decimal" autoFocus value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(/[^\d.]/g, "") })} placeholder="0" className="tnum" aria-invalid={!!err || undefined} />
        </Field>
        <Field label="Date" htmlFor="pay-day">
          <input id="pay-day" type="date" value={f.day} max={dayKey(new Date(), tz)} onChange={(e) => setF({ ...f, day: e.target.value })} className="h-11 w-full rounded-md border border-border bg-elevated px-3 text-body font-medium text-foreground outline-none focus-visible:border-primary" />
        </Field>
        <Field label="Type" htmlFor="pay-type">
          <NativeSelect id="pay-type" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as PaymentType })}>
            {PAYMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {PAYMENT_TYPE_LABEL[t]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Method" htmlFor="pay-method">
          <Input id="pay-method" value={f.method} maxLength={50} onChange={(e) => setF({ ...f, method: e.target.value })} placeholder="Check, Zelle…" />
        </Field>
      </div>
      {client.deals.length > 1 ? (
        <Field label="For" htmlFor="pay-deal">
          <NativeSelect id="pay-deal" value={f.dealId} onChange={(e) => setF({ ...f, dealId: e.target.value })}>
            {client.deals.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title} · {money(dealBalance(d, client.payments))} due
              </option>
            ))}
          </NativeSelect>
        </Field>
      ) : null}
      <div className="flex gap-2">
        <Button type="button" variant="secondary" className="flex-1" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
        <Button type="button" variant="primary" className="flex-1" onClick={save} pending={pending} pendingLabel="Saving">
          Record payment
        </Button>
      </div>
    </div>
  );
}

/** Client sheet (`?client=<id>`): status, onboarding, balance, payments, notes. */
export function ClientSheet({ clients, tz }: { clients: ClientRow[]; tz: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const client = clients.find((c) => c.id === params.get("client")) ?? null;
  const close = () => {
    const next = new URLSearchParams(params);
    next.delete("client");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const [form, setForm] = useState({ status: "active" as ClientRow["status"], onboarding: "not_started" as ClientRow["onboarding"], notes: "" });
  const [paying, setPaying] = useState(false);
  const [seen, setSeen] = useState<string | null>(null);
  if (client && seen !== client.id) {
    setSeen(client.id);
    setForm({ status: client.status, onboarding: client.onboarding, notes: client.notes ?? "" });
    setPaying(false);
  }
  const [pending, start] = useTransition();
  const dirty = client && (form.status !== client.status || form.onboarding !== client.onboarding || form.notes !== (client.notes ?? ""));
  const save = () =>
    client &&
    start(async () => {
      const res = await updateClient({ id: client.id, status: form.status, onboarding_status: form.onboarding, notes: form.notes });
      if (!res.ok) return void toast.error(res.error);
      toast.success("Client saved");
      close();
    });

  const fig = client ? clientFigures(client) : null;
  return (
    <Sheet open={!!client} onOpenChange={(o) => !o && !pending && close()} title={client?.name ?? "Client"}>
      {client && fig ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-3 pb-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-[3px]">
                <h2 className="truncate text-sheet font-semibold tracking-[-0.015em]">{client.name}</h2>
                <Link href={`/prospects/${client.businessId}?from=clients`} className="flex items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground">
                  Client since {shortDay(new Date(client.since), tz)} · View business <ExternalLink className="size-3" strokeWidth={1.75} aria-hidden />
                </Link>
              </div>
              <button type="button" onClick={close} disabled={pending} className="pt-0.5 text-[15px] text-muted-foreground hover:text-foreground">
                Close
              </button>
            </div>

            <div className="grid grid-cols-3 rounded-lg border border-border bg-card">
              {[
                { label: "MRR", value: money(fig.mrr) },
                { label: "Outstanding", value: money(fig.outstanding), warn: fig.outstanding > 0 },
                { label: "Collected", value: money(fig.collected) },
              ].map((m, i) => (
                <div key={m.label} className={cn("flex flex-col gap-0.5 px-3 py-2.5", i < 2 && "border-r border-border")}>
                  <span className="text-label text-muted-foreground">{m.label}</span>
                  <span className={cn("text-[17px] font-semibold tnum", m.warn && "text-warning")}>{m.value}</span>
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-label font-medium text-muted-foreground">Status</span>
              <Segmented label="Client status" value={form.status} onChange={(status) => setForm((f) => ({ ...f, status }))} options={CLIENT_STATUSES.map((s) => ({ value: s, label: CLIENT_STATUS_LABEL[s] }))} />
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-label font-medium text-muted-foreground">Onboarding</span>
              <Segmented label="Onboarding" value={form.onboarding} onChange={(onboarding) => setForm((f) => ({ ...f, onboarding }))} options={ONBOARDING_STATUSES.map((s) => ({ value: s, label: ONBOARDING_LABEL[s] }))} />
            </div>

            <section className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between">
                <h3 className={overline}>Payments</h3>
                {!paying ? (
                  <button type="button" onClick={() => setPaying(true)} className="text-[13px] font-semibold text-primary hover:text-primary-hover">
                    Record payment
                  </button>
                ) : null}
              </div>
              {paying ? <PaymentForm client={client} tz={tz} onDone={() => setPaying(false)} /> : null}
              {client.payments.length ? (
                <ul className="flex flex-col">
                  {client.payments.slice(0, 8).map((p) => (
                    <li key={p.id} className="flex items-baseline gap-2 border-b border-divider py-2 text-body last:border-b-0">
                      <span className="flex-1">
                        {PAYMENT_TYPE_LABEL[p.type]}
                        <span className="text-meta text-subtle">
                          {[p.method, p.paidAt ? shortDay(new Date(p.paidAt), tz) : p.status].filter(Boolean).map((x) => ` · ${x}`)}
                          {p.refundedAmount ? ` · ${money(p.refundedAmount)} refunded` : ""}
                        </span>
                      </span>
                      <span className={cn("font-mono font-medium tnum", p.status !== "succeeded" && "text-subtle line-through")}>{money(p.amount)}</span>
                    </li>
                  ))}
                </ul>
              ) : !paying ? (
                <p className="text-[13px] text-subtle">No payments recorded yet.</p>
              ) : null}
            </section>

            {client.deals.length ? (
              <section className="flex flex-col gap-2">
                <h3 className={overline}>Won deals</h3>
                <ul className="flex flex-col">
                  {client.deals.map((d) => (
                    <li key={d.id} className="flex items-baseline gap-2 border-b border-divider py-2 text-body last:border-b-0">
                      <span className="flex-1 truncate">{d.title}</span>
                      <span className="text-meta text-subtle tnum">{d.monthlyValue ? `+${money(d.monthlyValue)}/mo · ` : ""}</span>
                      <span className="font-mono font-medium tnum">{money(d.oneTimeValue)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <Field label="Notes" htmlFor="client-notes">
              <Textarea id="client-notes" value={form.notes} maxLength={10000} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Logins, preferences, renewal dates…" />
            </Field>
          </div>
          <div className="flex-none border-t border-divider px-5 pt-3" style={{ paddingBottom: "calc(var(--safe-bottom) + 16px)" }}>
            <Button type="button" variant="primary" size="xl" className="w-full" onClick={save} disabled={!dirty} pending={pending} pendingLabel="Saving">
              Save client
            </Button>
          </div>
        </div>
      ) : null}
    </Sheet>
  );
}
