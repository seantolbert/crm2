"use client";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";
import { StageDot } from "@/components/shared/stage-pill";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { STAGE_META, STAGES, type Stage } from "@/config/domain";
import { cn } from "@/lib/utils/cn";
import { productLabel, type Product } from "@/features/products/types";
import { relativeDay } from "@/lib/utils/dates";
import { money, moneyCompact, pluralize } from "@/lib/utils/format";
import { moveDeal, updateDeal } from "../actions";
import { columns, daysInStage, moveConsequence, type PipelineDeal } from "../logic";

function DealCard({ d, tz, onOpen, draggable, product }: { d: PipelineDeal; tz: string; onOpen: () => void; draggable: boolean; product: Product | null }) {
  const days = daysInStage(d);
  const closed = d.stage === "won" || d.stage === "lost";
  return (
    <button
      type="button"
      onClick={onOpen}
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/deal", d.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      className="flex w-full flex-col gap-1.5 rounded-lg border border-border bg-card p-3 text-left hover:bg-elevated active:bg-elevated"
    >
      <span className="truncate text-name font-semibold">{d.businessName}</span>
      <span className="flex items-center gap-1.5 truncate text-meta text-muted-foreground">
        {product ? <span aria-hidden className="size-1.5 flex-none rounded-full" style={{ background: product.color ?? "var(--muted-foreground)" }} /> : null}
        <span className="truncate">{[d.title, d.industry].filter(Boolean).join(" · ")}</span>
      </span>
      <span className="flex items-baseline gap-2">
        <span className="text-[15px] font-semibold tracking-[-0.01em] tnum">{money(d.oneTimeValue)}</span>
        {d.monthlyValue ? <span className="text-meta text-subtle tnum">+{money(d.monthlyValue)}/mo</span> : null}
        <span className={cn("ml-auto text-label tnum", !closed && days >= 14 ? "text-warning" : "text-subtle")}>
          {closed ? relativeDay(new Date(d.closedAt ?? d.stageSince), tz) : `${days}d`}
        </span>
      </span>
      {d.stage === "lost" && d.lostReason ? <span className="truncate text-meta text-subtle">{d.lostReason}</span> : null}
      {!closed && d.nextTaskTitle ? (
        <span className="truncate border-t border-divider pt-1.5 text-meta text-muted-foreground">
          Next: {d.nextTaskTitle}
          {d.nextTaskDue ? ` · ${relativeDay(new Date(d.nextTaskDue), tz)}` : ""}
        </span>
      ) : null}
    </button>
  );
}

