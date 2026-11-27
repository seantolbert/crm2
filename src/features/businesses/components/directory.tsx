"use client";
import { ArrowUpDown, Building2, LocateFixed, Search, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { PriorityBars } from "@/components/shared/priority-bars";
import { SiteBadge } from "@/components/shared/site-badge";
import { StagePill } from "@/components/shared/stage-pill";
import { EmptyState } from "@/components/shared/empty-state";
import { Chip } from "@/components/ui/chip";
import type { LatLng } from "@/lib/maps/geo";
import { miles } from "@/lib/utils/format";
import {
  lastTouch,
  matchesFilter,
  matchesQuery,
  nextUp,
  sortRows,
  SORT_LABEL,
  streetOf,
  topIndustries,
  type DirectoryRow,
  type QuickFilter,
  type SortKey,
} from "../directory";

const PAGE = 150;
type Geo = { state: "idle" | "asking" | "denied" | "unavailable" } | { state: "ok"; here: LatLng };

/** Current position, asked for only when already granted or when the rep taps "Use my location". */
function useLocation() {
  const [geo, setGeo] = useState<Geo>({ state: "idle" });
  const request = () => {
    if (!("geolocation" in navigator)) return setGeo({ state: "unavailable" });
    setGeo({ state: "asking" });
    navigator.geolocation.getCurrentPosition(
      (p) => setGeo({ state: "ok", here: { lat: p.coords.latitude, lng: p.coords.longitude } }),
      (e) => setGeo({ state: e.code === e.PERMISSION_DENIED ? "denied" : "unavailable" }),
      { enableHighAccuracy: false, maximumAge: 5 * 60_000, timeout: 10_000 },
    );
  };
  useEffect(() => {
    let cancelled = false;
    navigator.permissions
      ?.query({ name: "geolocation" })
      .then((s) => {
        if (!cancelled && s.state === "granted") request();
        if (!cancelled && s.state === "denied") setGeo({ state: "denied" });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return { geo, request };
}

function Row({ r, tz }: { r: ReturnType<typeof sortRows>[number]; tz: string }) {
  const meta = [r.industry, streetOf(r.address), r.meters != null ? miles(r.meters) : null].filter(Boolean).join(" · ");
  const next = nextUp(r, tz);
  return (
    <li className="border-b border-divider [content-visibility:auto] [contain-intrinsic-size:auto_84px]">
      <Link href={`/prospects/${r.id}?from=prospects`} className="flex flex-col gap-[5px] py-[11px] hover:bg-card/60">
        <div className="flex items-center gap-2">
          <PriorityBars priority={r.priority} />
          <span className="min-w-0 flex-1 truncate text-name font-semibold">{r.name}</span>
          <SiteBadge status={r.assessment} score={r.score} />
        </div>
        {meta ? <div className="truncate pl-[15px] text-meta text-muted-foreground">{meta}</div> : null}
        <div className="flex items-center gap-2 pl-[15px] text-label">
          <StagePill stage={r.stage} size="sm" />
          <span className="flex-none text-subtle">{lastTouch(r, tz)}</span>
          {next ? <span className={`ml-auto min-w-0 truncate font-medium ${next.overdue ? "text-destructive" : "text-foreground"}`}>{next.label}</span> : null}
        </div>
      </Link>
    </li>
  );
}

/**
 * Prospect directory (1f). The full list is on the device, so search, filters and the
 * distance sort are instant and work with a weak signal. State lives in the URL (replace,
 * not push) so Back from a profile returns to the same view.
 */
export function Directory({ rows, tz, truncated }: { rows: DirectoryRow[]; tz: string; truncated: boolean }) {
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [filter, setFilter] = useState<QuickFilter>((params.get("f") as QuickFilter) || "all");
  const [sortChoice, setSortChoice] = useState<SortKey | null>((params.get("sort") as SortKey) || null);
  const [limit, setLimit] = useState(PAGE);
  const { geo, request } = useLocation();
  const here = geo.state === "ok" ? geo.here : null;
  const sort: SortKey = sortChoice ?? (here ? "nearest" : "priority");
  const query = useDeferredValue(q);

  useEffect(() => {
    const next = new URLSearchParams();
    if (query) next.set("q", query);
    if (filter !== "all") next.set("f", filter);
    if (sortChoice) next.set("sort", sortChoice);
    const qs = next.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [query, filter, sortChoice]);

  const industries = useMemo(() => topIndustries(rows), [rows]);
  const shown = useMemo(
    () => sortRows(rows.filter((r) => matchesFilter(r, filter) && matchesQuery(r, query)), sort, here),
    [rows, filter, query, sort, here],
  );
  const chips: { value: QuickFilter; label: string }[] = [
    { value: "all", label: "All" },
    { value: "high", label: "High priority" },
    { value: "unvisited", label: "Not visited" },
    { value: "no_site", label: "No website" },
    ...industries.map((g) => ({ value: `industry:${g}` as QuickFilter, label: g })),
  ];

  const locationNote =
    geo.state === "ok" ? (
      <span>From your location</span>
    ) : geo.state === "asking" ? (
      <span>Locating…</span>
    ) : geo.state === "denied" ? (
      <span>Location blocked</span>
    ) : geo.state === "unavailable" ? (
      <span>Location unavailable</span>
    ) : (
      <button type="button" onClick={request} className="-my-2 flex min-h-11 items-center gap-1 text-muted-foreground hover:text-foreground">
        <LocateFixed className="size-3.5" strokeWidth={1.75} aria-hidden />
        Use my location
      </button>
    );

  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-3">
        <div className="relative flex items-center">
          <Search aria-hidden className="pointer-events-none absolute left-3 size-4 text-subtle" strokeWidth={1.75} />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setLimit(PAGE);
            }}
            placeholder="Search name, street, industry"
            aria-label="Search prospects"
            enterKeyHint="search"
            className="h-[42px] w-full rounded-md border border-border bg-card pr-10 pl-9 text-body text-foreground outline-none placeholder:text-subtle focus-visible:border-primary [&::-webkit-search-cancel-button]:hidden"
          />
          {q ? (
            <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="absolute right-0 flex size-[42px] items-center justify-center text-subtle hover:text-foreground">
              <X className="size-4" strokeWidth={1.75} />
            </button>
          ) : null}
        </div>

        <div role="group" aria-label="Filters" className="-mx-5 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] lg:mx-0 lg:px-0">
          {chips.map((c) => (
            <Chip
              key={c.value}
              selected={filter === c.value}
              onClick={() => {
                setFilter(c.value);
                setLimit(PAGE);
              }}
            >
              {c.label}
            </Chip>
          ))}
        </div>

        <div className="flex items-center justify-between text-meta text-subtle">
          <span className="relative flex items-center gap-[5px]">
            <ArrowUpDown className="size-3.5" strokeWidth={1.75} aria-hidden />
            {SORT_LABEL[sort]}
            <select
              aria-label="Sort by"
              value={sort}
              onChange={(e) => {
                const v = e.target.value as SortKey;
                setSortChoice(v);
                if (v === "nearest" && !here) request();
              }}
              className="absolute inset-0 cursor-pointer appearance-none opacity-0"
            >
              {(Object.keys(SORT_LABEL) as SortKey[]).map((k) => (
                <option key={k} value={k}>
                  {SORT_LABEL[k]}
                </option>
              ))}
            </select>
          </span>
          {sort === "nearest" || geo.state === "idle" ? locationNote : <span className="tnum">{shown.length === rows.length ? "" : `${shown.length} of ${rows.length}`}</span>}
        </div>
      </div>

      {shown.length ? (
        <ul className="mt-1 flex flex-col">
          {shown.slice(0, limit).map((r) => (
            <Row key={r.id} r={r} tz={tz} />
          ))}
        </ul>
      ) : rows.length ? (
        <EmptyState
          className="mt-4"
          icon={Search}
          title="No matches"
          body={q ? `Nothing matches “${q}” with these filters.` : "Nothing matches this filter."}
          action={{
            label: "Clear filters",
            onClick: () => {
              setQ("");
              setFilter("all");
            },
          }}
        />
      ) : (
        <EmptyState className="mt-4" icon={Building2} title="No prospects yet" body="Import a CSV of local businesses to start building your territory." />
      )}

      {shown.length > limit ? (
        <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="mt-3 h-11 rounded-md border border-dashed border-border text-[13px] font-medium text-muted-foreground hover:bg-card">
          Show {Math.min(PAGE, shown.length - limit)} more of {shown.length - limit}
        </button>
      ) : null}
      {truncated ? <p className="mt-3 text-center text-label text-subtle">Showing the first {rows.length.toLocaleString()} businesses.</p> : null}
    </div>
  );
}
