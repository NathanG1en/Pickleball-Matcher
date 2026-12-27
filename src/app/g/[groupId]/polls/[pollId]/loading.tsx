import { Skeleton, SkeletonCard, SkeletonPage } from "@/components/ui/skeleton";

export default function CourtPollLoading() {
  return (
    <SkeletonPage
      label="Loading court poll"
      className="min-h-dvh p-4 sm:p-6 max-w-2xl mx-auto space-y-5 pb-24"
    >
      <Skeleton className="h-11 w-28 rounded-xl" />
      <SkeletonCard className="p-5 space-y-3">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-44" />
      </SkeletonCard>
      <SkeletonCard className="p-5 space-y-3">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-12 w-full rounded-xl" />
      </SkeletonCard>
    </SkeletonPage>
  );
}
