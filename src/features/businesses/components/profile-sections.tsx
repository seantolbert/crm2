import { CircleAlert, Mail, Phone } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/shared/avatar";
import { ScoreRing } from "@/components/shared/score-ring";
import { Section } from "@/components/shared/section";
import { SiteBadge } from "@/components/shared/site-badge";
import { ASSESSMENT_LABEL, PROPOSAL_STATUSES } from "@/config/domain";
import { shortDay } from "@/lib/utils/dates";
import { money } from "@/lib/utils/format";
import type { BusinessProfile, WebsiteIssue } from "../queries";

const SEVERITY_COLOR: Record<WebsiteIssue["severity"], string> = {
  critical: "var(--destructive)",
  warning: "var(--warning)",
  info: "var(--muted-foreground)",
};

function Issue({ issue }: { issue: WebsiteIssue }) {
  return (
    <li className="flex items-start gap-[9px] text-[13.5px]">
      <CircleAlert className="mt-px size-[15px] flex-none" strokeWidth={1.75} style={{ color: SEVERITY_COLOR[issue.severity] }} aria-label={issue.severity} />
      {issue.text}
    </li>
  );
}

const overline = "text-overline font-semibold tracking-[0.08em] text-subtle uppercase";

/** 1d website assessment card: score ring + verdict, screenshot, problems (3 then "+N more"), recommendations. */
export function AssessmentCard({ business, tz, editHref }: { business: BusinessProfile; tz: string; editHref: (kind: string) => string }) {
  const editLink = (label: string, kind: string) => (
    <Link href={editHref(kind)} scroll={false} className="text-[13px] text-muted-foreground hover:text-foreground">
      {label}
    </Link>
  );
  const a = business.assessment;
  const scored = a.score != null && (a.status === "draft" || a.status === "completed");
  const meta = [ASSESSMENT_LABEL[a.status], a.assessedAt ? shortDay(new Date(a.assessedAt), tz).replace(/^\w+, /, "") : null].filter(Boolean).join(" · ");

  if (!scored) {
    return (
      <Section
        title="Website assessment"
        action={business.website ? editLink("Assess", "assessment") : a.status === "no_website" ? undefined : editLink("Add website", "business")}
        className="gap-3"
      >
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3.5">
          <SiteBadge status={a.status} score={a.score} long />
          <p className="flex-1 text-[13px] leading-[1.4] text-muted-foreground">
            {a.status === "no_website"
              ? "Confirmed: no website. A strong lead for a first site."
              : business.website
                ? `${business.website.replace(/^https?:\/\//, "").replace(/\/$/, "")} hasn't been assessed yet.`
                : "No website on file. Check before marking it as having no site."}
          </p>
        </div>
      </Section>
    );
  }

  const shown = a.issues.slice(0, 3);
  const rest = a.issues.slice(3);
  const domain = business.website?.replace(/^https?:\/\//, "").replace(/\/$/, "");

  return (
    <Section
      title="Website assessment"
      action={
        <span className="flex items-baseline gap-3">
          <span className="text-label text-subtle">{meta}</span>
          {editLink("Edit", "assessment")}
        </span>
      }
      className="gap-3"
    >
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-center gap-3.5 p-3.5">
          <ScoreRing score={a.score!} />
          <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
            <div className="text-name font-semibold">{a.summary ?? (a.score! < 60 ? "Needs work" : a.score! < 75 ? "Room to improve" : "In good shape")}</div>
            {domain ? (
              <a href={business.website!} target="_blank" rel="noopener noreferrer" className="truncate text-[13px] leading-[1.4] text-muted-foreground hover:text-foreground">
                {domain}
              </a>
            ) : null}
          </div>
        </div>
        {a.screenshotUrl ? (
          // Signed, short-lived storage URL; next/image would need the bucket host whitelisted.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={a.screenshotUrl} alt={`Homepage of ${business.name}`} className="mx-3.5 h-[120px] w-[calc(100%-28px)] rounded-md border border-border object-cover object-top" />
        ) : null}
        {a.issues.length || a.opportunities.length ? (
          <div className="flex flex-col gap-[9px] p-3.5">
            {a.issues.length ? (
              <>
                <div className={overline}>Problems · {a.issues.length}</div>
                <ul className="flex flex-col gap-[9px]">
                  {shown.map((i) => (
                    <Issue key={i.text} issue={i} />
                  ))}
                </ul>
                {rest.length ? (
                  <details className="group">
                    <summary className="cursor-pointer list-none pl-6 text-[13px] text-subtle hover:text-muted-foreground group-open:hidden">+{rest.length} more</summary>
                    <ul className="flex flex-col gap-[9px]">
                      {rest.map((i) => (
                        <Issue key={i.text} issue={i} />
                      ))}
                    </ul>
                  </details>
                ) : null}
              </>
            ) : null}
            {a.opportunities.length ? (
              <>
                <div className={`${overline} mt-1.5`}>Recommended</div>
                <div className="flex flex-wrap gap-1.5">
                  {a.opportunities.map((o) => (
                    <span key={o} className="rounded-[7px] bg-elevated px-[9px] py-[5px] text-[12.5px]">
                      {o}
                    </span>
                  ))}
                </div>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </Section>
  );
}

const PROPOSAL_LABEL: Record<(typeof PROPOSAL_STATUSES)[number], string> = {
  draft: "Draft",
  sent: "Sent",
  accepted: "Accepted",
  rejected: "Rejected",
  expired: "Expired",
};

/** 1d sales grid: deal value, recurring, open deals, proposal state. */
export function SalesCard({ sales }: { sales: BusinessProfile["sales"] }) {
  const d = sales.primaryDeal;
  const proposal = sales.proposalStatus ? PROPOSAL_LABEL[sales.proposalStatus as keyof typeof PROPOSAL_LABEL] : null;
  const proposalColor = !proposal || proposal === "Draft" ? "var(--warning)" : proposal === "Accepted" ? "var(--success)" : undefined;
  const cell = "flex flex-col gap-[3px] px-3.5 py-3";
  return (
    <Section title="Sales" className="gap-3">
      <div className="grid grid-cols-2 rounded-xl border border-border bg-card">
        <div className={`${cell} border-r border-b border-border`}>
          <span className="text-label text-muted-foreground">Project value</span>
          <span className="text-[20px] font-semibold tracking-[-0.02em] tnum">{d ? money(d.oneTimeValue) : "—"}</span>
        </div>
        <div className={`${cell} border-b border-border`}>
          <span className="text-label text-muted-foreground">Recurring</span>
          <span className="text-[20px] font-semibold tracking-[-0.02em] tnum">
            {d ? (
              <>
                {money(d.monthlyValue)}
                <span className="text-[13px] font-medium text-subtle">/mo</span>
              </>
            ) : (
              "—"
            )}
          </span>
        </div>
        <div className={`${cell} border-r border-border`}>
          <span className="text-label text-muted-foreground">Active deals</span>
          <span className="truncate text-body font-medium">
            {sales.openDealCount}
            {d && sales.openDealCount ? ` · ${d.title}` : ""}
          </span>
        </div>
        <div className={cell}>
          <span className="text-label text-muted-foreground">Proposal</span>
          <span className="text-body font-medium" style={{ color: proposalColor }}>
            {proposal ?? "Not sent"}
          </span>
        </div>
      </div>
    </Section>
  );
}

const iconBtn = "flex size-10 flex-none items-center justify-center rounded-md bg-elevated text-foreground hover:bg-[#2a3c46]";

/** 1d contact card: initials, name, role, email, and mail/call buttons. */
export function ContactRow({ contact, editHref }: { contact: BusinessProfile["contacts"][number]; editHref: string }) {
  const tagPrimary = contact.isPrimary && !/decision/i.test(contact.role ?? "");
  const sub = [contact.role, tagPrimary ? "decision-maker" : null].filter(Boolean).join(" · ");
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-3">
      <Link href={editHref} scroll={false} aria-label={`Edit ${contact.name}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar name={contact.name} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-name font-semibold">{contact.name}</span>
          {sub ? <span className="text-meta text-muted-foreground">{sub}</span> : null}
          {contact.email ? <span className="truncate text-meta text-subtle">{contact.email}</span> : null}
        </span>
      </Link>
      {contact.email ? (
        <a href={`mailto:${contact.email}`} className={iconBtn} aria-label={`Email ${contact.name}`}>
          <Mail className="size-[17px]" strokeWidth={1.75} aria-hidden />
        </a>
      ) : null}
      {contact.phone ? (
        <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} className={iconBtn} aria-label={`Call ${contact.name}`}>
          <Phone className="size-[17px]" strokeWidth={1.75} aria-hidden />
        </a>
      ) : null}
    </div>
  );
}
