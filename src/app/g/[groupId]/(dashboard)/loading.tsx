import { Skeleton, SkeletonCard, SkeletonPage } from "@/components/ui/skeleton";

export default function GroupDashboardLoading() {
  return (
    <SkeletonPage
      label="Loading group dashboard"
      className="min-h-screen p-4 sm:p-6 lg:p-8 max-w-xl md:max-w-2xl lg:max-w-[1200px] mx-auto space-y-4 sm:space-y-6 pb-24 min-w-0 w-full"
    >
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-9 w-28 rounded-xl" />
        <Skeleton className="h-9 w-24 rounded-xl" />
      </div>

      <div className="space-y-4 sm:space-y-6 lg:grid lg:grid-cols-[360px_minmax(0,1fr)] lg:gap-6 lg:items-start lg:space-y-0">
        <div className="space-y-4">
          <SkeletonCard className="p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2">
                <Skeleton className="h-8 w-44" />
                <Skeleton className="h-4 w-28" />
              </div>
              <Skeleton className="h-7 w-16 rounded-lg" />
            </div>
            <div className="grid grid-cols-4 gap-3 pt-2">
              {[0, 1, 2, 3].map((idx) => (
                <Skeleton key={idx} className="h-12 rounded-xl" />
              ))}
            </div>
            <Skeleton className="h-11 w-full rounded-xl" />
          </SkeletonCard>

          <SkeletonCard className="p-5 space-y-3">
            <Skeleton className="h-6 w-32" />
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="flex items-center justify-between py-1.5">
                <div className="flex items-center gap-2.5">
                  <Skeleton className="w-8 h-8 rounded-lg" />
                  <Skeleton className="h-4 w-28" />
                </div>
                <Skeleton className="h-5 w-12 rounded-lg" />
              </div>
            ))}
          </SkeletonCard>
        </div>

        <div className="space-y-4">
          <SkeletonCard className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <Skeleton className="h-6 w-36" />
              <Skeleton className="h-9 w-28 rounded-xl" />
            </div>
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl border-2 border-black/15 flex items-center justify-between gap-3"
              >
                <div className="space-y-2">
                  <Skeleton className="h-5 w-40" />
                  <Skeleton className="h-3.5 w-28" />
                </div>
                <Skeleton className="h-8 w-20 rounded-xl" />
              </div>
            ))}
          </SkeletonCard>
        </div>
      </div>
    </SkeletonPage>
  );
}

