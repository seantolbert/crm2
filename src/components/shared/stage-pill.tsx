import { ChevronDown } from "lucide-react";
import { STAGE_META, type Stage } from "@/config/domain";
import { cn } from "@/lib/utils/cn";

/** Pipeline stage pill (1a): dot + label on a 13% tint of the stage color. */
export function StagePill({
  stage,
  size = "md",
  withChevron,
  className,
}: {
  stage: Stage;
  size?: "md" | "sm";
  withChevron?: boolean;
  className?: string;
}) {
  const meta = STAGE_META[stage];
  return (
    <span
      className={cn(
        "inline-flex flex-none items-center font-medium",
        size === "md" ? "gap-1.5 rounded-xs py-[3px] pr-[9px] pl-[7px] text-label" : "gap-[5px] rounded-xs py-px pr-[7px] pl-1.5 text-label",
        className,
      )}
      style={{ color: meta.color, background: `color-mix(in srgb, ${meta.color} 13%, transparent)` }}
    >
      <span className={cn("rounded-full", size === "md" ? "size-1.5" : "size-[5px]")} style={{ background: meta.color }} />
      {meta.label}
      {withChevron ? <ChevronDown aria-hidden className="size-3" strokeWidth={2} /> : null}
    </span>
  );
}

export function StageDot({ stage, size = 7 }: { stage: Stage; size?: number }) {
  return <span aria-hidden className="inline-block flex-none rounded-full" style={{ width: size, height: size, background: STAGE_META[stage].color }} />;
}
