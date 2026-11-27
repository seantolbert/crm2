"use client";
import { Plus, Trash2, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ToggleChip } from "@/components/ui/chip";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { NativeSelect } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { PRIORITIES, PRIORITY_LABEL, type Priority } from "@/config/domain";
import type { Product } from "@/features/products/types";
import { cn } from "@/lib/utils/cn";
import { displayUrl, formatPhone } from "@/lib/utils/normalize";
import { deleteBusiness, deleteContact, saveAssessment, saveBusiness, saveContact } from "../actions";
import type { BusinessProfile, WebsiteIssue } from "../queries";

type Errors = Record<string, string | undefined>;

/** Sheet shell shared by the editors: title row, scrolling body, pinned primary button. */
function EditSheet({
  open,
  onClose,
  title,
  pending,
  submitLabel,
  onSubmit,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  pending: boolean;
  submitLabel: string;
  onSubmit: () => void;
  children: React.ReactNode;
}) {
  return (
    <Sheet open={open} onOpenChange={(o) => !o && !pending && onClose()} title={title}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-3 pb-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sheet font-semibold tracking-[-0.015em]">{title}</h2>
            <button type="button" onClick={onClose} disabled={pending} className="text-[15px] text-muted-foreground hover:text-foreground">
              Cancel
            </button>
          </div>
          {children}
        </div>
        <div className="flex-none border-t border-divider px-5 pt-3" style={{ paddingBottom: "calc(var(--safe-bottom) + 16px)" }}>
          <Button type="submit" variant="primary" size="xl" className="w-full" pending={pending} pendingLabel="Saving">
            {submitLabel}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

/** Two-tap delete: the first tap arms it, the second within 4s deletes. */
function DeleteButton({ label, onConfirm, disabled }: { label: string; onConfirm: () => void; disabled?: boolean }) {
  const [armed, setArmed] = useState(false);
  return (
    <Button
      type="button"
      variant="destructive"
      disabled={disabled}
      onClick={() => {
        if (armed) return onConfirm();
        setArmed(true);
        setTimeout(() => setArmed(false), 4000);
      }}
    >
      <Trash2 className="size-4" strokeWidth={1.75} aria-hidden />
      {armed ? "Tap again to delete" : label}
    </Button>
  );
}

// Business -------------------------------------------------------------------------

type BusinessDraft = {
  name: string;
  industry: string;
  address: string;
  city: string;
  state: string;
  postal_code: string;
  phone: string;
  website: string;
  no_website: boolean;
  priority: Priority | "none";
  productId: string;
  notes: string;
};

const blankBusiness = (city: string | null, state: string | null): BusinessDraft => ({
  name: "",
  industry: "",
  address: "",
  city: city ?? "",
  state: state ?? "",
  postal_code: "",
  phone: "",
  website: "",
  no_website: false,
  priority: "none",
  productId: "",
  notes: "",
});

/**
 * Add or edit a business. On create it goes to the new profile; on edit it stays.
 * Deleting is here too, behind a two-tap confirm, since it removes everything under it.
 */
export function BusinessSheet({
  open,
  onClose,
  business,
  defaults,
  products,
}: {
  open: boolean;
  onClose: () => void;
  business: BusinessProfile | null;
  defaults?: { city: string | null; state: string | null };
  products: Product[];
}) {
  const router = useRouter();
  const from = (b: BusinessProfile): BusinessDraft => ({
    name: b.name,
    industry: b.industry ?? "",
    address: b.address ?? "",
    city: b.city ?? "",
    state: b.state ?? "",
    postal_code: b.postalCode ?? "",
    phone: b.phone ? formatPhone(b.phone) : "",
    website: b.website ? displayUrl(b.website) : "",
    no_website: b.assessment.status === "no_website",
    priority: b.priority ?? "none",
    productId: b.targetProductId ?? "",
    notes: b.notes ?? "",
  });
  const [d, setD] = useState<BusinessDraft>(() => (business ? from(business) : blankBusiness(defaults?.city ?? null, defaults?.state ?? null)));
  const [errors, setErrors] = useState<Errors>({});
  const [seen, setSeen] = useState(open);
  if (open !== seen) {
    setSeen(open);
    if (open) {
      setD(business ? from(business) : blankBusiness(defaults?.city ?? null, defaults?.state ?? null));
      setErrors({});
    }
  }
  const [pending, start] = useTransition();
  const set = (p: Partial<BusinessDraft>) => setD((x) => ({ ...x, ...p }));
  const text = (k: keyof BusinessDraft, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <Field label={label} htmlFor={`biz-${k}`} error={errors[k]}>
      <Input id={`biz-${k}`} value={d[k] as string} onChange={(e) => set({ [k]: e.target.value })} aria-invalid={!!errors[k] || undefined} {...props} />
    </Field>
  );

  const save = () =>
    start(async () => {
      setErrors({});
      const { productId, ...rest } = d;
      const res = await saveBusiness({ id: business?.id, ...rest, priority: d.priority === "none" ? null : d.priority, target_product_id: productId || null });
      if (!res.ok) return setErrors(res.fieldErrors ?? { name: res.error });
      const where = res.data.located === false ? " Couldn't place the address on the map, so the pin didn't move." : "";
      toast.success((business ? "Saved." : "Business added.") + where);
      onClose();
      if (!business) router.push(`/prospects/${res.data.id}?from=prospects`);
    });

  return (
    <EditSheet open={open} onClose={onClose} title={business ? "Edit business" : "New business"} pending={pending} submitLabel={business ? "Save" : "Add business"} onSubmit={save}>
      {text("name", "Name", { required: true, maxLength: 200, autoFocus: !business })}
      {text("industry", "Industry", { placeholder: "Auto repair, salon, landscaping…", maxLength: 100 })}
      {text("address", "Street address", { autoComplete: "street-address", maxLength: 300 })}
      <div className="grid grid-cols-[1fr_4.5rem_6rem] gap-2">
        {text("city", "City", { autoComplete: "address-level2", maxLength: 100 })}
        {text("state", "State", { autoComplete: "address-level1", maxLength: 50 })}
        {text("postal_code", "ZIP", { autoComplete: "postal-code", inputMode: "numeric", maxLength: 20 })}
      </div>
      {text("phone", "Phone", { type: "tel", autoComplete: "tel", maxLength: 40 })}
      <div className="flex flex-col gap-2">
        {d.no_website ? null : text("website", "Website", { type: "url", inputMode: "url", placeholder: "example.com", maxLength: 500 })}
        <ToggleChip label="Confirmed: no website" checked={d.no_website} onCheckedChange={(no_website) => set({ no_website, ...(no_website ? { website: "" } : {}) })} />
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-label font-medium text-muted-foreground">Priority</span>
        <Segmented
          label="Priority"
          value={d.priority}
          onChange={(priority) => set({ priority })}
          options={[{ value: "none" as const, label: "None" }, ...PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABEL[p] }))]}
        />
      </div>
      {products.length ? (
        <Field label="Product to pitch" htmlFor="biz-product" hint="New deals for this business use its name and prices.">
          <NativeSelect id="biz-product" value={d.productId} onChange={(e) => set({ productId: e.target.value })}>
            <option value="">None</option>
            {products
              .filter((p) => p.active || p.id === d.productId)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </NativeSelect>
        </Field>
      ) : null}
      <Field label="Notes" htmlFor="biz-notes">
        <Textarea id="biz-notes" value={d.notes} maxLength={10000} onChange={(e) => set({ notes: e.target.value })} placeholder="Hours, parking, who to ask for…" />
      </Field>
      {business ? (
        <DeleteButton
          label="Delete business"
          disabled={pending}
          onConfirm={() =>
            start(async () => {
              const res = await deleteBusiness(business.id);
              if (!res.ok) return void toast.error(res.error);
              toast.success(`Deleted ${business.name}`);
              router.replace("/prospects");
            })
          }
        />
      ) : null}
    </EditSheet>
  );
}

