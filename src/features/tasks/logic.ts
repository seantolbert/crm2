import { dayKey, zonedTime } from "@/lib/utils/dates";

export type DueGroup = "overdue" | "today" | "tomorrow" | "week" | "later" | "none";
export const DUE_GROUP_LABEL: Record<DueGroup, string> = {
  overdue: "Overdue",
  today: "Today",
  tomorrow: "Tomorrow",
  week: "This week",
  later: "Later",
  none: "No date",
};
const ORDER: DueGroup[] = ["overdue", "today", "tomorrow", "week", "later", "none"];

const dayNumber = (key: string) => Date.parse(`${key}T00:00:00Z`) / 86_400_000;

/**
 * Which bucket an open task's due date falls in, by calendar day in the user's zone.
 * A task due earlier today is "today", not overdue, until the day ends.
 */
export function dueGroup(dueAt: string | null, tz: string, now = new Date()): DueGroup {
  if (!dueAt) return "none";
  const diff = dayNumber(dayKey(new Date(dueAt), tz)) - dayNumber(dayKey(now, tz));
  if (diff < 0) return "overdue";
  if (diff === 0) return "today";
  if (diff === 1) return "tomorrow";
  if (diff < 7) return "week";
  return "later";
}

/** Groups (in display order, empty ones dropped) keeping each group's input order. */
export function groupByDue<T extends { dueAt: string | null }>(items: T[], tz: string, now = new Date()): { group: DueGroup; items: T[] }[] {
  const buckets = new Map<DueGroup, T[]>(ORDER.map((g) => [g, []]));
  for (const t of items) buckets.get(dueGroup(t.dueAt, tz, now))!.push(t);
  return ORDER.map((group) => ({ group, items: buckets.get(group)! })).filter((g) => g.items.length);
}

/** Date + optional time fields (user's zone) → ISO instant; time defaults to 9:00. Null when no date. */
export function dueInstant(day: string, time: string, tz: string): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!d) return null;
  const t = /^(\d{2}):(\d{2})$/.exec(time) ?? [null, "09", "00"];
  return zonedTime(Number(d[1]), Number(d[2]), Number(d[3]), Number(t[1]), Number(t[2]), tz).toISOString();
}

/** ISO instant → { day: "YYYY-MM-DD", time: "HH:MM" } in the user's zone, for editing. */
export function dueFields(iso: string | null, tz: string): { day: string; time: string } {
  if (!iso) return { day: "", time: "" };
  const d = new Date(iso);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  return { day: dayKey(d, tz), time: time === "24:00" ? "00:00" : time };
}

/** YYYY-MM-DD `days` from today in the user's zone. */
export function dayFromToday(days: number, tz: string, now = new Date()): string {
  const [y, m, d] = dayKey(now, tz).split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
