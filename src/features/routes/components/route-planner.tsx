"use client";
import { ArrowDown, ArrowUp, Building2, Check, MoreHorizontal, Navigation, PenLine, Plus, RotateCcw, Sparkles, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { productLabel, type Product } from "@/features/products/types";
import { useLocation } from "@/lib/hooks/use-location";
import { multiStopDirectionsUrl } from "@/lib/maps/geo";
import { cn } from "@/lib/utils/cn";
import { miles } from "@/lib/utils/format";
import { optimizeRoute, removeRouteStop, reorderRouteStops, setStopStatus } from "../actions";
import type { RouteDetail, RouteStop } from "../queries";
import { stopMeta } from "./stop-row";

/** Google's directions URL takes a destination plus 9 waypoints. */
const NAV_LIMIT = 10;

function Badge({ stop }: { stop: RouteStop }) {
  if (stop.status === "visited")
    return (
      <span className="flex size-[26px] flex-none items-center justify-center rounded-sm bg-success/15 text-success" aria-label="Visited">
        <Check className="size-3.5" strokeWidth={2.5} />
      </span>
    );
  return (
    <span
      className={cn(
        "flex size-[26px] flex-none items-center justify-center rounded-sm font-mono text-label font-medium",
        stop.status === "skipped" ? "border border-dashed border-border text-subtle" : "bg-elevated text-muted-foreground",
      )}
    >
      {stop.order}
    </span>
  );
}

/**
 * Route planner. Pending stops in visiting order with one action each (Log visit), a
 * per-stop menu, a Reorder mode with up/down arrows, Optimize, and Navigate through the
 * next stops in Google Maps. Every change is optimistic and saved with one RPC.
 */
export function RoutePlanner({ route, tz, travelMode, products }: { route: RouteDetail; tz: string; travelMode: "walking" | "driving"; products: Product[] }) {
  const productName = (id: string | null) => {
    const p = id ? products.find((x) => x.id === id) : null;
    return p ? productLabel(p) : null;
  };
  const [order, setOrder] = useState(() => route.stops.map((s) => s.id));
  const [synced, setSynced] = useState(route.stops);
  if (synced !== route.stops) {
    setSynced(route.stops);
    setOrder(route.stops.map((s) => s.id));
  }
  const byId = new Map(route.stops.map((s) => [s.id, s]));
  const stops = order.map((id) => byId.get(id)).filter((s): s is RouteStop => !!s);
  const pending = stops.filter((s) => s.status === "pending");
  const visited = stops.filter((s) => s.status === "visited");
  const skipped = stops.filter((s) => s.status === "skipped");

  const [reordering, setReordering] = useState(false);
  const [menuFor, setMenuFor] = useState<RouteStop | null>(null);
  const [pending_, start] = useTransition();
  const { geo } = useLocation();

  const saveOrder = (next: string[]) => {
    const before = order;
    setOrder(next);
    start(async () => {
      const res = await reorderRouteStops(route.id, next);
      if (!res.ok) {
        setOrder(before);
        toast.error(res.error);
      }
    });
  };
  const move = (id: string, dir: -1 | 1) => {
    // Move within the pending block only; visited and skipped keep their places.
    const ids = pending.map((s) => s.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    saveOrder([...visited.map((s) => s.id), ...ids, ...skipped.map((s) => s.id)]);
  };

  const optimize = () =>
    start(async () => {
      const res = await optimizeRoute(route.id, geo.state === "ok" ? geo.here : null);
      if (!res.ok) return void toast.error(res.error);
      if (res.data.source === "unchanged") return void toast.success("Already in the best order");
      const previous = res.data.previous;
      toast.success(res.data.source === "routes_api" ? "Optimized for travel time" : "Optimized by distance", {
        action: { label: "Undo", onClick: () => void reorderRouteStops(route.id, previous).then((r) => !r.ok && toast.error(r.error)) },
      });
    });

  const navStops = pending.filter((s) => s.business.lat != null && s.business.lng != null).slice(0, NAV_LIMIT);
  const navUrl = multiStopDirectionsUrl(
    navStops.map((s) => ({ lat: s.business.lat!, lng: s.business.lng! })),
    travelMode,
  );
  const remaining = pending.filter((s) => s.business.lat != null).length;

  const row = (s: RouteStop, i: number) => {
    const profile = `/prospects/${s.business.id}?from=route:${route.id}`;
    return (
      <li key={s.id} className="flex items-center gap-3 border-b border-divider py-2 last:border-b-0">
        <Badge stop={s} />
        <Link href={profile} className="flex min-w-0 flex-1 flex-col gap-0.5 py-1">
          <span className={cn("truncate text-name font-semibold", s.status === "skipped" && "text-muted-foreground")}>{s.business.name}</span>
          <span className="truncate text-meta text-subtle">
            {[s.legMeters != null && s.status === "pending" ? miles(s.legMeters) : null, productName(s.business.productId), stopMeta(s, tz), s.business.lat == null ? "no location" : null]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </Link>
        {reordering && s.status === "pending" ? (
          <span className="flex flex-none gap-1">
            <Button size="icon" variant="secondary" aria-label={`Move ${s.business.name} up`} disabled={i === 0 || pending_} onClick={() => move(s.id, -1)}>
              <ArrowUp className="size-4" strokeWidth={1.75} />
            </Button>
            <Button size="icon" variant="secondary" aria-label={`Move ${s.business.name} down`} disabled={i === pending.length - 1 || pending_} onClick={() => move(s.id, 1)}>
              <ArrowDown className="size-4" strokeWidth={1.75} />
            </Button>
          </span>
        ) : !reordering ? (
          <>
            {s.status === "pending" ? (
              <Link href={`${profile}&log=1`} className="flex h-8 flex-none items-center gap-1.5 rounded-sm bg-elevated px-2.5 text-[13px] font-medium hover:bg-[#2a3c46]">
                <PenLine className="size-3.5" strokeWidth={1.75} aria-hidden />
                Log
              </Link>
            ) : null}
            <button type="button" onClick={() => setMenuFor(s)} aria-label={`More for ${s.business.name}`} className="-mr-2 flex size-11 flex-none items-center justify-center text-subtle hover:text-foreground">
              <MoreHorizontal className="size-[18px]" strokeWidth={1.75} />
            </button>
          </>
        ) : null}
      </li>
    );
  };

  type MenuItem = { icon: typeof X; label: string; href?: string; onClick?: () => void; danger?: boolean };
  const stopActions = (m: RouteStop): MenuItem[] => {
    const profile = `/prospects/${m.business.id}?from=route:${route.id}`;
    const items: MenuItem[] = [];
    if (m.status === "pending") items.push({ icon: PenLine, label: "Log visit", href: `${profile}&log=1` });
    items.push({ icon: Building2, label: "View business", href: profile });
    if (m.status === "pending") items.push({ icon: X, label: "Skip for today", onClick: () => menuAction(() => setStopStatus(m.id, "skipped"), "Skipped") });
    if (m.status === "skipped") items.push({ icon: RotateCcw, label: "Put back on the route", onClick: () => menuAction(() => setStopStatus(m.id, "pending"), "Back on the route") });
    if (m.status !== "visited") items.push({ icon: Trash2, label: "Remove from route", danger: true, onClick: () => menuAction(() => removeRouteStop(m.id), "Removed from route") });
    return items;
  };

  const menuAction = (fn: () => Promise<{ ok: boolean; error?: string }>, done: string) =>
    start(async () => {
      setMenuFor(null);
      const res = await fn();
      if (!res.ok) toast.error(res.error ?? "Couldn't save.");
      else toast.success(done);
    });

  return (
    <div className="flex flex-col gap-[18px]">
      <div className="grid grid-cols-[1fr_auto_auto] gap-2">
        {navUrl ? (
          <Button asChild variant="primary" size="lg">
            <a href={navUrl} target="_blank" rel="noopener noreferrer">
              <Navigation className="size-[18px]" strokeWidth={2} aria-hidden />
              {remaining > NAV_LIMIT ? `Navigate next ${NAV_LIMIT}` : "Navigate"}
            </a>
          </Button>
        ) : (
          <Button variant="primary" size="lg" disabled>
            <Navigation className="size-[18px]" strokeWidth={2} aria-hidden />
            {pending.length ? "No mapped stops" : "All done"}
          </Button>
        )}
        <Button variant="secondary" size="lg" onClick={optimize} disabled={pending.length < 3 || pending_} aria-label="Optimize order">
          <Sparkles className="size-4" strokeWidth={1.75} aria-hidden />
          <span className="hidden sm:inline">Optimize</span>
        </Button>
        <Button asChild variant="secondary" size="lg" aria-label="Add stops from the map">
          <Link href="/map">
            <Plus className="size-4" strokeWidth={2} aria-hidden />
            <span className="hidden sm:inline">Add</span>
          </Link>
        </Button>
      </div>

      <section className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between">
          <h2 className="text-section font-semibold">{visited.length ? "Up next" : "Stops"}</h2>
          {pending.length > 1 ? (
            <button type="button" onClick={() => setReordering((r) => !r)} className={cn("text-[13px] hover:text-foreground", reordering ? "font-semibold text-primary" : "text-muted-foreground")}>
              {reordering ? "Done" : "Reorder"}
            </button>
          ) : null}
        </div>
        {pending.length ? (
          <ol className="flex flex-col">{pending.map(row)}</ol>
        ) : (
          <p className="py-2 text-[13px] text-subtle">{stops.length ? "Every stop is done. Nice work." : "No stops yet. Add businesses from the map."}</p>
        )}
      </section>

      {visited.length ? (
        <section className="flex flex-col gap-1.5">
          <h2 className="text-section font-semibold">
            Visited <span className="font-mono text-body font-medium text-subtle tnum">{visited.length}</span>
          </h2>
          <ol className="flex flex-col">{visited.map(row)}</ol>
        </section>
      ) : null}

      {skipped.length ? (
        <section className="flex flex-col gap-1.5">
          <h2 className="text-section font-semibold">
            Skipped <span className="font-mono text-body font-medium text-subtle tnum">{skipped.length}</span>
          </h2>
          <ol className="flex flex-col">{skipped.map(row)}</ol>
        </section>
      ) : null}

      {navUrl && remaining > NAV_LIMIT ? <p className="text-label text-subtle">Google Maps takes up to {NAV_LIMIT} stops at a time; navigate again after these.</p> : null}

      <Sheet open={!!menuFor} onOpenChange={(o) => !o && setMenuFor(null)} title={menuFor?.business.name ?? "Stop"}>
        {menuFor ? (
          <div className="flex flex-col px-5 pt-3" style={{ paddingBottom: "calc(var(--safe-bottom) + 16px)" }}>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="truncate text-sheet font-semibold">{menuFor.business.name}</h2>
              <button type="button" onClick={() => setMenuFor(null)} aria-label="Close" className="flex size-8 items-center justify-center rounded-full bg-elevated text-muted-foreground">
                <X className="size-4" strokeWidth={1.75} />
              </button>
            </div>
            {stopActions(menuFor)
              .map((a) => {
                const cls = cn("flex h-12 w-full items-center gap-3 border-b border-divider text-left text-[15px] last:border-b-0", a.danger && "text-destructive");
                const Icon = a.icon;
                const body = (
                  <>
                    <Icon className={cn("size-[18px]", !a.danger && "text-muted-foreground")} strokeWidth={1.75} aria-hidden />
                    {a.label}
                  </>
                );
                return a.href ? (
                  <Link key={a.label} href={a.href} className={cls}>
                    {body}
                  </Link>
                ) : (
                  <button key={a.label} type="button" onClick={a.onClick} className={cls}>
                    {body}
                  </button>
                );
              })}
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
