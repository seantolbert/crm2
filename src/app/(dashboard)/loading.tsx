import { Screen } from "@/components/layout/screen";
import { Skeleton, SkeletonRow } from "@/components/ui/skeleton";

/** Route-level loading state built from the 1a skeleton. */
export default function Loading() {
  return (
    <Screen>
      <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-7 w-56" />
        <div className="grid grid-cols-2 gap-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[86px] rounded-lg" />
          ))}
        </div>
        {[0, 1, 2, 3].map((i) => (
          <SkeletonRow key={i} />
        ))}
      </div>
    </Screen>
  );
}
