import { Skeleton, SkeletonCard, SkeletonPage } from "@/components/ui/skeleton";

export default function TournamentDetailLoading() {
  return (
    <SkeletonPage
      label="Loading tournament"
      className="min-h-screen p-4 sm:p-6 max-w-4xl mx-auto space-y-6 pb-24"
    >
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-9 w-28 rounded-xl" />
        <Skeleton className="h-9 w-24 rounded-xl" />
      </div>

      <SkeletonCard className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-8 w-52" />
          <Skeleton className="h-7 w-20 rounded-lg" />
        </div>
        <Skeleton className="h-4 w-44" />
      </SkeletonCard>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[0, 1, 2, 3].map((idx) => (
          <SkeletonCard key={idx} className="p-4 space-y-3">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </SkeletonCard>
        ))}
      </div>
    </SkeletonPage>
  );
}

