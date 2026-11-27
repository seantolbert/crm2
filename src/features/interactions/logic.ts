import { STAGES, type InteractionType, type Outcome, type Stage } from "@/config/domain";
import { dayKey, followUpPreset, zonedTime } from "@/lib/utils/dates";

const rank = (s: Stage) => STAGES.indexOf(s);

/**
 * The stage the visit logger pre-selects. It only ever moves forward through the open
 * stages and never reopens or closes a deal on its own; the rep can always override.
 *   - a closed (won/lost) business stays where it is
 *   - "Qualified" lifts anything earlier to qualified
 *   - any logged contact with a prospect makes it contacted, except "Not interested"
 */
export function suggestStage(current: Stage, outcome: Outcome | null): Stage {
  if (current === "won" || current === "lost") return current;
  if (outcome === "qualified" && rank(current) < rank("qualified")) return "qualified";
  if (current === "prospect" && outcome !== "not_interested") return "contacted";
  return current;
}

export type FollowUpPreset = "tomorrow" | "2d" | "1w" | "none";

/** Default follow-up for an outcome: soon when there's interest, none when there isn't. */
export function suggestFollowUp(outcome: Outcome | null): FollowUpPreset {
  if (outcome === "not_interested") return "none";
  if (outcome === "come_back_later" || outcome === "owner_unavailable") return "1w";
  return "2d";
}

/** Preset → the YYYY-MM-DD shown in the date field (in the user's zone), or "" for none. */
export function presetDay(preset: FollowUpPreset, tz: string, now = new Date()): string {
  return preset === "none" ? "" : dayKey(followUpPreset(preset, tz, now), tz);
}

/** Which preset chip a date field value matches, if any. */
export function matchPreset(day: string, tz: string, now = new Date()): FollowUpPreset | null {
  if (!day) return "none";
  return (["tomorrow", "2d", "1w"] as const).find((p) => presetDay(p, tz, now) === day) ?? null;
}

/** YYYY-MM-DD → 9:00 that day in the user's zone, as an ISO instant (null for none or garbage). */
export function followUpInstant(day: string, tz: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return null;
  return zonedTime(Number(m[1]), Number(m[2]), Number(m[3]), 9, 0, tz).toISOString();
}

export function loggerVerb(type: InteractionType): string {
  return type === "walk_in" ? "visit" : type === "meeting" ? "meeting" : type;
}
