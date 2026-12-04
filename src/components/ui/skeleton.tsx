import type { ReactNode } from "react";

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`neo-skeleton rounded-lg ${className}`} />;
}

export function SkeletonCard({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`bg-[#FFFDF7] border-[3px] border-black rounded-2xl ${className}`}
    >
      {children}
    </div>
  );
}

export function SkeletonPage({
  children,
  className = "",
  label = "Loading page",
}: {
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <main aria-busy="true" className={className}>
      <div role="status" aria-live="polite" className="sr-only">
        {label}
      </div>
      {children}
    </main>
  );
}

export function ProfilePageSkeleton() {
  return (
    <SkeletonPage
      label="Loading player profile"
      className="min-h-screen p-4 sm:p-6 lg:p-8 pb-24"
    >
      <section className="mx-auto max-w-2xl lg:max-w-6xl xl:max-w-7xl space-y-5">
        <SkeletonCard className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <Skeleton className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl shrink-0" />
              <div className="space-y-2.5">
                <Skeleton className="h-7 w-44 sm:w-56" />
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-36" />
              </div>
            </div>
            <Skeleton className="h-10 w-28 rounded-xl" />
          </div>
          <div className="grid grid-cols-3 divide-x-2 divide-black/15 pt-4 border-t-2 border-black/10">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="px-3 flex flex-col items-center gap-2">
                <Skeleton className="h-7 w-14" />
                <Skeleton className="h-3.5 w-16" />
              </div>
            ))}
          </div>
        </SkeletonCard>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-5">
            <SkeletonCard className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <Skeleton className="h-6 w-40" />
                <Skeleton className="h-7 w-24 rounded-xl" />
              </div>
              <Skeleton className="h-48 w-full rounded-xl" />
            </SkeletonCard>
            <SkeletonCard className="p-5 space-y-3">
              <Skeleton className="h-6 w-36" />
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between py-2.5 border-b border-black/10 last:border-b-0"
                >
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3.5 w-24" />
                  </div>
                  <Skeleton className="h-6 w-16 rounded-lg" />
                </div>
              ))}
            </SkeletonCard>
          </div>

          <div className="lg:col-span-5 space-y-5">
            <SkeletonCard className="p-5 space-y-3">
              <Skeleton className="h-6 w-32" />
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl border-2 border-black/15 space-y-2"
                >
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-3.5 w-24" />
                </div>
              ))}
            </SkeletonCard>
          </div>
        </div>
      </section>
    </SkeletonPage>
  );
}

export function FormPageSkeleton({
  label = "Loading form",
  maxWidthClass = "max-w-2xl",
}: {
  label?: string;
  maxWidthClass?: string;
}) {
  return (
    <SkeletonPage
      label={label}
      className="min-h-screen p-4 sm:p-6 w-full pb-24"
    >
      <div className={`mx-auto ${maxWidthClass} space-y-5`}>
        <Skeleton className="h-9 w-28 rounded-xl" />
        <SkeletonCard className="p-5 sm:p-6 space-y-5">
          <div className="space-y-2">
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>
          <div className="space-y-4">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="space-y-2">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-11 w-full rounded-xl" />
              </div>
            ))}
          </div>
          <Skeleton className="h-12 w-full rounded-xl" />
        </SkeletonCard>
      </div>
    </SkeletonPage>
  );
}

