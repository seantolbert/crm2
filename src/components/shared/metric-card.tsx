import { cn } from "@/lib/utils/cn";

/** Metric card (1a/1b): label, big tabular number, optional footnote or progress bar. */
export function MetricCard({
  label,
  value,
  suffix,
  foot,
  progress,
  accent,
  className,
}: {
  label: string;
  value: React.ReactNode;
  suffix?: React.ReactNode;
  foot?: React.ReactNode;
  progress?: number;
  accent?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1 rounded-lg border border-border bg-card px-3.5 py-3", className)}>
      <div className="text-label font-medium text-muted-foreground">{label}</div>
      <div className={cn("text-metric font-semibold tnum", accent && "text-primary")}>
        {value}
        {suffix ? <span className="font-medium text-subtle">{suffix}</span> : null}
      </div>
      {progress != null ? (
        <div className="mt-1 h-[3px] rounded-[2px] bg-elevated" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-[2px] bg-primary" style={{ width: `${Math.min(100, Math.max(0, progress * 100))}%` }} />
        </div>
      ) : null}
      {foot ? <div className="text-label text-subtle">{foot}</div> : null}
    </div>
  );
}
