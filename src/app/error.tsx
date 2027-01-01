"use client"; // Error boundaries must be Client Components.

import { useEffect } from "react";
import { RouteStatusPage } from "@/components/errors/route-status-page";

/**
 * Catches errors thrown while rendering any page below the root layout, so the
 * navigation stays usable. `retry()` re-fetches and re-renders the failed segment.
 */
export default function RouteError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error("[client] Page failed to render:", error);
  }, [error]);

  return (
    <RouteStatusPage
      mascotPose="sad"
      title="Something went wrong"
      description="This page couldn't load. Try again, or head back home."
      onRetry={retry}
      reference={error.digest}
    />
  );
}
