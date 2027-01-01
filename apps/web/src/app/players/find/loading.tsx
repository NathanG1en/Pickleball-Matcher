import { Skeleton, SkeletonCard, SkeletonPage } from "@/components/ui/skeleton";

export default function FindPlayersLoading() {
  return (
    <SkeletonPage
      label="Loading players directory"
      className="min-h-dvh p-4 pt-8 sm:p-6 sm:pt-8 md:pt-6 lg:p-8 pb-24"
    >
      <section className="mx-auto max-w-xl md:max-w-3xl lg:max-w-5xl xl:max-w-6xl space-y-4">
        <div className="space-y-2">
          <Skeleton className="h-10 sm:h-12 w-48" />
          <Skeleton className="h-4 w-64" />
        </div>

        <Skeleton className="h-12 w-full rounded-xl" />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <SkeletonCard key={idx} className="p-4 flex items-center gap-3.5">
              <Skeleton className="w-12 h-12 rounded-xl shrink-0" />
              <div className="flex-1 min-w-0 space-y-2">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-3.5 w-24" />
              </div>
              <Skeleton className="h-8 w-14 rounded-lg shrink-0" />
            </SkeletonCard>
          ))}
        </div>
      </section>
    </SkeletonPage>
  );
}