/** Deal sheet: values, stage, and what a stage change will set off. */
function DealSheet({ deal, onClose, onMove }: { deal: PipelineDeal | null; onClose: () => void; onMove: (d: PipelineDeal, s: Stage) => void }) {
  const [form, setForm] = useState({ title: "", one: "", monthly: "", stage: "prospect" as Stage, lostReason: "" });
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [seen, setSeen] = useState<string | null>(null);
  if (deal && seen !== deal.id) {
    setSeen(deal.id);
    setForm({ title: deal.title, one: String(deal.oneTimeValue), monthly: String(deal.monthlyValue), stage: deal.stage, lostReason: deal.lostReason ?? "" });
    setErrors({});
  }
  const [pending, start] = useTransition();
  const consequence = deal && form.stage !== deal.stage ? moveConsequence(form.stage, deal.businessName) : null;

  const save = () =>
    deal &&
    start(async () => {
      const valuesChanged = form.title !== deal.title || Number(form.one) !== deal.oneTimeValue || Number(form.monthly) !== deal.monthlyValue;
      if (valuesChanged) {
        const res = await updateDeal({ id: deal.id, title: form.title, one_time_value: Number(form.one || 0), monthly_recurring_value: Number(form.monthly || 0) });
        if (!res.ok) return setErrors(res.fieldErrors ?? { title: res.error });
      }
      if (form.stage !== deal.stage || (form.stage === "lost" && form.lostReason !== (deal.lostReason ?? ""))) {
        onMove({ ...deal, lostReason: form.lostReason || null }, form.stage);
      } else if (valuesChanged) toast.success("Deal saved");
      onClose();
    });

  return (
    <Sheet open={!!deal} onOpenChange={(o) => !o && !pending && onClose()} title={deal?.businessName ?? "Deal"}>
      {deal ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-3 pb-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-[3px]">
                <h2 className="truncate text-sheet font-semibold tracking-[-0.015em]">{deal.businessName}</h2>
                <Link href={`/prospects/${deal.businessId}?from=pipeline`} className="flex items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground">
                  View business <ExternalLink className="size-3" strokeWidth={1.75} aria-hidden />
                </Link>
              </div>
              <button type="button" onClick={onClose} disabled={pending} className="pt-0.5 text-[15px] text-muted-foreground hover:text-foreground">
                Cancel
              </button>
            </div>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-label font-medium text-muted-foreground">Stage</legend>
              <div className="grid grid-cols-2 gap-1.5">
                {STAGES.map((s) => {
                  const on = form.stage === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setForm((f) => ({ ...f, stage: s }))}
                      className={cn(
                        "flex h-11 items-center gap-2 rounded-md px-3 text-[14px] transition-colors",
                        on ? "border-[1.5px] border-primary bg-primary/10 font-semibold" : "border border-border bg-elevated font-medium hover:bg-[#2a3c46]",
                      )}
                    >
                      <StageDot stage={s} />
                      {STAGE_META[s].label}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            {consequence ? <p className="-mt-1 rounded-md bg-primary/8 px-3 py-2 text-[13px] leading-[1.4] text-muted-foreground">{consequence}</p> : null}
            {form.stage === "lost" ? (
              <Field label="Why was it lost?" htmlFor="deal-lost" hint="Optional. Helps spot patterns later.">
                <Input id="deal-lost" value={form.lostReason} maxLength={1000} onChange={(e) => setForm((f) => ({ ...f, lostReason: e.target.value }))} placeholder="Price, timing, went with someone else…" />
              </Field>
            ) : null}

            <Field label="Deal" htmlFor="deal-title" error={errors.title}>
              <Input id="deal-title" value={form.title} maxLength={200} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} aria-invalid={!!errors.title || undefined} />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Project value" htmlFor="deal-one" error={errors.one_time_value}>
                <Input id="deal-one" inputMode="decimal" value={form.one} onChange={(e) => setForm((f) => ({ ...f, one: e.target.value.replace(/[^\d.]/g, "") }))} className="tnum" />
              </Field>
              <Field label="Monthly" htmlFor="deal-monthly" error={errors.monthly_recurring_value}>
                <Input id="deal-monthly" inputMode="decimal" value={form.monthly} onChange={(e) => setForm((f) => ({ ...f, monthly: e.target.value.replace(/[^\d.]/g, "") }))} className="tnum" />
              </Field>
            </div>
          </div>
          <div className="flex-none border-t border-divider px-5 pt-3" style={{ paddingBottom: "calc(var(--safe-bottom) + 16px)" }}>
            <Button type="submit" variant="primary" size="xl" className="w-full" pending={pending} pendingLabel="Saving">
              {form.stage !== deal.stage ? `Move to ${STAGE_META[form.stage].label}` : "Save deal"}
            </Button>
          </div>
        </form>
      ) : null}
    </Sheet>
  );
}

/**
 * Pipeline board. Columns snap one at a time on phones; on desktop cards can also be
 * dragged between columns. Moves show immediately and roll back if the save fails.
 */