// Assessment -----------------------------------------------------------------------

const SEVERITY_LABEL: Record<WebsiteIssue["severity"], string> = { critical: "Critical", warning: "Warning", info: "Minor" };

export function AssessmentSheet({ open, onClose, business }: { open: boolean; onClose: () => void; business: BusinessProfile }) {
  const init = () => ({
    score: business.assessment.score == null ? "" : String(business.assessment.score),
    status: (business.assessment.status === "completed" ? "completed" : "draft") as "draft" | "completed",
    summary: business.assessment.summary ?? "",
    issues: business.assessment.issues.length ? business.assessment.issues : [{ text: "", severity: "warning" as const }],
    opportunities: business.assessment.opportunities,
    newOpp: "",
  });
  const [d, setD] = useState(init);
  const [errors, setErrors] = useState<Errors>({});
  const [seen, setSeen] = useState(open);
  if (open !== seen) {
    setSeen(open);
    if (open) {
      setD(init());
      setErrors({});
    }
  }
  const [pending, start] = useTransition();
  const addOpp = () => {
    const v = d.newOpp.trim();
    if (v && !d.opportunities.includes(v)) setD({ ...d, opportunities: [...d.opportunities, v], newOpp: "" });
    else setD({ ...d, newOpp: "" });
  };

  const save = () =>
    start(async () => {
      setErrors({});
      const pendingOpp = d.newOpp.trim();
      const res = await saveAssessment({
        businessId: business.id,
        score: d.score === "" ? null : Math.round(Number(d.score)),
        status: d.status,
        summary: d.summary,
        issues: d.issues.filter((i) => i.text.trim()),
        opportunities: pendingOpp && !d.opportunities.includes(pendingOpp) ? [...d.opportunities, pendingOpp] : d.opportunities,
      });
      if (!res.ok) return setErrors(res.fieldErrors ?? { score: res.error });
      toast.success("Assessment saved");
      onClose();
    });

  return (
    <EditSheet open={open} onClose={onClose} title="Website assessment" pending={pending} submitLabel="Save assessment" onSubmit={save}>
      <p className="-mt-2 text-[13px] text-muted-foreground">{business.website ? displayUrl(business.website) : "No website on file"}</p>
      <div className="grid grid-cols-[6rem_1fr] gap-2">
        <Field label="Score" htmlFor="as-score" error={errors.score}>
          <Input id="as-score" inputMode="numeric" value={d.score} onChange={(e) => setD({ ...d, score: e.target.value.replace(/\D/g, "").slice(0, 3) })} placeholder="0–100" className="tnum" />
        </Field>
        <div className="flex flex-col gap-2">
          <span className="text-label font-medium text-muted-foreground">Status</span>
          <Segmented label="Assessment status" value={d.status} onChange={(status) => setD({ ...d, status })} options={[{ value: "draft", label: "Draft" }, { value: "completed", label: "Done" }]} />
        </div>
      </div>
      <Field label="Verdict" htmlFor="as-summary" error={errors.summary} hint="One line, shown next to the score.">
        <Input id="as-summary" value={d.summary} maxLength={200} onChange={(e) => setD({ ...d, summary: e.target.value })} placeholder="Needs a rebuild" />
      </Field>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-label font-medium text-muted-foreground">Problems</legend>
        {d.issues.map((i, n) => (
          <div key={n} className="flex items-center gap-1.5">
            <Input
              value={i.text}
              maxLength={300}
              aria-label={`Problem ${n + 1}`}
              onChange={(e) => setD({ ...d, issues: d.issues.map((x, j) => (j === n ? { ...x, text: e.target.value } : x)) })}
              placeholder="Not mobile-friendly"
              className="flex-1"
            />
            <NativeSelect
              aria-label={`Severity of problem ${n + 1}`}
              value={i.severity}
              onChange={(e) => setD({ ...d, issues: d.issues.map((x, j) => (j === n ? { ...x, severity: e.target.value as WebsiteIssue["severity"] } : x)) })}
              className="w-[6.5rem] flex-none"
            >
              {(["critical", "warning", "info"] as const).map((s) => (
                <option key={s} value={s}>
                  {SEVERITY_LABEL[s]}
                </option>
              ))}
            </NativeSelect>
            <button type="button" aria-label={`Remove problem ${n + 1}`} onClick={() => setD({ ...d, issues: d.issues.filter((_, j) => j !== n) })} className="flex size-9 flex-none items-center justify-center text-subtle hover:text-foreground">
              <X className="size-4" strokeWidth={1.75} />
            </button>
          </div>
        ))}
        <button type="button" onClick={() => setD({ ...d, issues: [...d.issues, { text: "", severity: "warning" }] })} className="flex items-center gap-1.5 self-start text-[13px] font-medium text-primary hover:text-primary-hover">
          <Plus className="size-3.5" strokeWidth={2} aria-hidden />
          Add problem
        </button>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-label font-medium text-muted-foreground">Recommended work</legend>
        {d.opportunities.length ? (
          <div className="flex flex-wrap gap-1.5">
            {d.opportunities.map((o) => (
              <span key={o} className="flex items-center gap-1 rounded-[7px] bg-elevated py-1 pr-1 pl-2.5 text-[12.5px]">
                {o}
                <button type="button" aria-label={`Remove ${o}`} onClick={() => setD({ ...d, opportunities: d.opportunities.filter((x) => x !== o) })} className="flex size-6 items-center justify-center text-subtle hover:text-foreground">
                  <X className="size-3" strokeWidth={2} />
                </button>
              </span>
            ))}
          </div>
        ) : null}
        <Input
          value={d.newOpp}
          maxLength={100}
          aria-label="Add recommended work"
          onChange={(e) => setD({ ...d, newOpp: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addOpp();
            }
          }}
          onBlur={addOpp}
          placeholder="Add an item and press Enter"
        />
      </fieldset>
    </EditSheet>
  );
}

