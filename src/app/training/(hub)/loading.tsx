import { Skeleton, SkeletonCard, SkeletonPage } from "@/components/ui/skeleton";

export default function TrainingLoading() {
  return (
    <SkeletonPage
      label="Loading training hub"
      className="min-h-dvh p-4 pt-8 sm:p-6 sm:pt-8 md:pt-6 w-full max-w-4xl mx-auto space-y-4 sm:space-y-5 pb-28 sm:pb-24 md:pb-12"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-10 sm:h-12 w-48" />
          <Skeleton className="h-4 w-60" />
        </div>
        <Skeleton className="h-10 w-28 rounded-xl" />
      </div>

      <SkeletonCard className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-7 w-24 rounded-lg" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[0, 1, 2, 3].map((idx) => (
            <Skeleton key={idx} className="h-16 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-3 w-full rounded-full" />
      </SkeletonCard>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-8 w-24 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <SkeletonCard key={idx} className="p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <Skeleton className="h-5 w-24 rounded-lg" />
                <Skeleton className="h-5 w-16 rounded-lg" />
              </div>
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </SkeletonCard>
          ))}
        </div>
      </div>
    </SkeletonPage>
  );
}