export function Board({ deals, tz, products }: { deals: PipelineDeal[]; tz: string; products: Product[] }) {
  const [productFilter, setProductFilter] = useState<string | null>(null);
  const productById = new Map(products.map((p) => [p.id, p]));
  const inUse = products.filter((p) => deals.some((d) => d.productId === p.id));
  const [shown, applyMove] = useOptimistic(deals, (state, m: { id: string; stage: Stage; lostReason: string | null }) =>
    state.map((d) => (d.id === m.id ? { ...d, stage: m.stage, stageSince: new Date().toISOString(), lostReason: m.lostReason ?? d.lostReason } : d)),
  );
  const [, start] = useTransition();
  const [openId, setOpenId] = useState<string | null>(null);
  const [over, setOver] = useState<Stage | null>(null);
  // Deals rarely sit at Prospect (they start when a visit moves a business past it), so an
  // empty Prospect column is hidden rather than taking the whole first screen on a phone.
  const cols = columns(productFilter ? shown.filter((d) => d.productId === productFilter) : shown).filter((c) => c.stage !== "prospect" || c.deals.length);
  const jump = (stage: Stage) =>
    document.getElementById(`col-${stage}`)?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });

  const move = (d: PipelineDeal, stage: Stage) =>
    start(async () => {
      if (stage === d.stage && stage !== "lost") return;
      applyMove({ id: d.id, stage, lostReason: d.lostReason });
      const res = await moveDeal({ dealId: d.id, stage, lostReason: stage === "lost" ? (d.lostReason ?? undefined) : undefined });
      if (!res.ok) return void toast.error(res.error);
      const undoable = stage !== "won" && stage !== "proposal_sent";
      toast.success(`${d.businessName} → ${STAGE_META[stage].label}`, {
        action: undoable && stage !== d.stage ? { label: "Undo", onClick: () => void moveDeal({ dealId: d.id, stage: d.stage }).then((r) => !r.ok && toast.error(r.error)) } : undefined,
      });
    });

  return (
    <>
      {inUse.length ? (
        <div role="group" aria-label="Filter by product" className="-mx-5 -mt-1 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] lg:mx-0 lg:px-0">
          <button type="button" aria-pressed={!productFilter} onClick={() => setProductFilter(null)} className={cn("flex h-8 flex-none items-center rounded-sm px-3 text-[13px] font-medium", !productFilter ? "bg-foreground text-background" : "border border-border text-muted-foreground hover:bg-elevated")}>
            All products
          </button>
          {inUse.map((p) => {
            const on = productFilter === p.id;
            return (
              <button key={p.id} type="button" aria-pressed={on} onClick={() => setProductFilter(on ? null : p.id)} className={cn("flex h-8 flex-none items-center gap-1.5 rounded-sm px-3 text-[13px] font-medium", on ? "bg-foreground text-background" : "border border-border text-muted-foreground hover:bg-elevated")}>
                <span aria-hidden className="size-1.5 rounded-full" style={{ background: p.color ?? "var(--muted-foreground)" }} />
                {productLabel(p)}
              </button>
            );
          })}
        </div>
      ) : null}
      <div role="group" aria-label="Jump to stage" className="-mx-5 -mt-1 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] lg:hidden">
        {cols.map((c) => (
          <button
            key={c.stage}
            type="button"
            onClick={() => jump(c.stage)}
            className="flex h-8 flex-none items-center gap-1.5 rounded-sm border border-border px-2.5 text-[13px] font-medium text-muted-foreground hover:bg-elevated hover:text-foreground"
          >
            <StageDot stage={c.stage} />
            {STAGE_META[c.stage].short}
            <span className="font-mono text-label text-subtle tnum">{c.deals.length}</span>
          </button>
        ))}
      </div>
      <div className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-4 [scrollbar-width:thin] lg:-mx-8 lg:snap-none lg:px-8">
        {cols.map((c) => (
          <section
            key={c.stage}
            id={`col-${c.stage}`}
            aria-label={`${STAGE_META[c.stage].label}, ${pluralize(c.deals.length, "deal")}`}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes("text/deal")) {
                e.preventDefault();
                setOver(c.stage);
              }
            }}
            onDragLeave={() => setOver((o) => (o === c.stage ? null : o))}
            onDrop={(e) => {
              e.preventDefault();
              setOver(null);
              const d = shown.find((x) => x.id === e.dataTransfer.getData("text/deal"));
              if (!d || d.stage === c.stage) return;
              // Moves with side effects or a reason to capture go through the sheet.
              if (c.stage === "won" || c.stage === "proposal_sent" || c.stage === "lost") {
                setOpenId(d.id);
                return;
              }
              move(d, c.stage);
            }}
            className={cn(
              "flex w-[82vw] max-w-[300px] flex-none snap-start flex-col gap-2 rounded-xl border bg-ground p-2.5 transition-colors lg:w-[272px]",
              over === c.stage ? "border-primary" : "border-elevated",
            )}
          >
            <header className="flex items-center gap-2 px-1 pt-0.5">
              <StageDot stage={c.stage} />
              <h2 className="text-[14px] font-semibold">{STAGE_META[c.stage].label}</h2>
              <span className="font-mono text-label text-subtle tnum">{c.deals.length}</span>
              <span className="ml-auto text-label font-medium text-muted-foreground tnum">{c.total ? moneyCompact(c.total) : ""}</span>
            </header>
            {c.stage === "won" || c.stage === "lost" ? <p className="-mt-1 px-1 text-[11px] text-subtle">Last 30 days</p> : null}
            {c.deals.length ? (
              c.deals.map((d) => <DealCard key={d.id} d={d} tz={tz} onOpen={() => setOpenId(d.id)} draggable product={d.productId ? (productById.get(d.productId) ?? null) : null} />)
            ) : (
              <p className="rounded-lg border border-dashed border-border px-3 py-5 text-center text-[12.5px] text-subtle">No deals</p>
            )}
          </section>
        ))}
      </div>
      <DealSheet deal={shown.find((d) => d.id === openId) ?? null} onClose={() => setOpenId(null)} onMove={move} />
    </>
  );
}
