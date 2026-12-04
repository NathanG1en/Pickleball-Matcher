import { Skeleton, SkeletonCard, SkeletonPage } from "@/components/ui/skeleton";

export default function SetupGroupLoading() {
  return (
    <SkeletonPage
      label="Loading group setup"
      className="min-h-screen p-4 sm:p-6 flex items-center justify-center"
    >
      <SkeletonCard className="w-full max-w-md rounded-3xl p-6 sm:p-8 space-y-5">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-4 w-64" />
        <div className="space-y-3">
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-11 w-full rounded-xl" />
        </div>
        <Skeleton className="h-12 w-full rounded-xl" />
      </SkeletonCard>
    </SkeletonPage>
  );
}

