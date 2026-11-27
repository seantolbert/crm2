/** Display formatting. Every number in the UI renders with tabular figures (`tnum`). */

const usd0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const usd2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

/** $2,150 — whole dollars unless there are cents. */
export function money(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  return Number.isInteger(n) ? usd0.format(n) : usd2.format(n);
}

/** $38.4k / $1.2M above $10k, otherwise $2,150 (matches 1b "Open pipeline"). */
export function moneyCompact(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `$${trim(n / 1_000_000)}M`;
  if (abs >= 10_000) return `$${trim(n / 1_000)}k`;
  return usd0.format(n);
}

/** +$4.8k / −$300 for deltas. */
export function moneyDelta(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  const abs = Math.abs(value);
  const body = abs >= 1_000 ? `$${trim(abs / 1_000)}k` : usd0.format(abs);
  return sign + body;
}

function trim(n: number): string {
  return n.toFixed(1).replace(/\.0$/, "");
}

export function miles(meters: number | null | undefined): string {
  if (meters == null) return "";
  const mi = meters / 1609.344;
  return `${mi < 10 ? mi.toFixed(1) : Math.round(mi)} mi`;
}

/** "6 min", "1h 10m", "~4h" style durations from seconds. */
export function duration(seconds: number | null | undefined, opts: { approx?: boolean } = {}): string {
  if (seconds == null) return "";
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (opts.approx) return `~${m >= 30 ? h + 1 : h}h`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function initials(name: string | null | undefined): string {
  const parts = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

export function pluralize(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
