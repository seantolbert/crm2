import Link from "next/link";
import { INTERACTION_META, OUTCOME_LABEL, STAGE_META } from "@/config/domain";
import type { ActivityItem } from "@/features/dashboard/queries";
import { timelineStamp } from "@/lib/utils/dates";
import { money } from "@/lib/utils/format";

export function describeActivity(a: ActivityItem): { glyph: string; color: string; title: string; body: string | null } {
  switch (a.kind) {
    case "interaction": {
      const meta = INTERACTION_META[a.interactionType ?? "other"];
      const label = a.interactionType === "email" ? "Email sent" : a.interactionType === "text" ? "Text sent" : meta.label;
      return { glyph: meta.glyph, color: meta.color, title: a.outcome ? `${label} · ${OUTCOME_LABEL[a.outcome]}` : label, body: a.body };
    }
    case "stage_change":
      return {
        glyph: "→",
        color: a.toStage ? STAGE_META[a.toStage].color : "var(--muted-foreground)",
        title: `Stage → ${a.toStage ? STAGE_META[a.toStage].label : ""}`,
        body: null,
      };
    case "proposal_sent":
      return { glyph: "P", color: "var(--stage-proposal)", title: "Proposal sent", body: [a.title, a.amount != null ? money(a.amount) : null].filter(Boolean).join(" · ") || null };
    case "payment":
      return { glyph: "$", color: "var(--success)", title: `Payment · ${money(a.amount ?? 0)}`, body: a.body ? a.body.replace(/^\w/, (c) => c.toUpperCase()) : null };
    case "task_completed":
      return { glyph: "✓", color: "var(--success)", title: `Done · ${a.title ?? "Task"}`, body: a.body };
  }
}

/** Activity timeline (1d): 28px glyph tiles joined by a hairline. */
export function Timeline({ items, tz, showBusiness }: { items: ActivityItem[]; tz: string; showBusiness?: boolean }) {
  return (
    <ol className="flex flex-col">
      {items.map((a) => {
        const d = describeActivity(a);
        const content = (
          <div className="flex flex-1 flex-col gap-[3px] pt-1 pb-4">
            <div className="flex justify-between gap-2">
              <span className="text-body font-medium">{d.title}</span>
              <span className="flex-none text-label text-subtle">{timelineStamp(new Date(a.occurredAt), tz)}</span>
            </div>
            {showBusiness && a.businessName ? <span className="text-[13px] text-muted-foreground">{a.businessName}</span> : null}
            {d.body ? <span className="text-[13px] leading-[1.45] text-muted-foreground">{d.body}</span> : null}
          </div>
        );
        return (
          <li key={`${a.kind}-${a.id}`} className="flex gap-3">
            <div className="flex w-7 flex-none flex-col items-center">
              <span className="flex size-7 items-center justify-center rounded-sm border border-border bg-card font-mono text-[10px] font-semibold" style={{ color: d.color }}>
                {d.glyph}
              </span>
              <span className="min-h-3 w-px flex-1 bg-border" />
            </div>
            {showBusiness ? (
              <Link href={`/prospects/${a.businessId}`} className="flex flex-1">
                {content}
              </Link>
            ) : (
              content
            )}
          </li>
        );
      })}
    </ol>
  );
}
