"use client";
import { AdvancedMarker, APIProvider, ColorScheme, Map, Polyline, useMap } from "@vis.gl/react-google-maps";
import { Building2, LocateFixed, Navigation, Plus, Route as RouteIcon, Search, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { PriorityBars } from "@/components/shared/priority-bars";
import { SiteBadge } from "@/components/shared/site-badge";
import { StageDot, StagePill } from "@/components/shared/stage-pill";
import { Button } from "@/components/ui/button";
import { Chip, ToggleChip } from "@/components/ui/chip";
import { Sheet } from "@/components/ui/sheet";
import { PRIORITY_LABEL, STAGE_HEX, STAGE_META, STAGES, type Stage } from "@/config/domain";
import { lastTouch, topIndustries, type DirectoryRow } from "@/features/businesses/directory";
import { ProductChip } from "@/components/shared/product-chip";
import { productLabel, type Product } from "@/features/products/types";
import { addRouteStop, removeRouteStop } from "@/features/routes/actions";
import { dayFromToday } from "@/features/tasks/logic";
import { useLocation } from "@/lib/hooks/use-location";
import { directionsUrl, haversine, type LatLng } from "@/lib/maps/geo";
import { cn } from "@/lib/utils/cn";
import { miles } from "@/lib/utils/format";
import { boundsOf, DEFAULT_FILTERS, inBounds, matchesMapFilters, searchMap, sheetFilterCount, type Bounds, type MapFilters } from "../logic";

export type MapRouteStop = { stopId: string; businessId: string; order: number; status: string; lat: number | null; lng: number | null };
export type MapRoute = { stops: MapRouteStop[]; polyline: string | null };

/** Above this many pins in view, show the highest-priority ones and ask to zoom in. */
const MAX_PINS = 400;
const LEGEND: Stage[] = ["prospect", "contacted", "qualified", "proposal_sent", "won"];
const overlayCard = "border border-border bg-card shadow-float";

function Pin({ stage, selected, dim }: { stage: Stage; selected: boolean; dim: boolean }) {
  const color = STAGE_HEX[stage];
  if (selected)
    return (
      <span
        className="block size-6 rounded-full border-[3px] border-foreground"
        style={{ background: color, boxShadow: "0 0 0 6px rgba(245,247,248,0.12)" }}
      />
    );
  return <span className="block size-3.5 rounded-full border-2 border-ground" style={{ background: color, opacity: dim ? 0.55 : 1 }} />;
}

/** Pans to the selection and recenters on request. Lives inside <Map> to reach the instance. */
function Camera({ target, nonce }: { target: LatLng | null; nonce: number }) {
  const map = useMap();
  useEffect(() => {
    if (!map || !target) return;
    map.panTo(target);
    if ((map.getZoom() ?? 0) < 15) map.setZoom(16);
    // nonce lets the same target be re-panned (tapping Locate twice).
  }, [map, target, nonce]);
  return null;
}

/**
 * Territory map (1c). Stage-colored pins, today's route as a dashed mint line, search and
 * filters over the top, a selection card at the bottom with Add to Route / View / Navigate.
 * Only pins inside the visible bounds are rendered, so big territories stay smooth.
 */
export function TerritoryMap({
  apiKey,
  mapId,
  rows,
  route,
  travelMode,
  tz,
  initialSelected,
  products,
}: {
  apiKey: string;
  mapId: string;
  rows: DirectoryRow[];
  route: MapRoute | null;
  travelMode: "walking" | "driving";
  tz: string;
  initialSelected: string | null;
  products: Product[];
}) {
  const located = useMemo(() => rows.filter((r) => r.lat != null && r.lng != null), [rows]);
  const byId = useMemo(() => new globalThis.Map(rows.map((r) => [r.id, r])), [rows]);
  const stopsByBiz = useMemo(() => new globalThis.Map((route?.stops ?? []).map((s) => [s.businessId, s])), [route]);
  const industries = useMemo(() => topIndustries(rows, 4), [rows]);
  const initialBounds = useMemo(() => boundsOf(located.map((r) => ({ lat: r.lat!, lng: r.lng! }))), [located]);

  const [filters, setFilters] = useState<MapFilters>(DEFAULT_FILTERS);
  const [selectedId, setSelectedId] = useState<string | null>(initialSelected && byId.has(initialSelected) ? initialSelected : null);
  const [bounds, setBounds] = useState<Bounds | null>(initialBounds);
  const [q, setQ] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showRoute, setShowRoute] = useState(true);
  // Arriving with a selection (?b=) zooms to it instead of the whole territory.
  const [pan, setPan] = useState<{ to: LatLng | null; n: number }>(() => {
    const r = selectedId ? byId.get(selectedId) : null;
    return { to: r?.lat != null && r.lng != null ? { lat: r.lat, lng: r.lng } : null, n: 0 };
  });
  const { geo, request } = useLocation();
  const here = geo.state === "ok" ? geo.here : null;

  const selected = selectedId ? (byId.get(selectedId) ?? null) : null;
  const select = (id: string | null, recenter = false) => {
    setSelectedId(id);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("b", id);
    else url.searchParams.delete("b");
    window.history.replaceState(null, "", url);
    const r = id ? byId.get(id) : null;
    if (recenter && r?.lat != null && r.lng != null) setPan((p) => ({ to: { lat: r.lat!, lng: r.lng! }, n: p.n + 1 }));
  };

  // Pan to the user once their location first arrives from the Locate button.
  const [wantLocate, setWantLocate] = useState(false);
  const [seenHere, setSeenHere] = useState(here);
  if (here !== seenHere) {
    setSeenHere(here);
    if (wantLocate && here) {
      setPan((p) => ({ to: here, n: p.n + 1 }));
      setWantLocate(false);
    }
  }

  const { pins, hidden } = useMemo(() => {
    const matching = located.filter((r) => matchesMapFilters(r, filters) && (!bounds || inBounds(r.lat!, r.lng!, bounds)));
    const sorted = matching.length > MAX_PINS ? [...matching].sort((a, b) => STAGES.indexOf(b.stage) - STAGES.indexOf(a.stage)) : matching;
    return { pins: sorted.slice(0, MAX_PINS), hidden: Math.max(0, matching.length - MAX_PINS) };
  }, [located, filters, bounds]);

  const results = useMemo(() => searchMap(rows, q), [rows, q]);
  const routePath = useMemo(
    () => (route?.stops ?? []).filter((s) => s.lat != null && s.lng != null).map((s) => ({ lat: s.lat!, lng: s.lng! })),
    [route],
  );
  const distanceTo = (r: DirectoryRow) => (here && r.lat != null && r.lng != null ? miles(haversine(here, { lat: r.lat, lng: r.lng })) : null);
  const extraFilters = sheetFilterCount(filters);

  return (
    <APIProvider apiKey={apiKey}>
      <div className="relative h-dvh w-full overflow-hidden bg-ground">
        <Map
          mapId={mapId}
          colorScheme={ColorScheme.DARK}
          {...(pan.n === 0 && pan.to
            ? { defaultCenter: pan.to, defaultZoom: 16 }
            : initialBounds
              ? { defaultBounds: initialBounds }
              : { defaultCenter: { lat: 39.5, lng: -98.35 }, defaultZoom: 4 })}
          gestureHandling="greedy"
          disableDefaultUI
          clickableIcons={false}
          onIdle={(e) => {
            const b = e.map.getBounds()?.toJSON();
            if (b) setBounds(b);
          }}
          onClick={() => {
            setSearchOpen(false);
            if (selectedId) select(null);
          }}
          className="absolute inset-0"
        >
          <Camera target={pan.to} nonce={pan.n} />
          {showRoute && route && (route.polyline || routePath.length > 1) ? (
            <Polyline
              {...(route.polyline ? { encodedPath: route.polyline } : { path: routePath })}
              strokeOpacity={0}
              icons={[{ icon: { path: "M 0,-1 0,1", strokeOpacity: 1, strokeColor: "#74E0BC", strokeWeight: 2.5, scale: 2.5 }, offset: "0", repeat: "10px" }]}
              clickable={false}
            />
          ) : null}
          {pins.map((r) => (
            <AdvancedMarker
              key={r.id}
              position={{ lat: r.lat!, lng: r.lng! }}
              anchorLeft="-50%"
              anchorTop="-50%"
              zIndex={r.id === selectedId ? 1000 : STAGES.indexOf(r.stage)}
              title={r.name}
              onClick={() => select(r.id)}
            >
              <Pin stage={r.stage} selected={r.id === selectedId} dim={r.stage === "lost"} />
            </AdvancedMarker>
          ))}
          {selected && selected.lat != null && !pins.some((p) => p.id === selected.id) ? (
            <AdvancedMarker position={{ lat: selected.lat, lng: selected.lng! }} anchorLeft="-50%" anchorTop="-50%" zIndex={1000}>
              <Pin stage={selected.stage} selected dim={false} />
            </AdvancedMarker>
          ) : null}
          {selected && selected.lat != null ? (
            <AdvancedMarker position={{ lat: selected.lat, lng: selected.lng! }} anchorLeft="-50%" anchorTop="calc(-100% - 18px)" zIndex={1001} clickable={false}>
              <span className="block rounded-md border border-border bg-elevated px-2.5 py-1.5 text-meta font-semibold whitespace-nowrap shadow-float">
                {selected.name}
                {distanceTo(selected) ? <span className="font-medium text-subtle"> · {distanceTo(selected)}</span> : null}
              </span>
            </AdvancedMarker>
          ) : null}
          {here ? (
            <AdvancedMarker position={here} anchorLeft="-50%" anchorTop="-50%" zIndex={999} clickable={false} title="You are here">
              <span className="flex size-[38px] items-center justify-center rounded-full bg-[rgba(141,184,224,0.16)]">
                <span className="block size-4 rounded-full border-[3px] border-[#8DB8E0] bg-foreground" />
              </span>
            </AdvancedMarker>
          ) : null}
        </Map>

        {/* Top overlay: search, filters, chips. */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col gap-2.5 px-4 pb-6 lg:max-w-[560px]"
          style={{ paddingTop: "calc(var(--safe-top) + 12px)", background: "linear-gradient(var(--ground) 55%, transparent)" }}
        >
          <div className="pointer-events-auto relative flex gap-2">
            <div className="relative flex-1">
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" strokeWidth={1.75} />
              <input
                type="search"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setSearchOpen(true);
                }}
                onFocus={() => setSearchOpen(true)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && results[0]) {
                    select(results[0].id, true);
                    setSearchOpen(false);
                    e.currentTarget.blur();
                  }
                  if (e.key === "Escape") setSearchOpen(false);
                }}
                placeholder="Business or street"
                aria-label="Search businesses on the map"
                enterKeyHint="search"
                className={cn(overlayCard, "h-11 w-full rounded-lg pr-10 pl-9 text-body text-foreground outline-none placeholder:text-subtle focus-visible:border-primary [&::-webkit-search-cancel-button]:hidden")}
              />
              {q ? (
                <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="absolute top-0 right-0 flex size-11 items-center justify-center text-subtle hover:text-foreground">
                  <X className="size-4" strokeWidth={1.75} />
                </button>
              ) : null}
              {searchOpen && q.trim() ? (
                <ul className={cn(overlayCard, "absolute inset-x-0 top-[50px] overflow-hidden rounded-lg")}>
                  {results.length ? (
                    results.map((r) => (
                      <li key={r.id}>
                        <button
                          type="button"
                          onClick={() => {
                            select(r.id, true);
                            setSearchOpen(false);
                          }}
                          className="flex w-full items-center gap-2.5 border-b border-divider px-3 py-2.5 text-left last:border-b-0 hover:bg-elevated"
                        >
                          <StageDot stage={r.stage} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-body font-medium">{r.name}</span>
                            <span className="block truncate text-meta text-muted-foreground">{[r.industry, r.address].filter(Boolean).join(" · ")}</span>
                          </span>
                        </button>
                      </li>
                    ))
                  ) : (
                    <li className="px-3 py-3 text-[13px] text-subtle">No mapped businesses match “{q}”.</li>
                  )}
                </ul>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => setFiltersOpen(true)}
              aria-label={extraFilters ? `Filters (${extraFilters} on)` : "Filters"}
              className={cn(overlayCard, "relative flex size-11 flex-none items-center justify-center rounded-lg", extraFilters ? "text-primary" : "text-muted-foreground")}
            >
              <SlidersHorizontal className="size-[18px]" strokeWidth={1.75} />
              {extraFilters ? <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground tnum">{extraFilters}</span> : null}
            </button>
          </div>
          <div role="group" aria-label="Quick filters" className="pointer-events-auto -mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none]">
            <ToggleChip label="Unvisited" checked={filters.unvisited} onCheckedChange={(unvisited) => setFilters((f) => ({ ...f, unvisited }))} />
            <Chip surface="card" selected={!filters.industry} onClick={() => setFilters((f) => ({ ...f, industry: null }))}>
              All
            </Chip>
            {industries.map((g) => (
              <Chip key={g} surface="card" selected={filters.industry === g} onClick={() => setFilters((f) => ({ ...f, industry: f.industry === g ? null : g }))}>
                {g}
              </Chip>
            ))}
          </div>
        </div>

        {/* Right control stack: route line, locate. */}
        <div className={cn(overlayCard, "absolute right-4 z-10 flex flex-col overflow-hidden rounded-lg")} style={{ top: "calc(var(--safe-top) + 124px)" }}>
          {route ? (
            <button
              type="button"
              onClick={() => setShowRoute((s) => !s)}
              aria-pressed={showRoute}
              aria-label={showRoute ? "Hide today's route" : "Show today's route"}
              className={cn("flex size-11 items-center justify-center border-b border-border", showRoute ? "text-primary" : "text-muted-foreground")}
            >
              <RouteIcon className="size-[18px]" strokeWidth={1.75} />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              if (here) setPan((p) => ({ to: here, n: p.n + 1 }));
              else {
                setWantLocate(true);
                request();
              }
            }}
            aria-label="Center on my location"
            className={cn("flex size-11 items-center justify-center", geo.state === "denied" ? "text-subtle" : "text-muted-foreground hover:text-foreground")}
          >
            <LocateFixed className={cn("size-[18px]", geo.state === "asking" && "animate-pulse")} strokeWidth={1.75} />
          </button>
        </div>

        {/* Bottom: selection card, or legend with the in-view count. */}
        <div
          className="absolute inset-x-0 z-20 lg:right-4 lg:bottom-4 lg:left-auto lg:w-[400px]"
          style={{ bottom: "calc(var(--nav-height) + var(--safe-bottom))" }}
        >
          {selected ? (
            <SelectionCard
              key={selected.id}
              r={selected}
              distance={distanceTo(selected)}
              stop={stopsByBiz.get(selected.id) ?? null}
              nextStop={(route?.stops.length ?? 0) + 1}
              travelMode={travelMode}
              tz={tz}
              product={products.find((p) => p.id === selected.productId) ?? null}
              onClose={() => select(null)}
            />
          ) : (
            <div className="mx-3 mb-3 flex items-center gap-3.5 rounded-lg border border-border bg-card/95 px-3.5 py-2.5 text-[11.5px] text-subtle shadow-float backdrop-blur lg:mx-0 lg:mb-0">
              <span className="flex min-w-0 flex-1 justify-between gap-2">
                {LEGEND.map((s) => (
                  <span key={s} className="flex flex-none items-center gap-[5px]">
                    <StageDot stage={s} />
                    {STAGE_META[s].short}
                  </span>
                ))}
              </span>
            </div>
          )}
          {hidden && !selected ? <p className="mx-3 mb-2 text-center text-label text-subtle">Zoom in to see {hidden.toLocaleString()} more</p> : null}
        </div>

        {!located.length ? (
          <div className={cn(overlayCard, "absolute inset-x-6 top-1/3 z-10 flex flex-col items-center gap-2 rounded-lg p-5 text-center")}>
            <Building2 className="size-5 text-muted-foreground" strokeWidth={1.75} aria-hidden />
            <div className="text-body font-semibold">No businesses on the map yet</div>
            <p className="text-[13px] text-muted-foreground">Imported businesses appear here once they have an address that can be located.</p>
          </div>
        ) : null}
      </div>

      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen} title="Map filters">
        <div className="flex flex-col gap-5 px-5 pt-3" style={{ paddingBottom: "calc(var(--safe-bottom) + 20px)" }}>
          <div className="flex items-center justify-between">
            <h2 className="text-sheet font-semibold">Filters</h2>
            <button type="button" onClick={() => setFilters((f) => ({ ...f, stages: [], highOnly: false, noSiteOnly: false, productId: null }))} className="text-[15px] text-muted-foreground hover:text-foreground">
              Reset
            </button>
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-label font-medium text-muted-foreground">Stage</legend>
            <div className="flex flex-wrap gap-1.5">
              {STAGES.map((s) => {
                const on = filters.stages.includes(s);
                return (
                  <Chip key={s} selected={on} onClick={() => setFilters((f) => ({ ...f, stages: on ? f.stages.filter((x) => x !== s) : [...f.stages, s] }))}>
                    <StageDot stage={s} />
                    {STAGE_META[s].label}
                  </Chip>
                );
              })}
            </div>
          </fieldset>
          {products.some((p) => p.active) ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-label font-medium text-muted-foreground">Product to pitch</legend>
              <div className="flex flex-wrap gap-1.5">
                {products
                  .filter((p) => p.active)
                  .map((p) => {
                    const on = filters.productId === p.id;
                    return (
                      <Chip key={p.id} selected={on} onClick={() => setFilters((f) => ({ ...f, productId: on ? null : p.id }))}>
                        <span aria-hidden className="size-1.5 rounded-full" style={{ background: p.color ?? "var(--muted-foreground)" }} />
                        {productLabel(p)}
                      </Chip>
                    );
                  })}
              </div>
            </fieldset>
          ) : null}
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-label font-medium text-muted-foreground">Show only</legend>
            <div className="flex flex-wrap gap-1.5">
              <ToggleChip label="High priority" checked={filters.highOnly} onCheckedChange={(highOnly) => setFilters((f) => ({ ...f, highOnly }))} />
              <ToggleChip label="No website" checked={filters.noSiteOnly} onCheckedChange={(noSiteOnly) => setFilters((f) => ({ ...f, noSiteOnly }))} />
            </div>
          </fieldset>
          <Button variant="primary" size="lg" onClick={() => setFiltersOpen(false)}>
            Show {located.filter((r) => matchesMapFilters(r, filters)).length.toLocaleString()} businesses
          </Button>
        </div>
      </Sheet>
    </APIProvider>
  );
}

