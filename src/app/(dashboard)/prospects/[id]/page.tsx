import { ChevronLeft, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Screen } from "@/components/layout/screen";
import { EmptyState } from "@/components/shared/empty-state";
import { PriorityBars } from "@/components/shared/priority-bars";
import { Section } from "@/components/shared/section";
import { PRIORITY_LABEL } from "@/config/domain";
import { ProfileEditors } from "@/features/businesses/components/edit-sheets";
import { AssessmentCard, ContactRow, SalesCard } from "@/features/businesses/components/profile-sections";
import { QuickActions } from "@/features/businesses/components/quick-actions";
import { StagePicker } from "@/features/businesses/components/stage-picker";
import { getBusinessProfile } from "@/features/businesses/queries";
import { getProducts } from "@/features/products/queries";
import { productLabel } from "@/features/products/types";
import { ProductChip } from "@/components/shared/product-chip";
import { Timeline } from "@/features/interactions/components/timeline";
import { getSettings } from "@/features/settings/queries";
import { TaskRow } from "@/features/tasks/components/task-row";
import { uuid } from "@/lib/validation/action";

/** Where "back" goes, by the `from` param the linking screen sets. */
const BACK: Record<string, { label: string; href: string }> = {
  map: { label: "Map", href: "/map" },
  home: { label: "Home", href: "/dashboard" },
  pipeline: { label: "Pipeline", href: "/pipeline" },
  tasks: { label: "Tasks", href: "/tasks" },
  prospects: { label: "Prospects", href: "/prospects" },
  clients: { label: "Clients", href: "/clients" },
};

async function load(id: string) {
  return uuid.safeParse(id).success ? getBusinessProfile(id) : null;
}

export async function generateMetadata(props: PageProps<"/prospects/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  const b = await load(id);
  return { title: b?.name ?? "Business" };
}

/** Business profile (1d). */
export default async function BusinessProfilePage(props: PageProps<"/prospects/[id]">) {
  const [{ id }, search] = await Promise.all([props.params, props.searchParams]);
  const [b, settings, products] = await Promise.all([load(id), getSettings(), getProducts()]);
  if (!b) notFound();
  const tz = settings.timezone;
  const from = typeof search.from === "string" ? search.from : "";
  const routeId = from.startsWith("route:") ? from.slice(6) : null;
  const back = routeId && uuid.safeParse(routeId).success ? { label: "Route", href: `/routes/${routeId}` } : (BACK[from] ?? BACK.prospects!);
  const place = [b.address, b.city, b.state].filter(Boolean).join(", ");
  const product = products.find((p) => p.id === b.targetProductId) ?? null;
  // Editors open via ?edit=…, keeping `from` so Back still works after closing.
  const editHref = (kind: string) => {
    const q = new URLSearchParams();
    if (from) q.set("from", from);
    q.set("edit", kind);
    return `/prospects/${b.id}?${q}`;
  };

  return (
    <Screen className="lg:max-w-[640px]">
      <nav className="-mx-2 flex h-11 items-center justify-between">
        <Link href={back.href} className="flex min-h-11 items-center gap-0.5 pr-3 text-[15px] text-muted-foreground hover:text-foreground">
          <ChevronLeft className="size-[22px]" strokeWidth={1.75} aria-hidden />
          {back.label}
        </Link>
        <Link href={editHref("business")} scroll={false} className="flex min-h-11 items-center px-2 text-[15px] text-muted-foreground hover:text-foreground">
          Edit
        </Link>
      </nav>

      <div className="flex flex-col gap-5 pt-1.5">
        <header className="flex flex-col gap-2">
          <h1 className="text-profile leading-[1.15] font-semibold tracking-[-0.025em]">{b.name}</h1>
          {b.industry || place ? <p className="text-body text-muted-foreground">{[b.industry, place].filter(Boolean).join(" · ")}</p> : null}
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <StagePicker businessId={b.id} stage={b.stage} />
            {b.priority ? (
              <span className="inline-flex items-center gap-1.5 rounded-xs bg-elevated px-2 py-[3px] text-label font-medium">
                <PriorityBars priority={b.priority} />
                {PRIORITY_LABEL[b.priority]} priority
              </span>
            ) : null}
            {product ? <ProductChip label={productLabel(product)} color={product.color} /> : null}
          </div>
        </header>

        <QuickActions business={b} stage={b.stage} tz={tz} travelMode={settings.travelMode} />

        {b.nextTask ? <TaskRow task={b.nextTask} tz={tz} href={`/tasks?edit=${b.nextTask.id}`} /> : null}

        <AssessmentCard business={b} tz={tz} editHref={editHref} />

        <SalesCard sales={b.sales} />

        <Section
          title="Contacts"
          action={
            <Link href={editHref("contact")} scroll={false} className="text-[13px] text-muted-foreground hover:text-foreground">
              Add
            </Link>
          }
          className="gap-3"
        >
          {b.contacts.length ? (
            <div className="flex flex-col gap-2">
              {b.contacts.map((c) => (
                <ContactRow key={c.id} contact={c} editHref={editHref(`contact:${c.id}`)} />
              ))}
            </div>
          ) : (
            <EmptyState icon={Users} title="No contacts yet" body="Add the owner or manager after you meet them." action={{ label: "Add contact", href: editHref("contact") }} />
          )}
        </Section>

        <Section title="Activity" action={b.activity.length ? <span className="text-[13px] text-muted-foreground tnum">{b.activity.length}</span> : undefined} className="gap-3">
          {b.activity.length ? <Timeline items={b.activity} tz={tz} /> : <p className="text-[13px] text-subtle">Nothing logged yet. Log your first visit above.</p>}
        </Section>
      </div>
      <ProfileEditors business={b} products={products} />
    </Screen>
  );
}
