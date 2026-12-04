import { Skeleton, SkeletonCard, SkeletonPage } from "@/components/ui/skeleton";

export default function GroupPlayersLoading() {
  return (
    <SkeletonPage
      label="Loading group roster"
      className="min-h-screen w-full min-w-0 p-4 sm:p-6 lg:p-8 max-w-xl md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto space-y-6 pb-24"
    >
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-11 w-32 rounded-xl" />
        <Skeleton className="h-11 w-28 rounded-xl" />
      </div>

      <div className="space-y-2">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-4 w-56" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {[0, 1, 2, 3, 4, 5].map((idx) => (
          <SkeletonCard key={idx} className="p-4 flex items-center gap-3.5">
            <Skeleton className="w-11 h-11 rounded-xl shrink-0" />
            <div className="flex-1 min-w-0 space-y-2">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-3.5 w-20" />
            </div>
            <Skeleton className="h-7 w-14 rounded-lg shrink-0" />
          </SkeletonCard>
        ))}
      </div>
    </SkeletonPage>
  );
}

