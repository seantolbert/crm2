"use client";
import {
  AdvancedMarker,
  APIProvider,
  ColorScheme,
  Map,
} from "@vis.gl/react-google-maps";
import { Check, Download, MapPin, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Chip, ToggleChip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { productLabel, type Product } from "@/features/products/types";
import type { Area } from "@/lib/maps/geocode";
import { cn } from "@/lib/utils/cn";
import { dayKey } from "@/lib/utils/dates";
import { pluralize } from "@/lib/utils/format";
import {
  addFoundBusinesses,
  lookupTown,
  searchBusinesses,
  type SearchResult,
} from "../actions";
import {
  csvFileName,
  DEFAULT_FIND_FILTERS,
  filterReason,
  importBatches,
  matchExisting,
  toFieldworkCsv,
  type Existing,
  type FindFilters,
  type Matched,
} from "../logic";

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "product";

/**
 * Find (evening, step 1): town + products → Google Places → review on a map and list →
 * add the ones worth a visit, tagged with the product to pitch. Nothing is stored until Add.
 */
export function FindScreen({
  products,
  existing,
  tz,
  defaultTown,
  apiKey,
  mapId,
  next,
}: {
  products: Product[];
  existing: Existing[];
  tz: string;
  defaultTown: string;
  apiKey: string | null;
  mapId: string;
  next?: string;
}) {
  const router = useRouter();
  const active = products.filter((p) => p.active);
  const byId = useMemo(
    () => new globalThis.Map(products.map((p) => [p.id, p])),
    [products],
  );
  const [town, setTown] = useState(defaultTown);
  const [area, setArea] = useState<Area | null>(null);
  const [picked, setPicked] = useState<string[]>(
    active.length === 1 ? [active[0]!.id] : [],
  );
  const [result, setResult] = useState<SearchResult | null>(null);
  const [filters, setFilters] = useState<FindFilters>(DEFAULT_FIND_FILTERS);
  const [unchecked, setUnchecked] = useState<Set<string>>(new Set());
  const [focus, setFocus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [adding, startAdd] = useTransition();

  const matched = useMemo(
    () => (result ? matchExisting(result.candidates, existing) : []),
    [result, existing],
  );
  const evaluated = useMemo(
    () =>
      matched.map((c) => ({
        c,
        reason: filterReason(c, filters, area?.city ?? null),
      })),
    [matched, filters, area],
  );
  const shown = evaluated.filter((e) => !e.reason).map((e) => e.c);
  const hiddenBy = useMemo(() => {
    const m = new globalThis.Map<string, number>();
    for (const e of evaluated)
      if (e.reason) m.set(e.reason, (m.get(e.reason) ?? 0) + 1);
    return [...m];
  }, [evaluated]);
  // New businesses start checked; ones you already have start unchecked (adding them only fills gaps).
  const isChecked = (c: Matched) =>
    c.existing ? unchecked.has(`+${c.placeId}`) : !unchecked.has(c.placeId);
  const toggle = (c: Matched) =>
    setUnchecked((s) => {
      const n = new Set(s);
      const k = c.existing ? `+${c.placeId}` : c.placeId;
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const selected = shown.filter(isChecked);
  const newCount = selected.filter((c) => !c.existing).length;

  const run = () =>
    start(async () => {
      try {
        await search();
      } catch {
        setError(
          "Something went wrong reaching the server. Check your connection and try again.",
        );
      }
    });
  const search = async () => {
    setError(null);
    let a = area;
    if (!a || a.label.toLowerCase() !== town.trim().toLowerCase()) {
      const res = await lookupTown(town);
      if (!res.ok) return setError(res.error);
      a = res.data;
      setArea(a);
      setTown(a.label);
    }
    if (!picked.length) return setError("Pick at least one product.");
    const res = await searchBusinesses({
      area: { label: a.label, bounds: a.bounds },
      productIds: picked,
    });
    if (!res.ok) return setError(res.error);
    setResult(res.data);
    setUnchecked(new Set());
  };

  const add = () =>
    startAdd(async () => {
      if (!result) return;
      const batches = importBatches(selected).map((b) => ({
        productId: b.productId,
        productSlug: slug(byId.get(b.productId)?.name ?? "product"),
        searchId: result.searchIds[b.productId] ?? null,
        rows: b.rows as never,
      }));
      const res = await addFoundBusinesses({ batches }).catch(() => ({
        ok: false as const,
        error: "Couldn't reach the server. Nothing was added; try again.",
      }));
      if (!res.ok) return void toast.error(res.error);
      toast.success(
        `Added ${pluralize(res.data.created, "business", "businesses")}${res.data.merged ? `, updated ${res.data.merged}` : ""}`,
      );
      setResult(null);
      if (next) router.push(next);
      else router.refresh();
    });

  const download = () => {
    const csv = toFieldworkCsv(
      selected,
      (c) =>
        byId.get(c.productIds[0]!)?.shortName ??
        byId.get(c.productIds[0]!)?.name ??
        "",
    );
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const first = byId.get(picked[0] ?? "");
    Object.assign(document.createElement("a"), {
      href: url,
      download: csvFileName(
        area?.label ?? town,
        first ? productLabel(first) : "businesses",
        dayKey(new Date(), tz),
      ),
    }).click();
    URL.revokeObjectURL(url);
  };

  if (!active.length)
    return (
      <div className="flex flex-col gap-2 rounded-xl border border-dashed border-border p-5 text-center">
        <p className="text-body font-semibold">Add a product first</p>
        <p className="text-[13px] text-muted-foreground">
          Find searches for each product&apos;s buyers using its search words.
        </p>
        <Link
          href="/settings/products"
          className="text-[13px] font-semibold text-primary"
        >
          Set up products
        </Link>
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
        className="flex flex-col gap-3"
      >
        <div className="relative flex items-center">
          <MapPin
            aria-hidden
            className="pointer-events-none absolute left-3 size-4 text-subtle"
            strokeWidth={1.75}
          />
          <Input
            value={town}
            onChange={(e) => setTown(e.target.value)}
            placeholder="Town, e.g. Falls Church, VA"
            aria-label="Town"
            className="pl-9"
            enterKeyHint="search"
            autoComplete="off"
          />
        </div>
        <div
          role="group"
          aria-label="Products"
          className="-mx-5 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:px-0"
        >
          {active.map((p) => {
            const on = picked.includes(p.id);
            return (
              <Chip
                key={p.id}
                selected={on}
                onClick={() =>
                  setPicked((x) =>
                    on ? x.filter((i) => i !== p.id) : [...x, p.id],
                  )
                }
              >
                <span
                  aria-hidden
                  className="size-1.5 rounded-full"
                  style={{ background: p.color ?? "var(--muted-foreground)" }}
                />
                {productLabel(p)}
              </Chip>
            );
          })}
        </div>
        <Button
          type="submit"
          variant="primary"
          size="lg"
          pending={pending}
          pendingLabel="Searching"
          disabled={!town.trim() || !picked.length}
        >
          <Search className="size-4" strokeWidth={2} aria-hidden />
          Find businesses
        </Button>
        {error ? (
          <p role="alert" className="text-[13px] text-destructive">
            {error}
          </p>
        ) : null}
      </form>

      {result && area ? (
        <>
          {apiKey ? (
            <div className="h-56 overflow-hidden rounded-xl border border-border lg:h-72">
              <APIProvider apiKey={apiKey}>
                <Map
                  key={area.label}
                  mapId={mapId}
                  colorScheme={ColorScheme.DARK}
                  defaultBounds={area.bounds}
                  gestureHandling="cooperative"
                  disableDefaultUI
                  clickableIcons={false}
                  className="size-full"
                >
                  {shown.map((c) => {
                    const p = byId.get(c.productIds[0]!);
                    const on = isChecked(c);
                    return (
                      <AdvancedMarker
                        key={c.placeId}
                        position={{ lat: c.lat, lng: c.lng }}
                        anchorLeft="-50%"
                        anchorTop="-50%"
                        title={c.name}
                        onClick={() => setFocus(c.placeId)}
                        zIndex={focus === c.placeId ? 10 : 1}
                      >
                        <span
                          className={cn(
                            "block rounded-full border-2",
                            focus === c.placeId
                              ? "size-5 border-foreground"
                              : "size-3.5 border-ground",
                          )}
                          style={{
                            background: c.existing
                              ? "var(--subtle)"
                              : (p?.color ?? "var(--primary)"),
                            opacity: on ? 1 : 0.45,
                          }}
                        />
                      </AdvancedMarker>
                    );
                  })}
                </Map>
              </APIProvider>
            </div>
          ) : null}

          <div className="flex flex-col gap-2">
            <p className="text-[13px] text-muted-foreground tnum">
              <span className="font-semibold text-foreground">
                {shown.length}
              </span>{" "}
              in {area.label}
              {hiddenBy.length
                ? ` · ${hiddenBy.map(([r, n]) => `${n} ${r.toLowerCase()}`).join(" · ")} hidden`
                : ""}
              {result.partial
                ? " · search limit reached, some may be missing"
                : ""}
            </p>
            <div
              role="group"
              aria-label="Filters"
              className="-mx-5 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:px-0"
            >
              <ToggleChip
                label="No website"
                checked={filters.noSiteOnly}
                onCheckedChange={(noSiteOnly) =>
                  setFilters((f) => ({ ...f, noSiteOnly }))
                }
              />
              <ToggleChip
                label="In town only"
                checked={filters.inTownOnly}
                onCheckedChange={(inTownOnly) =>
                  setFilters((f) => ({ ...f, inTownOnly }))
                }
              />
              <ToggleChip
                label="Skip chains"
                checked={filters.skipFranchises}
                onCheckedChange={(skipFranchises) =>
                  setFilters((f) => ({ ...f, skipFranchises }))
                }
              />
              <ToggleChip
                label="Hide ones I have"
                checked={filters.hideExisting}
                onCheckedChange={(hideExisting) =>
                  setFilters((f) => ({ ...f, hideExisting }))
                }
              />
              <ToggleChip
                label="10+ reviews"
                checked={filters.minReviews >= 10}
                onCheckedChange={(on) =>
                  setFilters((f) => ({ ...f, minReviews: on ? 10 : 0 }))
                }
              />
            </div>
          </div>

          {shown.length ? (
            <ul className="flex flex-col">
              {shown.map((c) => {
                const p = byId.get(c.productIds[0]!);
                const on = isChecked(c);
                return (
                  <li
                    key={c.placeId}
                    className={cn(
                      "border-b border-divider",
                      focus === c.placeId && "bg-card",
                    )}
                  >
                    <label className="flex cursor-pointer items-start gap-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => toggle(c)}
                        className="peer sr-only"
                      />
                      <span
                        className={cn(
                          "mt-0.5 flex size-5 flex-none items-center justify-center rounded-[5px] border peer-focus-visible:ring-2 peer-focus-visible:ring-primary",
                          on
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border",
                        )}
                      >
                        {on ? (
                          <Check className="size-3" strokeWidth={3} />
                        ) : null}
                      </span>
                      <span
                        className="flex min-w-0 flex-1 flex-col gap-0.5"
                        onMouseEnter={() => setFocus(c.placeId)}
                      >
                        <span className="flex items-baseline gap-2">
                          <span className="min-w-0 flex-1 truncate text-name font-semibold">
                            {c.name}
                          </span>
                          <span className="flex-none text-label text-subtle tnum">
                            {c.reviews
                              ? `${c.rating?.toFixed(1) ?? "–"} ★ ${c.reviews}`
                              : "no reviews"}
                          </span>
                        </span>
                        <span className="flex items-center gap-1.5 truncate text-meta text-muted-foreground">
                          <span
                            aria-hidden
                            className="size-1.5 flex-none rounded-full"
                            style={{
                              background: p?.color ?? "var(--muted-foreground)",
                            }}
                          />
                          <span className="truncate">
                            {[p ? productLabel(p) : null, c.street, c.phone]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                        <span className="text-meta">
                          {c.existing ? (
                            <span className="text-subtle">
                              Already in Fieldwork as {c.existing.name}
                              {on ? " · will fill in missing details" : ""}
                            </span>
                          ) : c.website ? (
                            <span className="text-subtle">Has a website</span>
                          ) : (
                            <span className="font-medium text-warning">
                              {c.listedUrl
                                ? "Only a social or booking page"
                                : "No website"}
                            </span>
                          )}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="py-4 text-center text-[13px] text-subtle">
              Nothing left after filters. Try turning one off.
            </p>
          )}

          <div
            className="sticky z-10 flex gap-2 bg-background pt-2 pb-3"
            style={{ bottom: "calc(var(--nav-height) + var(--safe-bottom))" }}
          >
            <Button
              variant="secondary"
              size="xl"
              onClick={download}
              disabled={!selected.length}
              aria-label="Download CSV"
              className="px-4"
            >
              <Download className="size-[18px]" strokeWidth={1.75} />
            </Button>
            <Button
              variant="primary"
              size="xl"
              className="flex-1"
              onClick={add}
              disabled={!selected.length}
              pending={adding}
              pendingLabel="Adding"
            >
              {newCount
                ? `Add ${pluralize(newCount, "business", "businesses")}`
                : selected.length
                  ? `Update ${selected.length}`
                  : "Select businesses"}
              {next && selected.length ? " → plan route" : ""}
            </Button>
          </div>
        </>
      ) : null}
    </div>
  );
}
