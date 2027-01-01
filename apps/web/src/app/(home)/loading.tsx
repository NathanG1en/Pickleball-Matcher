import { Skeleton, SkeletonCard, SkeletonPage } from "@/components/ui/skeleton";

export default function HomeLoading() {
  return (
    <SkeletonPage
      label="Loading home page"
      className="min-h-full px-4 py-6 sm:py-8 max-w-4xl mx-auto space-y-6 sm:space-y-8"
    >
      <div className="space-y-3 text-center pt-2">
        <Skeleton className="h-11 sm:h-14 w-72 sm:w-96 mx-auto rounded-xl" />
        <Skeleton className="h-4 w-56 sm:w-72 mx-auto" />
      </div>

      <div className="flex items-center justify-center gap-3 py-1 w-full max-w-xs sm:max-w-lg lg:max-w-xl mx-auto">
        <Skeleton className="h-12 flex-1 rounded-xl" />
        <Skeleton className="h-12 flex-1 rounded-xl" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[0, 1, 2].map((idx) => (
          <SkeletonCard key={idx} className="p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-6 w-14 rounded-lg" />
            </div>
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-9 w-full rounded-xl" />
          </SkeletonCard>
        ))}
      </div>
    </SkeletonPage>
  );
}

