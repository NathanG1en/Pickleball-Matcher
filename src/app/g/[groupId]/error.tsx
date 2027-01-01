"use client";

import { useEffect } from "react";
import { useParams } from "next/navigation";
import { RouteStatusPage } from "@/components/errors/route-status-page";

/**
 * Group-scoped error boundary (#333): offers "Try again" and "Back to group"
 * instead of forcing the player all the way back to the home screen.
 */
export default function GroupRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const params = useParams<{ groupId?: string }>();
  const groupId = typeof params?.groupId === "string" ? params.groupId : null;

  useEffect(() => {
    console.error("[client] Group page failed to render:", error);
  }, [error]);

  return (
    <RouteStatusPage
      mascotPose="sad"
      title="Something went wrong"
      description="This group page couldn't load. Try again or return to the group."
      onRetry={reset}
      reference={error.digest}
      backHref={groupId ? `/g/${groupId}` : "/"}
      backLabel={groupId ? "Back to group" : "Go home"}
    />
  );
}
