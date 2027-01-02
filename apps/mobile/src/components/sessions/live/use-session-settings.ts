import { useMemo, useState } from "react";

import { getCourtRebalanceChoices } from "@relly/core/matchmaking/court-rebalance";
import {
  addCourt,
  courtCapacity,
  isCourtChoiceCurrent,
  removeCourt,
  resizeCourt,
  sessionCourtSizes,
  type CourtSetup,
  type CourtSize,
} from "@relly/core/sessions/court-config";
import { useAuth } from "@/lib/auth-context";
import { presentPlayerIds, type LiveSnapshot } from "@/lib/live-session";
import type { SessionWrites } from "./use-session-writes";

export type SettingsTab = "attendance" | "courts" | "partners" | "prefs";

/**
 * The live session's settings: who is here and the courts. A court change saves at once unless it
 * needs more players than are here; that one stays on the phone until it fits.
 */
export function useSessionSettings(
  snapshot: LiveSnapshot,
  writes: SessionWrites,
  returnToSetup: { readonly allowed: boolean; readonly run: () => Promise<boolean> },
) {
  const { api } = useAuth();
  const { session, startedRounds } = snapshot;
  const { groupId, id: sessionId } = session;
  const presentCount = presentPlayerIds(snapshot).length;

  const [tab, setTab] = useState<SettingsTab>("attendance");
  const [isOpen, setIsOpen] = useState(false);
  const [unsavedSetup, setUnsavedSetup] = useState<CourtSetup | null>(null);
  const [suggestPresets, setSuggestPresets] = useState(false);
  const [returnOnClose, setReturnOnClose] = useState(false);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  const savedSetup = useMemo<CourtSetup>(
    () => ({ courts: session.courtCount, sizes: sessionCourtSizes(session) }),
    [session],
  );
  const setup = unsavedSetup ?? savedSetup;
  const capacity = courtCapacity(setup);
  const overBy = capacity - presentCount;
  const overKey = overBy > 0 ? `${presentCount}:${capacity}` : null;
  const choices = useMemo(
    () => getCourtRebalanceChoices(presentCount, Math.max(1, session.courtCount), 6),
    [presentCount, session.courtCount],
  );
  const needsFewerCourts = overBy > 0 && choices.length > 0;

  const saveCourts = async (next: CourtSetup) => {
    setUnsavedSetup(next);
    if (courtCapacity(next) > presentCount) return false;
    const saved = await writes.run(
      () => api.sessions.updateCourts(groupId, sessionId, next.sizes.slice(0, next.courts)),
      "Failed to update court configuration.",
    );
    setUnsavedSetup(null);
    return saved;
  };

  const applyCourts = async (next: CourtSetup) => {
    setDismissedKey(null);
    if (await saveCourts(next)) setSuggestPresets(false);
  };

  return {
    isOpen,
    tab,
    setTab,
    open: (next: SettingsTab = "attendance") => {
      setTab(next);
      setUnsavedSetup(null);
      setIsOpen(true);
    },
    close: () => {
      setIsOpen(false);
      if (returnOnClose && returnToSetup.allowed) void returnToSetup.run();
      setReturnOnClose(false);
    },

    presentCount,
    setup,
    capacity,
    overBy,
    choices,
    isChoiceCurrent: (choice: (typeof choices)[number]) => isCourtChoiceCurrent(choice, setup),
    showPresets: needsFewerCourts || (suggestPresets && choices.some((choice) => !isCourtChoiceCurrent(choice, setup))),
    hidePresets: () => setSuggestPresets(false),
    applyCourts,
    removeCourt: () => {
      const next = removeCourt(setup);
      if (next) void saveCourts(next);
    },
    addCourt: () => {
      const next = addCourt(setup, presentCount);
      if (next) void saveCourts(next);
    },
    resizeCourt: (index: number, size: CourtSize) => void saveCourts(resizeCourt(setup, index, size)),

    needsFewerCourts,
    isCourtSheetOpen: needsFewerCourts && dismissedKey !== overKey && !isOpen,
    dismissCourtSheet: () => setDismissedKey(overKey),
    openCourtSheet: () => setDismissedKey(null),

    setPresent: (playerId: string, present: boolean) =>
      void writes
        .run(() => api.sessions.changeAttendance(groupId, sessionId, { playerId, present }), "Failed to update attendance.")
        .then((saved) => {
          if (!saved) return;
          const latest = startedRounds.at(-1);
          const isPlaying = latest?.matchPlayers.some((player) => player.playerId === playerId) ?? false;
          setSuggestPresets(true);
          if (present && !isPlaying && returnToSetup.allowed) setReturnOnClose(true);
        }),
    notePlayerAdded: () => {
      setSuggestPresets(true);
      if (returnToSetup.allowed) setReturnOnClose(true);
    },
  };
}

export type SessionSettings = ReturnType<typeof useSessionSettings>;
