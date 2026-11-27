"use client";
import { CalendarDays, Check } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { StageDot } from "@/components/shared/stage-pill";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { NativeSelect } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { INTERACTION_META, LOGGER_TYPES, OUTCOME_LABEL, STAGE_META, STAGES, type InteractionType, type Outcome, type Stage } from "@/config/domain";
import { cn } from "@/lib/utils/cn";
import { clock } from "@/lib/utils/dates";
import { logInteraction, undoInteraction } from "../actions";
import { followUpInstant, loggerVerb, matchPreset, presetDay, suggestFollowUp, suggestStage, type FollowUpPreset } from "../logic";

/** The 1e outcome grid: four tiles, then "Not interested" full width. */
const GRID_OUTCOMES: Outcome[] = ["interested", "qualified", "come_back_later", "owner_unavailable"];
const PRESETS: { value: FollowUpPreset; label: string }[] = [
  { value: "tomorrow", label: "Tomorrow" },
  { value: "2d", label: "2 days" },
  { value: "1w", label: "1 week" },
  { value: "none", label: "None" },
];

type Draft = {
  type: InteractionType;
  outcome: Outcome | null;
  notes: string;
  stage: Stage;
  stageTouched: boolean;
  followUp: string; // YYYY-MM-DD in the user's zone, "" = none
  followUpTouched: boolean;
  requestId: string;
};

function freshDraft(stage: Stage, tz: string): Draft {
  return {
    type: "walk_in",
    outcome: null,
    notes: "",
    stage: suggestStage(stage, null),
    stageTouched: false,
    followUp: presetDay(suggestFollowUp(null), tz),
    followUpTouched: false,
    requestId: crypto.randomUUID(),
  };
}

/**
 * Quick visit logger (1e). Bottom sheet; every control sits in the lower two thirds.
 * Stage and follow-up follow the outcome until the rep touches them. Saving is one RPC,
 * idempotent per open of the sheet, with a 10-minute Undo in the toast.
 */
