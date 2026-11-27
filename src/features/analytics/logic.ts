import { dayKey } from "@/lib/utils/dates";

export const RANGES = ["30d", "90d", "ytd"] as const;
export type Range = (typeof RANGES)[number];
export const RANGE_LABEL: Record<Range, string> = { "30d": "30 days", "90d": "90 days", ytd: "This year" };

const shift = (key: string, days: number) => {
  const [y, m, d] = key.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};

/** [from, to) as YYYY-MM-DD in the user's zone; `to` is tomorrow so today is included. */
export function rangeDates(range: Range, tz: string, now = new Date()): { from: string; to: string } {
  const today = dayKey(now, tz);
  const to = shift(today, 1);
  if (range === "ytd") return { from: `${today.slice(0, 4)}-01-01`, to };
  return { from: shift(to, range === "30d" ? -30 : -90), to };
}

/** First day of the month five months back: a fixed six-month MRR window. */
export function sixMonthsFrom(tz: string, now = new Date()): string {
  const [y, m] = dayKey(now, tz).split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 - 5, 1)).toISOString().slice(0, 10);
}

/** Share of closed deals that were won; null when nothing closed. */
export const winRate = (won: number, lost: number) => (won + lost ? won / (won + lost) : null);

/** Funnel rows with conversion from the previous stage (null for the first, or when the previous is 0). */
export function funnelSteps(funnel: { stage: string; reached: number }[]) {
  return funnel.map((f, i) => {
    const prev = funnel[i - 1]?.reached;
    return { ...f, conversion: i && prev ? f.reached / prev : null };
  });
}

/** Clean axis maximum: 1, 2, 2.5 or 5 × a power of ten at or above `max`. */
export function niceMax(max: number): number {
  if (max <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(max));
  return ([1, 2, 2.5, 5, 10].map((s) => s * p).find((v) => v >= max) ?? 10 * p);
}
