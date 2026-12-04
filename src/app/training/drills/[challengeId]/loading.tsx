import { Skeleton, SkeletonCard, SkeletonPage } from "@/components/ui/skeleton";

export default function DrillDetailLoading() {
  return (
    <SkeletonPage
      label="Loading drill details"
      className="min-h-screen p-4 sm:p-6 w-full max-w-2xl mx-auto space-y-6 pb-28 sm:pb-24 md:pb-12"
    >
      <Skeleton className="h-8 w-28 rounded-xl" />

      <SkeletonCard className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-6 w-24 rounded-lg" />
          <Skeleton className="h-6 w-20 rounded-lg" />
        </div>
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <div className="flex flex-wrap gap-2 pt-2">
          <Skeleton className="h-8 w-24 rounded-xl" />
          <Skeleton className="h-8 w-28 rounded-xl" />
          <Skeleton className="h-8 w-20 rounded-xl" />
        </div>
      </SkeletonCard>

      <SkeletonCard className="p-5 sm:p-6 space-y-4">
        <Skeleton className="h-6 w-36" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-12 w-full rounded-xl" />
      </SkeletonCard>
    </SkeletonPage>
  );
}

