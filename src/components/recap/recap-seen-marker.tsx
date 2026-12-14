"use client";

import { useEffect, useRef } from "react";
import { updateUiPreferencesAction } from "@/app/actions/player-account";

/**
 * Records that the signed-in player has opened their recap for `year`.
 * Runs only on client mount so Next.js route prefetching never marks a recap as seen.
 */
export function RecapSeenMarker({
  year,
  alreadySeen,
}: {
  readonly year: number;
  readonly alreadySeen: boolean;
}) {
  const sentRef = useRef(alreadySeen);

  useEffect(() => {
    if (sentRef.current) return;
    sentRef.current = true;
    void updateUiPreferencesAction({ markRecapYearSeen: year }).catch(() => {
      // Ignore transient errors; the next visit will retry.
    });
  }, [year]);

  return null;
}
