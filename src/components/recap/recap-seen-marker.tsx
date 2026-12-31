"use client";

import { useEffect, useRef } from "react";
import { updateUiPreferencesAction } from "@/app/actions/player-account";

/**
 * Records that the signed-in player has opened their recap for `year`.
 * Runs only on client mount so Next.js route prefetching never marks a recap as seen.
 */
export function RecapSeenMarker({
  year,
  alreadyOpened,
}: {
  readonly year: number;
  readonly alreadyOpened: boolean;
}) {
  const sentRef = useRef(alreadyOpened);

  useEffect(() => {
    if (sentRef.current) return;
    sentRef.current = true;
    void updateUiPreferencesAction({ markRecapYearOpened: year }).catch(() => {
      // Ignore transient errors; the next visit will retry.
    });
  }, [year]);

  return null;
}
