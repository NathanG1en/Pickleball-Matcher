import { Skeleton, SkeletonCard, SkeletonPage } from "@/components/ui/skeleton";

export default function RecapLoading() {
  return (
    <SkeletonPage
      label="Loading recap"
      className="min-h-dvh p-4 sm:p-6 max-w-xl mx-auto space-y-5 pb-24"
    >
      <Skeleton className="h-11 w-28 rounded-xl" />
      <SkeletonCard className="p-6 space-y-4">
        <Skeleton className="h-6 w-32 rounded-full" />
        <Skeleton className="h-10 w-3/4" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-48 w-full rounded-2xl" />
      </SkeletonCard>
    </SkeletonPage>
  );
}
