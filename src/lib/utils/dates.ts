/**
 * Time-zone aware date helpers. All "today" logic uses the user's zone from
 * user_settings.timezone, never the server's.
 */

export const DEFAULT_TZ = "America/New_York";

function parts(date: Date, tz: string) {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const out: Record<string, string> = {};
  for (const p of f.formatToParts(date)) out[p.type] = p.value;
  return {
    year: Number(out.year),
    month: Number(out.month),
    day: Number(out.day),
    hour: Number(out.hour) % 24,
    minute: Number(out.minute),
  };
}

/** YYYY-MM-DD of `date` in `tz`. */
export function dayKey(date: Date, tz: string): string {
  const p = parts(date, tz);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** Offset (ms) of `tz` from UTC at `date`. */
function tzOffset(date: Date, tz: string): number {
  const p = parts(date, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return asUtc - Math.floor(date.getTime() / 60000) * 60000;
}

/** The instant of local wall-clock `y-m-d h:m` in `tz`. */
export function zonedTime(y: number, m: number, d: number, h: number, min: number, tz: string): Date {
  const guess = new Date(Date.UTC(y, m - 1, d, h, min));
  const first = new Date(guess.getTime() - tzOffset(guess, tz));
  // Second pass handles DST boundaries.
  return new Date(guess.getTime() - tzOffset(first, tz));
}

/** Start of the day `offsetDays` from today in `tz`. */
export function startOfDay(tz: string, offsetDays = 0, from = new Date()): Date {
  const p = parts(from, tz);
  const base = new Date(Date.UTC(p.year, p.month - 1, p.day + offsetDays));
  return zonedTime(base.getUTCFullYear(), base.getUTCMonth() + 1, base.getUTCDate(), 0, 0, tz);
}

/** Follow-up presets from the visit logger: 9:00 local on the target day. */
export function followUpPreset(preset: "tomorrow" | "2d" | "1w", tz: string, from = new Date()): Date {
  const days = preset === "tomorrow" ? 1 : preset === "2d" ? 2 : 7;
  const p = parts(from, tz);
  const base = new Date(Date.UTC(p.year, p.month - 1, p.day + days));
  return zonedTime(base.getUTCFullYear(), base.getUTCMonth() + 1, base.getUTCDate(), 9, 0, tz);
}

export function greeting(tz: string, from = new Date()): string {
  const h = parts(from, tz).hour;
  return h < 12 ? "Morning" : h < 17 ? "Afternoon" : "Evening";
}

/** "Monday, Nov 23" */
export function longDay(date: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long", month: "short", day: "numeric" }).format(date);
}

/** "Wed, Nov 25" */
export function shortDay(date: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric" }).format(date);
}

/** "10:42 AM" */
export function clock(date: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(date);
}

function dayDiff(date: Date, tz: string, now: Date): number {
  const a = dayKey(date, tz);
  const b = dayKey(now, tz);
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);
}

/** Past: "today", "yesterday", "2d ago", "1w ago", "Nov 17". */
export function ago(date: Date, tz: string, now = new Date()): string {
  const d = -dayDiff(date, tz, now);
  if (d <= 0) return "today";
  if (d === 1) return "yesterday";
  if (d < 7) return `${d}d ago`;
  if (d < 28) return `${Math.floor(d / 7)}w ago`;
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric" }).format(date);
}

/** Upcoming/near dates: "today", "tomorrow", "Wed", "Nov 30"; past dates via ago(). */
export function relativeDay(date: Date, tz: string, now = new Date()): string {
  const d = dayDiff(date, tz, now);
  if (d < 0) return ago(date, tz, now);
  if (d === 0) return "today";
  if (d === 1) return "tomorrow";
  if (d < 7) return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(date);
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric" }).format(date);
}

/** Timeline stamp: "Sat 10:15" this week, "Thu" earlier this week w/o time, "Nov 17" older. */
export function timelineStamp(date: Date, tz: string, now = new Date()): string {
  const d = -dayDiff(date, tz, now);
  if (d === 0) return clock(date, tz);
  if (d < 7) {
    const wd = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(date);
    return `${wd} ${new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit", hour12: false }).format(date)}`;
  }
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric" }).format(date);
}

/** Title for a YYYY-MM-DD route date: "Today's route", "Tomorrow's route", else "Monday, Nov 23". */
export function routeTitle(date: string, tz: string, now = new Date()): string {
  const today = dayKey(now, tz);
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const tomorrow = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  if (date === today) return "Today's route";
  if (date === tomorrow) return "Tomorrow's route";
  return longDay(new Date(`${date}T12:00:00Z`), "UTC");
}
