import Link from "next/link";
import { INTERACTION_META } from "@/config/domain";
import { ago, relativeDay } from "@/lib/utils/dates";
import { miles } from "@/lib/utils/format";
import type { RouteStop } from "../queries";

/** "Barbershop · not visited" / "Salon · demo Fri" / "Auto detailing · no website" (1b). */
export function stopMeta(stop: RouteStop, tz: string): string {
  const b = stop.business;
  let detail: string;
  if (stop.status === "visited") detail = stop.visitedAt ? `visited ${ago(new Date(stop.visitedAt), tz)}` : "visited";
  else if (b.siteStatus === "no_website") detail = "no website";
  else if (!b.lastInteractionAt) detail = "not visited";
  else if (b.nextTaskTitle && b.nextTaskDueAt) detail = `${b.nextTaskTitle.toLowerCase()} ${relativeDay(new Date(b.nextTaskDueAt), tz)}`;
  else if (b.lastInteractionType) detail = `${INTERACTION_META[b.lastInteractionType].past.toLowerCase()} ${ago(new Date(b.lastInteractionAt), tz)}`;
  else detail = "not visited";
  return [b.industry, detail].filter(Boolean).join(" · ");
}

/** Numbered stop row (1b "Next up"). */
export function StopRow({ stop, tz }: { stop: RouteStop; tz: string }) {
  return (
    <Link href={`/prospects/${stop.business.id}?from=home`} className="flex items-center gap-3 border-b border-divider py-2 last:border-b-0">
      <span className="flex size-[26px] flex-none items-center justify-center rounded-sm bg-elevated font-mono text-label font-medium text-muted-foreground">
        {stop.order}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-name font-semibold">{stop.business.name}</span>
        <span className="truncate text-meta text-subtle">{stopMeta(stop, tz)}</span>
      </span>
      {stop.legMeters != null ? <span className="font-mono text-label font-medium text-muted-foreground tnum">{miles(stop.legMeters)}</span> : null}
    </Link>
  );
}