// Contact --------------------------------------------------------------------------

type Contact = BusinessProfile["contacts"][number];

export function ContactSheet({ open, onClose, businessId, contact, isFirst }: { open: boolean; onClose: () => void; businessId: string; contact: Contact | null; isFirst: boolean }) {
  const init = () => ({
    name: contact?.name ?? "",
    role: contact?.role ?? "",
    email: contact?.email ?? "",
    phone: contact?.phone ? formatPhone(contact.phone) : "",
    is_primary: contact?.isPrimary ?? isFirst,
    notes: contact?.notes ?? "",
  });
  const [d, setD] = useState(init);
  const [errors, setErrors] = useState<Errors>({});
  const key = `${open}:${contact?.id ?? "new"}`;
  const [seen, setSeen] = useState(key);
  if (key !== seen) {
    setSeen(key);
    if (open) {
      setD(init());
      setErrors({});
    }
  }
  const [pending, start] = useTransition();
  const field = (k: "name" | "role" | "email" | "phone", label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <Field label={label} htmlFor={`ct-${k}`} error={errors[k]}>
      <Input id={`ct-${k}`} value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} aria-invalid={!!errors[k] || undefined} {...props} />
    </Field>
  );
  const save = () =>
    start(async () => {
      setErrors({});
      const res = await saveContact({ id: contact?.id, business_id: businessId, ...d });
      if (!res.ok) return setErrors(res.fieldErrors ?? { name: res.error });
      toast.success(contact ? "Contact saved" : "Contact added");
      onClose();
    });
  return (
    <EditSheet open={open} onClose={onClose} title={contact ? "Edit contact" : "New contact"} pending={pending} submitLabel={contact ? "Save" : "Add contact"} onSubmit={save}>
      {field("name", "Name", { required: true, maxLength: 200, autoFocus: !contact, autoComplete: "off" })}
      {field("role", "Role", { placeholder: "Owner, manager…", maxLength: 100 })}
      {field("email", "Email", { type: "email", inputMode: "email", maxLength: 320, autoComplete: "off" })}
      {field("phone", "Phone", { type: "tel", maxLength: 40, autoComplete: "off" })}
      <ToggleChip label="Decision-maker (primary contact)" checked={d.is_primary} onCheckedChange={(is_primary) => setD({ ...d, is_primary })} />
      <Field label="Notes" htmlFor="ct-notes">
        <Textarea id="ct-notes" value={d.notes} maxLength={5000} onChange={(e) => setD({ ...d, notes: e.target.value })} placeholder="Best time to reach, how they like to be contacted…" />
      </Field>
      {contact ? (
        <DeleteButton
          label="Delete contact"
          disabled={pending}
          onConfirm={() =>
            start(async () => {
              const res = await deleteContact(contact.id);
              if (!res.ok) return void toast.error(res.error);
              toast.success("Contact deleted");
              onClose();
            })
          }
        />
      ) : null}
    </EditSheet>
  );
}

