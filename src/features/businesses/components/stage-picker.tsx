"use client";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { StagePill } from "@/components/shared/stage-pill";
import { Spinner } from "@/components/ui/spinner";
import { STAGE_META, STAGES, type Stage } from "@/config/domain";
import { setBusinessStage } from "../actions";

/**
 * The 1d stage pill with chevron. A transparent native <select> sits over the pill, so the
 * phone's own picker opens and keyboard/screen-reader use comes for free.
 */
export function StagePicker({ businessId, stage }: { businessId: string; stage: Stage }) {
  const [pending, start] = useTransition();
  const [shown, setShown] = useOptimistic(stage);
  return (
    <span className="relative inline-flex items-center gap-1.5">
      <StagePill stage={shown} withChevron />
      {pending ? <Spinner tone="light" /> : null}
      <select
        aria-label="Pipeline stage"
        value={shown}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value as Stage;
          start(async () => {
            setShown(next);
            const res = await setBusinessStage({ businessId, stage: next });
            if (!res.ok) toast.error(res.error);
            else toast.success(`Stage → ${STAGE_META[next].label}`);
          });
        }}
        className="absolute inset-0 cursor-pointer appearance-none opacity-0"
      >
        {STAGES.map((s) => (
          <option key={s} value={s}>
            {STAGE_META[s].label}
          </option>
        ))}
      </select>
    </span>
  );
}
