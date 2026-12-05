import { Skeleton, SkeletonCard, SkeletonPage } from "@/components/ui/skeleton";

export default function JoinGroupLoading() {
  return (
    <SkeletonPage
      label="Loading group invite"
      className="min-h-screen p-4 sm:p-6 flex items-center justify-center"
    >
      <SkeletonCard className="w-full max-w-md p-6 sm:p-8 space-y-5">
        <Skeleton className="h-8 w-48 mx-auto" />
        <Skeleton className="h-4 w-64 mx-auto" />
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-12 w-full rounded-xl" />
      </SkeletonCard>
    </SkeletonPage>
  );
}

