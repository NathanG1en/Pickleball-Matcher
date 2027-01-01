"use client";

import { useEffect, useState, type Dispatch } from "react";
import { readScoreDrafts, scoreDraftsKey, writeScoreDrafts } from "@/lib/rounds/score-drafts";
import type { LiveSessionEvent } from "@/lib/rounds/live-session-reducer";
import type { StartedRoundRecord } from "@/lib/domain/types";

/**
 * Typed-but-unsaved scores survive a reload of this tab (a phone locking courtside): an
 * organizer's drafts for the round in progress are restored once after hydration and saved
 * whenever they change.
 */
export function usePersistedScoreDrafts({
  enabled,
  isHydrated,
  latestStarted,
  drafts,
  dispatch,
}: {
  enabled: boolean;
  isHydrated: boolean;
  latestStarted: StartedRoundRecord | undefined;
  drafts: Readonly<Record<string, { team1: string; team2: string }>>;
  dispatch: Dispatch<LiveSessionEvent>;
}) {
  const storageKey = enabled && latestStarted ? scoreDraftsKey(latestStarted.round.id) : null;
  const [restoredFor, setRestoredFor] = useState<string | null>(null);
  if (isHydrated && storageKey && restoredFor !== storageKey && latestStarted) {
    setRestoredFor(storageKey);
    const pendingIds = new Set(latestStarted.matches.filter((m) => m.status === "pending").map((m) => m.id));
    const restored = readScoreDrafts(storageKey, pendingIds);
    if (restored) dispatch({ type: "draftsRestored", drafts: restored });
  }
  useEffect(() => {
    if (storageKey && restoredFor === storageKey) {
      writeScoreDrafts(storageKey, drafts);
    }
  }, [storageKey, restoredFor, drafts]);
}
