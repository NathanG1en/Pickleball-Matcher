import { Skeleton, SkeletonCard, SkeletonPage } from "@/components/ui/skeleton";

export default function SessionLoading() {
  return (
    <SkeletonPage
      label="Loading session"
      className="w-full min-h-screen overflow-x-clip p-4 sm:p-6 lg:p-8 pb-24 md:pb-8 max-w-xl md:max-w-3xl lg:max-w-6xl xl:max-w-7xl mx-auto space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Skeleton className="h-10 w-24 rounded-xl" />
          <div className="space-y-1.5">
            <Skeleton className="h-7 w-44 sm:w-56" />
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-10 w-24 rounded-xl" />
          <Skeleton className="h-10 w-10 rounded-xl" />
        </div>
      </div>

      <div className="flex gap-2 overflow-hidden">
        <Skeleton className="h-10 w-28 rounded-xl shrink-0" />
        <Skeleton className="h-10 w-28 rounded-xl shrink-0" />
        <Skeleton className="h-10 w-28 rounded-xl shrink-0" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[0, 1].map((idx) => (
          <SkeletonCard key={idx} className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <Skeleton className="h-6 w-24 rounded-lg" />
              <Skeleton className="h-6 w-20 rounded-lg" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl border-2 border-black/15 space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-10 w-full rounded-lg" />
              </div>
              <div className="p-3 rounded-xl border-2 border-black/15 space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-10 w-full rounded-lg" />
              </div>
            </div>
          </SkeletonCard>
        ))}
      </div>
    </SkeletonPage>
  );
}

