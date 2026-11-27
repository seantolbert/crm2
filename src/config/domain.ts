/** Domain vocabulary shared by UI, validation and server actions. Values match DB CHECK constraints. */

export const STAGES = ["prospect", "contacted", "qualified", "demo_scheduled", "proposal_sent", "won", "lost"] as const;
export type Stage = (typeof STAGES)[number];
export const OPEN_STAGES = STAGES.filter((s) => s !== "won" && s !== "lost");

export const STAGE_META: Record<Stage, { label: string; short: string; color: string }> = {
  prospect: { label: "Prospect", short: "Prospect", color: "var(--stage-prospect)" },
  contacted: { label: "Contacted", short: "Contacted", color: "var(--stage-contacted)" },
  qualified: { label: "Qualified", short: "Qualified", color: "var(--stage-qualified)" },
  demo_scheduled: { label: "Demo scheduled", short: "Demo", color: "var(--stage-demo)" },
  proposal_sent: { label: "Proposal sent", short: "Proposal", color: "var(--stage-proposal)" },
  won: { label: "Won", short: "Won", color: "var(--stage-won)" },
  lost: { label: "Lost", short: "Lost", color: "var(--stage-lost)" },
};

/** Hex values for places CSS variables can't reach (map markers, inline SVG). */
export const STAGE_HEX: Record<Stage, string> = {
  prospect: "#A7B6BD",
  contacted: "#8DB8E0",
  qualified: "#E8B65D",
  demo_scheduled: "#B9A3F0",
  proposal_sent: "#74E0BC",
  won: "#4BC79A",
  lost: "#E87878",
};

export const INTERACTION_TYPES = ["walk_in", "call", "text", "email", "meeting", "other"] as const;
export type InteractionType = (typeof INTERACTION_TYPES)[number];
export const INTERACTION_META: Record<InteractionType, { label: string; past: string; glyph: string; color: string }> = {
  walk_in: { label: "Visit", past: "Visited", glyph: "V", color: "var(--primary)" },
  call: { label: "Call", past: "Called", glyph: "C", color: "var(--muted-foreground)" },
  text: { label: "Text", past: "Texted", glyph: "T", color: "var(--stage-contacted)" },
  email: { label: "Email", past: "Emailed", glyph: "E", color: "var(--stage-contacted)" },
  meeting: { label: "Meeting", past: "Met", glyph: "M", color: "var(--stage-demo)" },
  other: { label: "Other", past: "Logged", glyph: "•", color: "var(--muted-foreground)" },
};
/** The five segments of the visit logger (1e), in order. */
export const LOGGER_TYPES: InteractionType[] = ["walk_in", "call", "text", "email", "meeting"];

export const OUTCOMES = ["interested", "qualified", "come_back_later", "owner_unavailable", "not_interested", "other"] as const;
export type Outcome = (typeof OUTCOMES)[number];
export const OUTCOME_LABEL: Record<Outcome, string> = {
  interested: "Interested",
  qualified: "Qualified",
  come_back_later: "Come back later",
  owner_unavailable: "Owner unavailable",
  not_interested: "Not interested",
  other: "Other",
};

export const PRIORITIES = ["low", "medium", "high"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY_LABEL: Record<Priority, string> = { low: "Low", medium: "Medium", high: "High" };
export const priorityLevel = (p: Priority | null | undefined): 0 | 1 | 2 | 3 =>
  p === "high" ? 3 : p === "medium" ? 2 : p === "low" ? 1 : 0;

export const ASSESSMENT_STATUSES = ["not_audited", "unverified", "no_website", "draft", "completed"] as const;
export type AssessmentStatus = (typeof ASSESSMENT_STATUSES)[number];
export const ASSESSMENT_LABEL: Record<AssessmentStatus, string> = {
  not_audited: "Not assessed",
  unverified: "Unverified",
  no_website: "No website",
  draft: "Draft",
  completed: "Assessed",
};

export const TASK_STATUSES = ["pending", "in_progress", "completed", "cancelled"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_TYPES = ["follow_up", "visit", "call", "email", "proposal", "onboarding", "other"] as const;
export type TaskType = (typeof TASK_TYPES)[number];
export const TASK_TYPE_LABEL: Record<TaskType, string> = {
  follow_up: "Follow up",
  visit: "Visit",
  call: "Call",
  email: "Email",
  proposal: "Proposal",
  onboarding: "Onboarding",
  other: "Other",
};

export const PAYMENT_TYPES = ["deposit", "final", "subscription", "other"] as const;
export const PAYMENT_STATUSES = ["pending", "succeeded", "failed", "refunded"] as const;
export const PROPOSAL_STATUSES = ["draft", "sent", "accepted", "rejected", "expired"] as const;
export const CLIENT_STATUSES = ["active", "paused", "churned"] as const;
export const ONBOARDING_STATUSES = ["not_started", "in_progress", "complete"] as const;
export const ONBOARDING_LABEL: Record<(typeof ONBOARDING_STATUSES)[number], string> = {
  not_started: "Not started",
  in_progress: "Onboarding",
  complete: "Onboarded",
};
export const ATTACHMENT_TYPES = ["website_screenshot", "proposal", "contract", "photo", "other"] as const;