export function VisitLogger({
  open,
  onOpenChange,
  businessId,
  businessName,
  stage,
  tz,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  businessId: string;
  businessName: string;
  stage: Stage;
  tz: string;
}) {
  const [draft, setDraft] = useState(() => freshDraft(stage, tz));
  const [openedAt, setOpenedAt] = useState(() => new Date());
  const [pending, start] = useTransition();

  // Reset on every open so each session gets a new request id and current suggestions.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDraft(freshDraft(stage, tz));
      setOpenedAt(new Date());
    }
  }

  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const chooseOutcome = (o: Outcome) =>
    setDraft((d) => {
      const outcome = d.outcome === o ? null : o;
      return {
        ...d,
        outcome,
        stage: d.stageTouched ? d.stage : suggestStage(stage, outcome),
        followUp: d.followUpTouched ? d.followUp : presetDay(suggestFollowUp(outcome), tz),
      };
    });

  const verb = loggerVerb(draft.type);
  const activePreset = matchPreset(draft.followUp, tz);

  function save() {
    if (pending) return;
    start(async () => {
      const res = await logInteraction({
        business_id: businessId,
        interaction_type: draft.type,
        outcome: draft.outcome,
        notes: draft.notes,
        stage: draft.stage !== stage ? draft.stage : null,
        follow_up_at: followUpInstant(draft.followUp, tz),
        client_request_id: draft.requestId,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      onOpenChange(false);
      const { interactionId, undoable } = res.data;
      toast.success(`${verb[0]!.toUpperCase()}${verb.slice(1)} logged · ${businessName}`, {
        action: undoable
          ? {
              label: "Undo",
              onClick: () =>
                void undoInteraction(interactionId).then((r) => (r.ok ? toast.success("Removed") : toast.error(r.error))),
            }
          : undefined,
      });
    });
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !pending && onOpenChange(o)} title={`Log ${verb}`} description={`Log a ${verb} for ${businessName}`}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            save();
          }
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="flex min-h-0 flex-1 flex-col gap-[18px] overflow-y-auto px-5 pt-3 pb-4">
          <div className="flex items-start justify-between">
            <div className="flex flex-col gap-[3px]">
              <h2 className="text-sheet font-semibold tracking-[-0.015em]">Log {verb}</h2>
              <p className="text-[13px] text-muted-foreground">
                {businessName} · now, {clock(openedAt, tz)}
                {draft.type === "walk_in" ? " · on site" : ""}
              </p>
            </div>
            <button type="button" onClick={() => onOpenChange(false)} disabled={pending} className="pt-0.5 text-[15px] text-muted-foreground hover:text-foreground">
              Cancel
            </button>
          </div>

          <Segmented
            label="Interaction type"
            value={draft.type}
            onChange={(type) => set({ type })}
            options={LOGGER_TYPES.map((t) => ({ value: t, label: INTERACTION_META[t].label }))}
          />

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-label font-medium text-muted-foreground">Outcome</legend>
            <div className="grid grid-cols-2 gap-2">
              {[...GRID_OUTCOMES, "not_interested" as const].map((o) => {
                const selected = draft.outcome === o;
                const wide = o === "not_interested";
                return (
                  <button
                    key={o}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => chooseOutcome(o)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-3.5 text-left text-[15px] transition-colors",
                      wide ? "col-span-2 h-12" : "h-14",
                      selected
                        ? "border-[1.5px] border-primary bg-primary/10 font-semibold text-foreground"
                        : wide
                          ? "border border-border font-medium text-muted-foreground hover:bg-elevated"
                          : "border border-border bg-elevated font-medium hover:bg-[#2a3c46]",
                    )}
                  >
                    {selected ? (
                      <span className="flex size-5 flex-none items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <Check className="size-3" strokeWidth={3} aria-hidden />
                      </span>
                    ) : null}
                    {OUTCOME_LABEL[o]}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="flex flex-col gap-2">
            <label htmlFor="visit-notes" className="text-label font-medium text-muted-foreground">
              Notes
            </label>
            <Textarea
              id="visit-notes"
              value={draft.notes}
              maxLength={10000}
              onChange={(e) => set({ notes: e.target.value })}
              placeholder="Who you talked to, what they need, what's next"
              className="bg-background"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-2">
              <label htmlFor="visit-stage" className="text-label font-medium text-muted-foreground">
                Stage
              </label>
              <NativeSelect
                id="visit-stage"
                value={draft.stage}
                onChange={(e) => set({ stage: e.target.value as Stage, stageTouched: true })}
                leading={<StageDot stage={draft.stage} />}
              >
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {STAGE_META[s].label}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="visit-follow-up" className="text-label font-medium text-muted-foreground">
                Follow up
              </label>
              <span className="relative flex items-center">
                <input
                  id="visit-follow-up"
                  type="date"
                  value={draft.followUp}
                  onChange={(e) => set({ followUp: e.target.value, followUpTouched: true })}
                  className="h-11 w-full appearance-none rounded-md border border-border bg-elevated pr-9 pl-3 text-body font-medium text-foreground outline-none focus-visible:border-primary [&::-webkit-calendar-picker-indicator]:opacity-0"
                />
                <CalendarDays aria-hidden className="pointer-events-none absolute right-3 size-[15px] text-subtle" strokeWidth={1.75} />
              </span>
            </div>
          </div>

          <div role="group" aria-label="Follow-up presets" className="-mt-2 flex gap-1.5">
            {PRESETS.map((p) => (
              <Chip key={p.value} size="sm" selected={activePreset === p.value} onClick={() => set({ followUp: presetDay(p.value, tz), followUpTouched: true })}>
                {p.label}
              </Chip>
            ))}
          </div>
        </div>

        <div className="flex-none border-t border-divider px-5 pt-3" style={{ paddingBottom: "calc(var(--safe-bottom) + 16px)" }}>
          <Button type="submit" variant="primary" size="xl" pending={pending} pendingLabel="Saving" className="w-full">
            Save {verb}
            <span aria-hidden className="hidden font-mono text-[12px] font-medium opacity-60 lg:inline">
              ⌘↵
            </span>
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