function SelectionCard({
  r,
  distance,
  stop,
  nextStop,
  travelMode,
  tz,
  product,
  onClose,
}: {
  r: DirectoryRow;
  distance: string | null;
  stop: MapRouteStop | null;
  nextStop: number;
  travelMode: "walking" | "driving";
  tz: string;
  product: Product | null;
  onClose: () => void;
}) {
  const [pending, start] = useTransition();
  const meta = [r.industry, r.address, distance].filter(Boolean).join(" · ");
  const nav = directionsUrl({ lat: r.lat, lng: r.lng, address: r.address, name: r.name }, travelMode);

  const add = (tomorrow = false) =>
    start(async () => {
      const res = await addRouteStop(r.id, tomorrow ? dayFromToday(1, tz) : undefined);
      if (!res.ok) return void toast.error(res.error);
      const stopId = res.data.stopId;
      const when = tomorrow ? "tomorrow's route" : "today's route";
      toast.success(res.data.alreadyOnRoute ? `Already stop ${res.data.stopOrder} on ${when}` : `Added to ${when} · stop ${res.data.stopOrder}`, {
        action: res.data.alreadyOnRoute ? undefined : { label: "Undo", onClick: () => void removeRouteStop(stopId).then((x) => !x.ok && toast.error(x.error)) },
      });
    });
  const remove = () =>
    start(async () => {
      const res = await removeRouteStop(stop!.stopId);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Removed from route");
    });

  return (
    <section
      aria-label={r.name}
      className="flex flex-col gap-3 rounded-t-sheet border-t border-border bg-card px-5 pt-2 pb-4 shadow-sheet lg:rounded-sheet lg:border"
    >
      <div aria-hidden className="mx-auto h-[5px] w-9 rounded-full bg-border lg:hidden" />
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-[3px]">
          <h2 className="text-[20px] font-semibold tracking-[-0.015em]">{r.name}</h2>
          {meta ? <p className="text-[13px] text-muted-foreground">{meta}</p> : null}
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="flex size-8 flex-none items-center justify-center rounded-full bg-elevated text-muted-foreground hover:text-foreground">
          <X className="size-4" strokeWidth={1.75} />
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <StagePill stage={r.stage} />
        {r.priority ? (
          <span className="inline-flex items-center gap-1.5 rounded-xs bg-elevated px-2 py-[3px] text-label font-medium">
            <PriorityBars priority={r.priority} />
            {PRIORITY_LABEL[r.priority]}
          </span>
        ) : null}
        {product ? <ProductChip label={productLabel(product)} color={product.color} /> : null}
        <SiteBadge status={r.assessment} score={r.score} long />
        <span className="text-label text-subtle">{lastTouch(r, tz)}</span>
      </div>
      <div className="mt-0.5 grid grid-cols-2 gap-2">
        {stop ? (
          <Button variant="secondary" size="lg" className="col-span-2" pending={pending} onClick={remove}>
            On route · stop {stop.order}
            <span className="text-muted-foreground">· Remove</span>
          </Button>
        ) : (
          <div className="col-span-2 flex flex-col gap-1">
            <Button variant="primary" size="lg" pending={pending} pendingLabel="Adding" onClick={() => add()}>
              <Plus className="size-[18px]" strokeWidth={2} aria-hidden />
              Add to Route · stop {nextStop}
            </Button>
            <button type="button" disabled={pending} onClick={() => add(true)} className="self-center py-1 text-[12.5px] text-muted-foreground hover:text-foreground disabled:opacity-50">
              Add to tomorrow instead
            </button>
          </div>
        )}
        <Button asChild variant="secondary">
          <Link href={`/prospects/${r.id}?from=map`}>
            <Building2 className="size-4" strokeWidth={1.75} aria-hidden />
            View Business
          </Link>
        </Button>
        {nav ? (
          <Button asChild variant="secondary">
            <a href={nav} target="_blank" rel="noopener noreferrer">
              <Navigation className="size-4" strokeWidth={1.75} aria-hidden />
              Navigate
            </a>
          </Button>
        ) : (
          <Button variant="secondary" disabled>
            No address
          </Button>
        )}
      </div>
    </section>
  );
}
