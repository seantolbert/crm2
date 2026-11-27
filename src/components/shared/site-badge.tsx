import type { AssessmentStatus } from "@/config/domain";
import { cn } from "@/lib/utils/cn";

/**
 * Website badge (1a/1f): mono label tinted by state.
 *   no_website (user-confirmed) → red "No site"; scored → warning <60, neutral <75, success ≥75;
 *   unverified / not assessed → muted. A missing URL is never shown as "No site".
 */
export function siteTone(status: AssessmentStatus, score: number | null): { label: string; color: string } {
  if (status === "no_website") return { label: "No site", color: "var(--destructive)" };
  if (score != null && (status === "draft" || status === "completed")) {
    const color = score < 60 ? "var(--warning)" : score < 75 ? "var(--muted-foreground)" : "var(--success)";
    return { label: String(score), color };
  }
  if (status === "unverified") return { label: "Unverified", color: "var(--subtle)" };
  return { label: "Not assessed", color: "var(--subtle)" };
}

export function scoreColor(score: number): string {
  return score < 60 ? "var(--warning)" : score < 75 ? "var(--muted-foreground)" : "var(--success)";
}

export function SiteBadge({
  status,
  score,
  long,
  className,
}: {
  status: AssessmentStatus;
  score: number | null;
  long?: boolean;
  className?: string;
}) {
  const tone = siteTone(status, score);
  const label = long && tone.label === "No site" ? "No website" : tone.label;
  return (
    <span
      className={cn("flex-none rounded-xs px-1.5 py-0.5 font-mono text-[11.5px] font-medium", className)}
      style={{ color: tone.color, background: `color-mix(in srgb, ${tone.color} 13%, transparent)` }}
    >
      {label}
    </span>
  );
}
