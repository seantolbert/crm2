"use client";
import { Check, ChevronRight, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ToggleChip } from "@/components/ui/chip";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/utils/cn";
import { money } from "@/lib/utils/format";
import { addProducts, deleteProduct, saveProduct } from "../actions";
import { PRODUCT_COLORS, PRODUCT_KIND_LABEL, PRODUCT_KINDS, PRODUCT_PRESETS, type Product, type ProductKind } from "../types";

const splitWords = (s: string) =>
  s
    .split(",")
    .map((w) => w.trim())
    .filter(Boolean);

export function ProductDot({ color, size = 8 }: { color: string | null; size?: number }) {
  return <span aria-hidden className="inline-block flex-none rounded-full" style={{ width: size, height: size, background: color ?? "var(--muted-foreground)" }} />;
}

type Draft = {
  name: string;
  short_name: string;
  kind: ProductKind;
  search_terms: string;
  place_types: string;
  one_time_value: string;
  monthly_value: string;
  pitch: string;
  color: string;
  active: boolean;
};

function ProductSheet({ product, nextColor, onClose, open }: { product: Product | null; nextColor: string; onClose: () => void; open: boolean }) {
  const init = (): Draft => ({
    name: product?.name ?? "",
    short_name: product?.shortName ?? "",
    kind: product?.kind ?? "website",
    search_terms: product?.searchTerms.join(", ") ?? "",
    place_types: product?.placeTypes.join(", ") ?? "",
    one_time_value: product ? String(product.oneTimeValue) : "",
    monthly_value: product ? String(product.monthlyValue) : "",
    pitch: product?.pitch ?? "",
    color: product?.color ?? nextColor,
    active: product?.active ?? true,
  });
  const [d, setD] = useState(init);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const key = `${open}:${product?.id ?? "new"}`;
  const [seen, setSeen] = useState(key);
  if (seen !== key) {
    setSeen(key);
    if (open) {
      setD(init());
      setErrors({});
    }
  }
  const [pending, start] = useTransition();
  const [armed, setArmed] = useState(false);
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));

  const save = () =>
    start(async () => {
      setErrors({});
      const res = await saveProduct({
        id: product?.id,
        name: d.name,
        short_name: d.short_name,
        kind: d.kind,
        search_terms: splitWords(d.search_terms),
        place_types: splitWords(d.place_types),
        one_time_value: Number(d.one_time_value || 0),
        monthly_value: Number(d.monthly_value || 0),
        pitch: d.pitch,
        color: d.color,
        active: d.active,
        sort_order: product?.sortOrder ?? 0,
      });
      if (!res.ok) return setErrors(res.fieldErrors ?? { name: res.error });
      toast.success(product ? "Product saved" : "Product added");
      onClose();
    });

  return (
    <Sheet open={open} onOpenChange={(o) => !o && !pending && onClose()} title={product ? "Edit product" : "New product"}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-3 pb-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sheet font-semibold tracking-[-0.015em]">{product ? "Edit product" : "New product"}</h2>
            <button type="button" onClick={onClose} disabled={pending} className="text-[15px] text-muted-foreground hover:text-foreground">
              Cancel
            </button>
          </div>
          <Field label="Name" htmlFor="pr-name" error={errors.name}>
            <Input id="pr-name" value={d.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} placeholder="Auto repair website" required />
          </Field>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <Field label="Short label" htmlFor="pr-short" hint="Shown on chips">
              <Input id="pr-short" value={d.short_name} maxLength={40} onChange={(e) => set({ short_name: e.target.value })} placeholder="Auto repair" />
            </Field>
            <div className="flex flex-col gap-2">
              <span className="text-label font-medium text-muted-foreground">Color</span>
              <div className="flex h-11 items-center gap-1.5" role="radiogroup" aria-label="Color">
                {PRODUCT_COLORS.slice(0, 5).map((c) => (
                  <button key={c} type="button" role="radio" aria-checked={d.color === c} aria-label={c} onClick={() => set({ color: c })} className={cn("size-6 rounded-full", d.color === c && "ring-2 ring-foreground ring-offset-2 ring-offset-card")} style={{ background: c }} />
                ))}
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-label font-medium text-muted-foreground">Kind</span>
            <Segmented label="Kind" value={d.kind} onChange={(kind) => set({ kind })} options={PRODUCT_KINDS.map((k) => ({ value: k, label: PRODUCT_KIND_LABEL[k] }))} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="One-time price" htmlFor="pr-one">
              <Input id="pr-one" inputMode="decimal" value={d.one_time_value} onChange={(e) => set({ one_time_value: e.target.value.replace(/[^\d.]/g, "") })} className="tnum" placeholder="0" />
            </Field>
            <Field label="Monthly" htmlFor="pr-monthly">
              <Input id="pr-monthly" inputMode="decimal" value={d.monthly_value} onChange={(e) => set({ monthly_value: e.target.value.replace(/[^\d.]/g, "") })} className="tnum" placeholder="0" />
            </Field>
          </div>
          <Field label="Who buys it: search words" htmlFor="pr-terms" error={errors.search_terms} hint="Comma-separated. Used to find businesses, e.g. auto repair shop, mechanic">
            <Textarea id="pr-terms" value={d.search_terms} onChange={(e) => set({ search_terms: e.target.value })} className="min-h-[60px]" />
          </Field>
          <Field label="Google business types" htmlFor="pr-types" error={errors.place_types} hint="Optional. Google's category names, e.g. car_repair, barber_shop. Narrows searches.">
            <Input id="pr-types" value={d.place_types} onChange={(e) => set({ place_types: e.target.value })} className="font-mono text-[13px]" autoCapitalize="none" spellCheck={false} />
          </Field>
          <Field label="Pitch notes" htmlFor="pr-pitch">
            <Textarea id="pr-pitch" value={d.pitch} maxLength={5000} onChange={(e) => set({ pitch: e.target.value })} placeholder="What to lead with, common objections…" />
          </Field>
          <ToggleChip label="Active (offered in Find and pickers)" checked={d.active} onCheckedChange={(active) => set({ active })} />
          {product ? (
            <Button
              type="button"
              variant="destructive"
              disabled={pending}
              onClick={() => {
                if (!armed) {
                  setArmed(true);
                  setTimeout(() => setArmed(false), 4000);
                  return;
                }
                start(async () => {
                  const res = await deleteProduct(product.id);
                  if (!res.ok) return void toast.error(res.error);
                  toast.success("Product deleted. Its businesses and deals are kept.");
                  onClose();
                });
              }}
            >
              <Trash2 className="size-4" strokeWidth={1.75} aria-hidden />
              {armed ? "Tap again to delete" : "Delete product"}
            </Button>
          ) : null}
        </div>
        <div className="flex-none border-t border-divider px-5 pt-3" style={{ paddingBottom: "calc(var(--safe-bottom) + 16px)" }}>
          <Button type="submit" variant="primary" size="xl" className="w-full" pending={pending} pendingLabel="Saving">
            {product ? "Save product" : "Add product"}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

/** First run: pick which starter products to add. Prices start at your Settings defaults. */
function StarterPicker({ defaults }: { defaults: { oneTime: number; monthly: number } }) {
  const [picked, setPicked] = useState(() => new Set(PRODUCT_PRESETS.map((p) => p.name)));
  const [pending, start] = useTransition();
  const add = () =>
    start(async () => {
      const chosen = PRODUCT_PRESETS.filter((p) => picked.has(p.name));
      const res = await addProducts(
        chosen.map((p, i) => ({
          name: p.name,
          short_name: p.shortName ?? undefined,
          kind: p.kind,
          place_types: p.placeTypes,
          search_terms: p.searchTerms,
          one_time_value: defaults.oneTime,
          monthly_value: defaults.monthly,
          color: PRODUCT_COLORS[i % PRODUCT_COLORS.length],
        })),
      );
      if (!res.ok) return void toast.error(res.error);
      toast.success(`Added ${res.data.count} products. Set each one's price next.`);
    });
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-name font-semibold">Start with these?</h2>
        <p className="text-[13px] leading-[1.45] text-muted-foreground">
          Each comes with the search words Find uses to look for its buyers. Prices start at your defaults ({money(defaults.oneTime)} + {money(defaults.monthly)}/mo); edit them after.
        </p>
      </div>
      <ul className="flex flex-col">
        {PRODUCT_PRESETS.map((p) => {
          const on = picked.has(p.name);
          return (
            <li key={p.name}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() =>
                  setPicked((s) => {
                    const n = new Set(s);
                    if (on) n.delete(p.name);
                    else n.add(p.name);
                    return n;
                  })
                }
                className="flex w-full items-center gap-3 border-b border-divider py-2.5 text-left last:border-b-0"
              >
                <span className={cn("flex size-5 flex-none items-center justify-center rounded-[5px] border", on ? "border-primary bg-primary text-primary-foreground" : "border-border")}>
                  {on ? <Check className="size-3" strokeWidth={3} /> : null}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-body font-medium">{p.name}</span>
                  <span className="truncate text-meta text-subtle">{p.searchTerms.join(", ")}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <Button variant="primary" size="lg" onClick={add} disabled={!picked.size} pending={pending} pendingLabel="Adding">
        Add {picked.size} {picked.size === 1 ? "product" : "products"}
      </Button>
    </div>
  );
}

export function ProductsManager({ products, defaults }: { products: Product[]; defaults: { oneTime: number; monthly: number } }) {
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const nextColor = PRODUCT_COLORS[products.length % PRODUCT_COLORS.length]!;
  return (
    <div className="flex flex-col gap-4">
      {!products.length ? <StarterPicker defaults={defaults} /> : null}
      {products.length ? (
        <ul className="flex flex-col overflow-hidden rounded-xl border border-border bg-card">
          {products.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => setEditing(p)} className={cn("flex w-full items-center gap-3 border-b border-elevated px-3.5 py-3 text-left last:border-b-0 hover:bg-elevated", !p.active && "opacity-60")}>
                <ProductDot color={p.color} size={10} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-name font-semibold">{p.name}</span>
                  <span className="truncate text-meta text-subtle">
                    {PRODUCT_KIND_LABEL[p.kind]} · {money(p.oneTimeValue)}
                    {p.monthlyValue ? ` + ${money(p.monthlyValue)}/mo` : ""}
                    {p.active ? "" : " · inactive"}
                  </span>
                </span>
                <ChevronRight className="size-4 text-subtle" strokeWidth={1.75} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <Button variant="secondary" size="lg" onClick={() => setEditing("new")}>
        <Plus className="size-4" strokeWidth={2} aria-hidden />
        New product
      </Button>
      <ProductSheet open={!!editing} product={editing === "new" ? null : editing} nextColor={nextColor} onClose={() => setEditing(null)} />
    </div>
  );
}

