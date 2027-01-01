"use client";

import { useState } from "react";

export function usePlanCompletion(completedChallengeIds: readonly string[]) {
  // Attempts saved in this view (per drill) that haven't been undone.
  const [sessionSaveCounts, setSessionSaveCounts] = useState<Record<string, number>>({});

  const completedSet = new Set([
    ...completedChallengeIds,
    ...Object.keys(sessionSaveCounts).filter((id) => (sessionSaveCounts[id] ?? 0) > 0),
  ]);

  const adjustSessionSaves = (challengeId: string, delta: number) => {
    setSessionSaveCounts((prev) => ({
      ...prev,
      [challengeId]: Math.max(0, (prev[challengeId] ?? 0) + delta),
    }));
  };

  return { sessionSaveCounts, setSessionSaveCounts, completedSet, adjustSessionSaves };
}