/**
 * The profile's editors, driven by `?edit=business | assessment | contact | contact:<id>`
 * so every entry point is a plain link and Back closes the sheet.
 */
export function ProfileEditors({ business, products }: { business: BusinessProfile; products: Product[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const edit = params.get("edit") ?? "";
  const close = () => {
    const next = new URLSearchParams(params);
    next.delete("edit");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const contactId = edit.startsWith("contact:") ? edit.slice(8) : null;
  const contact = contactId ? (business.contacts.find((c) => c.id === contactId) ?? null) : null;
  return (
    <>
      <BusinessSheet open={edit === "business"} onClose={close} business={business} products={products} />
      <AssessmentSheet open={edit === "assessment"} onClose={close} business={business} />
      <ContactSheet open={edit === "contact" || !!contact} onClose={close} businessId={business.id} contact={contact} isFirst={!business.contacts.length} />
    </>
  );
}

/** The directory's "+" button and its sheet (`?new=1`). */
export function NewBusinessButton({ defaults, products }: { defaults: { city: string | null; state: string | null }; products: Product[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const open = params.get("new") === "1";
  const setOpen = (o: boolean) => {
    const next = new URLSearchParams(params);
    if (o) next.set("new", "1");
    else next.delete("new");
    const qs = next.toString();
    router.replace(qs ? `/prospects?${qs}` : "/prospects", { scroll: false });
  };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Add a business" className={cn("flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground hover:bg-primary-hover")}>
        <Plus className="size-5" strokeWidth={2} />
      </button>
      <BusinessSheet open={open} onClose={() => setOpen(false)} business={null} defaults={defaults} products={products} />
    </>
  );
}
