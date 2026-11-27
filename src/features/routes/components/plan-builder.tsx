"use client";
import { AdvancedMarker, APIProvider, ColorScheme, Map, Polyline } from "@vis.gl/react-google-maps";
import { Search, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Segmented } from "@/components/ui/segmented";
import { NativeSelect } from "@/components/ui/select";
import { productLabel, type Product } from "@/features/products/types";
import { duration, miles, pluralize } from "@/lib/utils/format";
import { buildPlan, savePlannedRoute, type Plan } from "../plan-actions";

const HOURS = [2, 3, 4, 6, 8];

/**
 * Plan tomorrow: (optionally find new businesses) → pick day, hours, products, town →
 * Build → review on a map and list, drop stops → Create route. Nothing is saved before Create.
 */
export function PlanBuilder({
  products,
  cities,
  days,
  defaults,
  existingStops,
  apiKey,
  mapId,
}: {
  products: Product[];
  cities: string[];
  days: { key: string; label: string; long: string }[];
  defaults: { hours: number; city: string | null; startAddress: string | null; travelMode: "walking" | "driving" };
  existingStops: Record<string, number>;
  apiKey: string | null;
  mapId: string;
}) {
  const router = useRouter();
  const [date, setDate] = useState(days[1]?.key ?? days[0]!.key);
  const [hours, setHours] = useState(HOURS.includes(defaults.hours) ? defaults.hours : 4);
  const [productIds, setProductIds] = useState<string[]>([]);
  const [city, setCity] = useState(defaults.city && cities.includes(defaults.city) ? defaults.city : "");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [building, startBuild] = useTransition();
  const [saving, startSave] = useTransition();
  const byId = useMemo(() => new globalThis.Map(products.map((p) => [p.id, p])), [products]);
  const stops = plan?.stops.filter((s) => !removed.has(s.id)) ?? [];
  const dayInfo = days.find((d) => d.key === date)!;

  const build = () =>
    startBuild(async () => {
      setError(null);
      const res = await buildPlan({ date, hours, productIds, city: city || null }).catch(() => ({ ok: false as const, error: "Couldn't reach the server. Try again." }));
      if (!res.ok) {
        setPlan(null);
        return setError(res.error);
      }
      setPlan(res.data);
      setRemoved(new Set());
    });
  const save = () =>
    startSave(async () => {
      const res = await savePlannedRoute({ date, businessIds: stops.map((s) => s.id) }).catch(() => ({ ok: false as const, error: "Couldn't reach the server. Nothing was saved." }));
      if (!res.ok) return void toast.error(res.error);
      toast.success(`Route for ${dayInfo.long} is ready · ${pluralize(stops.length, "stop")}`);
      router.push(`/routes/${res.data.routeId}`);
    });

  const stale = !!plan; // any filter change after building invalidates the preview
  const change = <T,>(fn: (v: T) => void) => (v: T) => {
    fn(v);
    if (stale) setPlan(null);
  };

  return (
    <div className="flex flex-col gap-5">
      <Link href="/find?next=plan" className="flex items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-3 hover:bg-elevated">
        <Search className="size-[18px] text-primary" strokeWidth={1.75} aria-hidden />
        <span className="flex flex-1 flex-col gap-0.5">
          <span className="text-name font-semibold">Find new businesses first</span>
          <span className="text-meta text-subtle">Search a town for your products&apos; buyers, then come back here.</span>
        </span>
      </Link>

      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <span className="text-label font-medium text-muted-foreground">Day</span>
          <Segmented label="Day" value={date} onChange={change(setDate)} options={days.map((d) => ({ value: d.key, label: d.label }))} />
          {existingStops[date] ? <p className="text-label text-subtle">{dayInfo.long} already has {pluralize(existingStops[date]!, "unvisited stop")}; creating replaces them.</p> : null}
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-label font-medium text-muted-foreground">Hours in the field</span>
          <Segmented label="Hours" value={String(hours)} onChange={change((h: string) => setHours(Number(h)))} options={HOURS.map((h) => ({ value: String(h), label: `${h}h` }))} />
          <p className="text-label text-subtle">
            {defaults.startAddress ? `Starting from ${defaults.startAddress}` : "No start set, so the route starts at the first stop."} ·{" "}
            <Link href="/settings" className="text-muted-foreground underline-offset-2 hover:underline">
              change
            </Link>
          </p>
        </div>
        {cities.length > 1 ? (
          <div className="flex flex-col gap-2">
            <label htmlFor="plan-city" className="text-label font-medium text-muted-foreground">
              Town
            </label>
            <NativeSelect id="plan-city" value={city} onChange={(e) => change(setCity)(e.target.value)}>
              <option value="">Anywhere nearby</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </NativeSelect>
          </div>
        ) : null}
        {products.some((p) => p.active) ? (
          <div className="flex flex-col gap-2">
            <span className="text-label font-medium text-muted-foreground">Only businesses for</span>
            <div className="-mx-5 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:px-0">
              <Chip selected={!productIds.length} onClick={() => change(setProductIds)([])}>
                Any product
              </Chip>
              {products
                .filter((p) => p.active)
                .map((p) => {
                  const on = productIds.includes(p.id);
                  return (
                    <Chip key={p.id} selected={on} onClick={() => change(setProductIds)(on ? productIds.filter((x) => x !== p.id) : [...productIds, p.id])}>
                      <span aria-hidden className="size-1.5 rounded-full" style={{ background: p.color ?? "var(--muted-foreground)" }} />
                      {productLabel(p)}
                    </Chip>
                  );
                })}
            </div>
          </div>
        ) : null}
        <Button variant={plan ? "secondary" : "primary"} size="lg" onClick={build} pending={building} pendingLabel="Building">
          <Sparkles className="size-4" strokeWidth={1.75} aria-hidden />
          {plan ? "Rebuild" : "Build route"}
        </Button>
        {error ? <p role="alert" className="text-[13px] text-destructive">{error}</p> : null}
      </section>

      {plan ? (
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-section font-semibold">{dayInfo.long}</h2>
            <span className="text-[13px] text-muted-foreground tnum">
              {pluralize(stops.length, "stop")}
              {plan.distanceMeters ? ` · ${miles(plan.distanceMeters)}` : ""} · ~{duration(plan.estMinutes * 60)}
            </span>
          </div>
          <p className="-mt-2 text-label text-subtle">
            Chosen from {pluralize(plan.poolSize, "unvisited business", "unvisited businesses")}
            {plan.optimized ? ", ordered by real travel time" : ", ordered by distance"} · {defaults.travelMode}
          </p>

          {apiKey && stops.length ? (
            <div className="h-56 overflow-hidden rounded-xl border border-border lg:h-72">
              <APIProvider apiKey={apiKey}>
                <Map
                  key={stops.map((s) => s.id).join()}
                  mapId={mapId}
                  colorScheme={ColorScheme.DARK}
                  defaultBounds={{
                    north: Math.max(...stops.map((s) => s.lat), plan.start?.lat ?? -90) + 0.004,
                    south: Math.min(...stops.map((s) => s.lat), plan.start?.lat ?? 90) - 0.004,
                    east: Math.max(...stops.map((s) => s.lng), plan.start?.lng ?? -180) + 0.004,
                    west: Math.min(...stops.map((s) => s.lng), plan.start?.lng ?? 180) - 0.004,
                  }}
                  gestureHandling="cooperative"
                  disableDefaultUI
                  clickableIcons={false}
                  className="size-full"
                >
                  <Polyline
                    path={[...(plan.start ? [plan.start] : []), ...stops.map((s) => ({ lat: s.lat, lng: s.lng }))]}
                    strokeOpacity={0}
                    icons={[{ icon: { path: "M 0,-1 0,1", strokeOpacity: 1, strokeColor: "#74E0BC", strokeWeight: 2.5, scale: 2.5 }, offset: "0", repeat: "10px" }]}
                  />
                  {plan.start ? (
                    <AdvancedMarker position={plan.start} anchorLeft="-50%" anchorTop="-50%" title="Start">
                      <span className="block size-3.5 rounded-full border-[3px] border-[#8DB8E0] bg-foreground" />
                    </AdvancedMarker>
                  ) : null}
                  {stops.map((s, i) => (
                    <AdvancedMarker key={s.id} position={{ lat: s.lat, lng: s.lng }} anchorLeft="-50%" anchorTop="-50%" title={s.name}>
                      <span className="flex size-5 items-center justify-center rounded-full border-2 border-ground bg-primary font-mono text-[10px] font-semibold text-primary-foreground">{i + 1}</span>
                    </AdvancedMarker>
                  ))}
                </Map>
              </APIProvider>
            </div>
          ) : null}

          <ol className="flex flex-col">
            {stops.map((s, i) => {
              const p = s.productId ? byId.get(s.productId) : null;
              return (
                <li key={s.id} className="flex items-center gap-3 border-b border-divider py-2 last:border-b-0">
                  <span className="flex size-[26px] flex-none items-center justify-center rounded-sm bg-elevated font-mono text-label font-medium text-muted-foreground">{i + 1}</span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-name font-semibold">{s.name}</span>
                    <span className="flex items-center gap-1.5 truncate text-meta text-subtle">
                      {p ? <span aria-hidden className="size-1.5 flex-none rounded-full" style={{ background: p.color ?? "var(--muted-foreground)" }} /> : null}
                      <span className="truncate">{[p ? productLabel(p) : null, s.meta, s.why].filter(Boolean).join(" · ")}</span>
                    </span>
                  </span>
                  <button type="button" onClick={() => setRemoved((r) => new Set(r).add(s.id))} aria-label={`Remove ${s.name}`} className="-mr-2 flex size-11 flex-none items-center justify-center text-subtle hover:text-foreground">
                    <X className="size-4" strokeWidth={1.75} />
                  </button>
                </li>
              );
            })}
          </ol>
          {removed.size ? <p className="text-label text-subtle">Removed {removed.size}. Rebuild to fill the time again.</p> : null}

          <div className="sticky z-10 bg-background pt-2 pb-3" style={{ bottom: "calc(var(--nav-height) + var(--safe-bottom))" }}>
            <Button variant="primary" size="xl" className="w-full" onClick={save} disabled={!stops.length} pending={saving} pendingLabel="Creating">
              Create route · {pluralize(stops.length, "stop")}
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
