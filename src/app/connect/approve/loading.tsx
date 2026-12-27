import { Skeleton, SkeletonCard, SkeletonPage } from "@/components/ui/skeleton";

export default function ConnectApproveLoading() {
  return (
    <SkeletonPage
      label="Loading app connection"
      className="min-h-dvh p-4 sm:p-6 max-w-lg mx-auto flex flex-col justify-center space-y-5"
    >
      <SkeletonCard className="p-6 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-12 w-full rounded-xl" />
      </SkeletonCard>
    </SkeletonPage>
  );
}
