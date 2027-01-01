import { Skeleton, SkeletonCard, SkeletonPage } from "@/components/ui/skeleton";

export default function GroupsLoading() {
  return (
    <SkeletonPage
      label="Loading your groups"
      className="min-h-dvh p-4 pt-8 sm:p-6 sm:pt-8 md:pt-6 lg:p-8 pb-24"
    >
      <section className="mx-auto max-w-xl md:max-w-3xl lg:max-w-5xl xl:max-w-6xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-10 sm:h-12 w-44" />
            <Skeleton className="h-4 w-56" />
          </div>
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-11 w-32 rounded-xl" />
            <Skeleton className="h-11 w-28 rounded-xl" />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <SkeletonCard key={idx} className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2">
                  <Skeleton className="h-6 w-36" />
                  <Skeleton className="h-4 w-24" />
                </div>
                <Skeleton className="h-6 w-16 rounded-lg" />
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t-2 border-black/10">
                <Skeleton className="h-10 rounded-xl" />
                <Skeleton className="h-10 rounded-xl" />
                <Skeleton className="h-10 rounded-xl" />
              </div>
            </SkeletonCard>
          ))}
        </div>
      </section>
    </SkeletonPage>
  );
}

