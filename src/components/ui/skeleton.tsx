import { cn } from "@/lib/utils/cn";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded bg-elevated", className)} />;
}

/** 1a skeleton row: icon square + two bars. */
export function SkeletonRow() {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border p-3">
      <Skeleton className="size-9 rounded-sm" />
      <div className="flex flex-1 flex-col gap-[7px]">
        <Skeleton className="h-2.5 w-[62%]" />
        <div className="h-2 w-[40%] animate-pulse rounded bg-skeleton-dim" />
      </div>
    </div>
  );
}
