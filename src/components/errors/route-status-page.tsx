import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { RellyMascot, type RellyPose } from "@/components/ui/relly-mascot";

export interface RouteStatusPageProps {
  title: string;
  description: string;
  /** Optional mascot pose rendered above the title. */
  mascotPose?: RellyPose;
  /** Shown as "Try again" when the page can be re-rendered (error boundaries). */
  onRetry?: () => void;
  /** Next.js error digest, matching the server log entry for this error. */
  reference?: string;
  /** Fallback destination link (defaults to home). */
  backHref?: string;
  backLabel?: string;
}

/**
 * Full-page "not found" / "something went wrong" state shared by not-found.tsx,
 * error.tsx and global-error.tsx. Built only from existing primitives.
 */
export function RouteStatusPage({
  title,
  description,
  mascotPose,
  onRetry,
  reference,
  backHref = "/",
  backLabel = "Go home",
}: RouteStatusPageProps) {
  return (
    <main data-fill-screen className="flex flex-1 items-center justify-center p-4 sm:p-6">
      <EmptyState
        titleAs="h1"
        icon={mascotPose ? <RellyMascot pose={mascotPose} size="lg" /> : undefined}
        title={title}
        description={description}
        className="w-full max-w-sm"
        action={
          <div className="flex flex-wrap justify-center gap-3">
            {onRetry && (
              <button type="button" onClick={() => onRetry()} className={buttonVariants({ variant: "primary" })}>
                Try again
              </button>
            )}
            <Link href={backHref} className={buttonVariants({ variant: onRetry ? "secondary" : "primary" })}>
              {backLabel}
            </Link>
          </div>
        }
      >
        {reference && (
          <p className="font-mono text-xs font-bold text-neutral-600">Reference: {reference}</p>
        )}
      </EmptyState>
    </main>
  );
}
