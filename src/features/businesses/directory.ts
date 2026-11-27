import { INTERACTION_META, priorityLevel, STAGES, type AssessmentStatus, type InteractionType, type Priority, type Stage } from "@/config/domain";
import { haversine, type LatLng } from "@/lib/maps/geo";
import { ago, relativeDay } from "@/lib/utils/dates";

/** One directory row (1f), as read from the business_list view. */
export type DirectoryRow = {
  id: string;
  name: string;
  industry: string | null;
  address: string | null;
  city: string | null;
  website: string | null;
  lat: number | null;
  lng: number | null;
  score: number | null;
  assessment: AssessmentStatus;
  priority: Priority | null;
  stage: Stage;
  visitedAt: string | null;
  lastType: InteractionType | null;
  lastAt: string | null;
  nextTitle: string | null;
  nextDue: string | null;
  createdAt: string;
  productId: string | null;
};

export type QuickFilter = "all" | "high" | "unvisited" | "no_site" | `industry:${string}` | `product:${string}`;
export type SortKey = "nearest" | "priority" | "stale" | "next" | "name";

export const SORT_LABEL: Record<SortKey, string> = {
  nearest: "Nearest first",
  priority: "Priority",
  stale: "Longest since contact",
  next: "Next task due",
  name: "Name A–Z",
};

/** "1120 W Broad St" → "W Broad St": the street without the house number or unit. */
export function streetOf(address: string | null): string | null {
  if (!address) return null;
  const street = address.split(",")[0]!.replace(/^\s*\d+[A-Za-z]?(-\d+)?\s+/, "").replace(/\s+(#|suite|ste\.?|unit|apt\.?)\s*\S+$/i, "").trim();
  return street || null;
}

/** First word of an industry, the grouping used for the industry chips ("Auto detailing" → "Auto"). */
export const industryGroup = (industry: string | null): string | null => industry?.trim().split(/[\s/&,-]+/)[0] || null;

/** The most common industry groups, for the trailing filter chips. */
export function topIndustries(rows: DirectoryRow[], n = 3, min = 2): string[] {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const g = industryGroup(r.industry);
    if (g) counts.set(g, (counts.get(g) ?? 0) + 1);
  }
  return [...counts]
    .filter(([, c]) => c >= min)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([g]) => g);
}

const fold = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Every word of the query must appear in the name, address, city or industry. */
export function matchesQuery(r: DirectoryRow, q: string): boolean {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = fold([r.name, r.address, r.city, r.industry].filter(Boolean).join(" "));
  return words.every((w) => hay.includes(w));
}

export function matchesFilter(r: DirectoryRow, f: QuickFilter): boolean {
  switch (f) {
    case "all":
      return true;
    case "high":
      return r.priority === "high";
    case "unvisited":
      return r.visitedAt == null;
    case "no_site":
      // Missing URL counts here even if unconfirmed: either way there's no site to show.
      return r.assessment === "no_website" || !r.website;
    default:
      if (f.startsWith("product:")) return r.productId === f.slice("product:".length);
      return industryGroup(r.industry)?.toLowerCase() === f.slice("industry:".length).toLowerCase();
  }
}

const time = (iso: string | null) => (iso ? Date.parse(iso) : null);

/** Sorts a copy. Rows without the sort's value go last; ties fall back to priority, then name. */
export function sortRows(rows: DirectoryRow[], key: SortKey, here: LatLng | null): (DirectoryRow & { meters: number | null })[] {
  const withDist = rows.map((r) => ({ ...r, meters: here && r.lat != null && r.lng != null ? haversine(here, { lat: r.lat, lng: r.lng }) : null }));
  const nullsLast = (a: number | null, b: number | null) => (a == null ? (b == null ? 0 : 1) : b == null ? -1 : a - b);
  const tie = (a: DirectoryRow, b: DirectoryRow) => priorityLevel(b.priority) - priorityLevel(a.priority) || a.name.localeCompare(b.name);
  const cmp: Record<SortKey, (a: (typeof withDist)[number], b: (typeof withDist)[number]) => number> = {
    nearest: (a, b) => nullsLast(a.meters, b.meters),
    priority: (a, b) => priorityLevel(b.priority) - priorityLevel(a.priority) || STAGES.indexOf(b.stage) - STAGES.indexOf(a.stage),
    // Never contacted counts as the stalest.
    stale: (a, b) => (time(a.lastAt) ?? -Infinity) - (time(b.lastAt) ?? -Infinity),
    next: (a, b) => nullsLast(time(a.nextDue), time(b.nextDue)),
    name: () => 0,
  };
  return withDist.sort((a, b) => cmp[key](a, b) || tie(a, b));
}

/** "Visited 2d ago", "Emailed yesterday", "Not visited". */
export function lastTouch(r: DirectoryRow, tz: string, now = new Date()): string {
  if (!r.lastType || !r.lastAt) return r.visitedAt ? `Visited ${ago(new Date(r.visitedAt), tz, now)}` : "Not visited";
  return `${INTERACTION_META[r.lastType].past} ${ago(new Date(r.lastAt), tz, now)}`;
}

/** "Send proposal Wed"; overdue when the due day has passed. */
export function nextUp(r: DirectoryRow, tz: string, now = new Date()): { label: string; overdue: boolean } | null {
  if (!r.nextTitle) return null;
  if (!r.nextDue) return { label: r.nextTitle, overdue: false };
  const due = new Date(r.nextDue);
  const overdue = due < now && relativeDay(due, tz, now) !== "today";
  return { label: `${r.nextTitle} ${overdue ? "overdue" : relativeDay(due, tz, now)}`, overdue };
}
