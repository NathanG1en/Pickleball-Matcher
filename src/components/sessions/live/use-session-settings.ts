"use client";

import { useMemo, useRef, useState, type Dispatch, type TransitionStartFunction } from "react";
import { updateCourtConfigAction } from "@/app/actions/sessions";
import { getCourtRebalanceChoices, type CourtChoice } from "@/lib/matchmaking/court-rebalance";
import { useDialogFocusTrap } from "@/components/ui/use-dialog-focus-trap";
import { useStickyBelowNav } from "@/components/ui/use-sticky-below-nav";
import { clearLineupDraft, lineupDraftKey } from "@/lib/rounds/lineup-draft";
import { createIdempotencyKey } from "@/lib/utils/idempotency";
import {
  addCourt,
  courtCapacity,
  isCourtChoiceCurrent,
  isCourtSetupChanged,
  removeCourt,
  resizeCourt,
  sessionCourtSizes,
  type CourtSetup,
  type CourtSize,
} from "@/lib/sessions/court-config";
import type { LiveSessionEvent } from "@/lib/rounds/live-session-reducer";
import type { RoundProposal, SessionRecord } from "@/lib/domain/types";
import type { SessionSettingsTab } from "@/components/sessions/settings/session-settings-modal";

/**
 * The live session's settings modal and court setup (#291): which tab is open, the courts
 * being edited and saving them, the suggested court presets, and the over-capacity prompt.
 * Closing the modal after a player left mid-round can send the round back to setup.
 */
export function useSessionSettings({
  groupId,
  currentSession,
  presentCount,
  canManage,
  initialOpen,
  initialTab,
  dispatch,
  setError,
  setIsPending,
  startCourtConfigTransition,
  showToast,
  canReturnToSetup,
  returnToSetup,
}: {
  groupId: string;
  currentSession: SessionRecord;
  presentCount: number;
  canManage: boolean;
  initialOpen: boolean;
  initialTab: SessionSettingsTab | undefined;
  dispatch: Dispatch<LiveSessionEvent>;
  setError: (message: string | null) => void;
  setIsPending: (pending: boolean) => void;
  startCourtConfigTransition: TransitionStartFunction;
  showToast: (message: string) => void;
  /** Whether the round in progress may go back to setup without losing anything. */
  canReturnToSetup: boolean;
  returnToSetup: () => void;
}) {
  const [isOpen, setIsOpen] = useState(initialOpen);
  const [tab, setTab] = useState<SessionSettingsTab>(
    initialTab === "stay_together" ? "partners" : (initialTab ?? "attendance"),
  );
  const [courtSetup, setCourtSetup] = useState<CourtSetup>(() => ({
    courts: currentSession.courtCount,
    sizes: sessionCourtSizes(currentSession),
  }));
  const [showAttendanceRebalancePrompt, setShowAttendanceRebalancePrompt] = useState(false);
  const [pendingMidRoundReturnToSetup, setPendingMidRoundReturnToSetup] = useState(false);

  const configCapacity = courtCapacity(courtSetup);
  const configSitting = Math.max(0, presentCount - configCapacity);
  const isOverCapacity = configCapacity > presentCount;
  const overCapacityKey = isOverCapacity ? `${presentCount}:${configCapacity}` : null;
  const [dismissedOverCapacityKey, setDismissedOverCapacityKey] = useState<string | null>(null);

  const baseCourtCount = Math.max(1, currentSession.courtCount);
  const rebalanceChoices = useMemo(
    () => getCourtRebalanceChoices(presentCount, baseCourtCount, 6),
    [presentCount, baseCourtCount],
  );
  const isChoiceCurrent = (choice: CourtChoice) => isCourtChoiceCurrent(choice, courtSetup);

  const shouldShowRebalancePrompt =
    (isOverCapacity || showAttendanceRebalancePrompt) &&
    rebalanceChoices.length > 0 &&
    (!rebalanceChoices.every((c) => isChoiceCurrent(c)) || isOverCapacity);

  const isCourtAdjustmentModalOpen =
    isOverCapacity && canManage && rebalanceChoices.length > 0 && dismissedOverCapacityKey !== overCapacityKey;

  const showOverCapacityBanner = isOverCapacity && canManage && rebalanceChoices.length > 0 && !isCourtAdjustmentModalOpen;
  const { sentinelRef: bannerSentinelRef, pinned: bannerPinned, topOffset: bannerTopOffset } =
    useStickyBelowNav(showOverCapacityBanner);

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(dialogRef, isOpen);

  const hasDirtyCourtConfig = useMemo(() => {
    if (!canManage) return false;
    return isCourtSetupChanged(courtSetup, currentSession);
  }, [canManage, courtSetup, currentSession]);

  const applyCourtConfigSuccess = (
    data: { session: SessionRecord; proposal?: RoundProposal | null },
    closeSettings = false,
  ) => {
    dispatch({ type: "sessionReplaced", session: data.session });
    clearLineupDraft(lineupDraftKey(currentSession.id));
    dispatch({ type: "proposalReplaced", proposal: data.proposal ?? null });
    showToast("Court configuration updated successfully.");
    if (closeSettings) {
      setPendingMidRoundReturnToSetup(false);
      setIsOpen(false);
    }
  };

  /** Saves a court setup at once, as the courts tab's steppers and sizes change it. */
  const saveCourtConfig = (target: CourtSetup) => {
    const targetCourts = target.courts;
    const counts = target.sizes.slice(0, targetCourts);
    setCourtSetup(target);

    if (courtCapacity(target) > presentCount || targetCourts < 1) {
      return;
    }

    startCourtConfigTransition(async () => {
      setIsPending(true);
      setError(null);
      try {
        const res = await updateCourtConfigAction({
          groupId,
          sessionId: currentSession.id,
          sessionVersion: currentSession.version,
          courtCount: targetCourts,
          courtPlayerCounts: counts,
          idempotencyKey: createIdempotencyKey("court_cfg"),
        });
        if (res.ok) {
          applyCourtConfigSuccess(res.data);
        } else {
          setError(res.error);
        }
      } catch {
        setError("Failed to update court configuration.");
      } finally {
        setIsPending(false);
      }
    });
  };

  /** Applies a court setup at once and rolls it back if the server refuses. */
  const applyCourtConfiguration = (
    nextCourtCount: number,
    nextCourtPlayerCounts: (2 | 3 | 4)[],
    idempotencyPrefix: string,
  ) => {
    const prevSession = currentSession;
    const prevCourtSetup = courtSetup;
    const prevShowRebalance = showAttendanceRebalancePrompt;

    setError(null);
    setCourtSetup({ courts: nextCourtCount, sizes: nextCourtPlayerCounts });
    dispatch({ type: "courtsChanged", courtCount: nextCourtCount, courtPlayerCounts: nextCourtPlayerCounts });
    setShowAttendanceRebalancePrompt(false);
    setDismissedOverCapacityKey(null);

    startCourtConfigTransition(async () => {
      try {
        const res = await updateCourtConfigAction({
          groupId,
          sessionId: prevSession.id,
          sessionVersion: prevSession.version,
          courtCount: nextCourtCount,
          courtPlayerCounts: nextCourtPlayerCounts,
          idempotencyKey: createIdempotencyKey(idempotencyPrefix),
        });
        if (res.ok) {
          dispatch({ type: "sessionReplaced", session: res.data.session });
          setCourtSetup({ courts: nextCourtCount, sizes: nextCourtPlayerCounts });
          clearLineupDraft(lineupDraftKey(prevSession.id));
          dispatch({ type: "proposalReplaced", proposal: res.data.proposal ?? null });
        } else {
          dispatch({ type: "restored", session: prevSession });
          setCourtSetup(prevCourtSetup);
          setShowAttendanceRebalancePrompt(prevShowRebalance);
          setError(res.error);
        }
      } catch {
        dispatch({ type: "restored", session: prevSession });
        setCourtSetup(prevCourtSetup);
        setShowAttendanceRebalancePrompt(prevShowRebalance);
        setError("Failed to update court configuration.");
      }
    });
  };

  const saveEditedCourts = () => {
    // The action result and its revalidated server tree can commit separately.
    // Keep Start disabled until both have settled so the editor cannot remount
    // underneath an already-open confirmation dialog.
    startCourtConfigTransition(async () => {
      setIsPending(true);
      setError(null);
      try {
        const res = await updateCourtConfigAction({
          groupId,
          sessionId: currentSession.id,
          sessionVersion: currentSession.version,
          courtCount: courtSetup.courts,
          courtPlayerCounts: courtSetup.sizes.slice(0, courtSetup.courts),
          idempotencyKey: createIdempotencyKey("court_cfg"),
        });
        if (res.ok) {
          applyCourtConfigSuccess(res.data, true);
        } else {
          setError(res.error);
        }
      } catch {
        setError("Failed to update court configuration.");
      } finally {
        setIsPending(false);
      }
    });
  };

  return {
    isOpen,
    tab,
    setTab,
    dialogRef,
    open: (nextTab: SessionSettingsTab = "attendance") => {
      setTab(nextTab === "stay_together" ? "partners" : nextTab);
      setCourtSetup({ courts: currentSession.courtCount, sizes: sessionCourtSizes(currentSession) });
      setIsOpen(true);
    },
    close: () => {
      setIsOpen(false);
      if (pendingMidRoundReturnToSetup && canReturnToSetup) {
        setPendingMidRoundReturnToSetup(false);
        returnToSetup();
      }
    },
    /** After attendance changed: show the presets, and maybe return the round to setup on close. */
    noteAttendanceChanged: (returnRoundToSetup: boolean) => {
      setShowAttendanceRebalancePrompt(true);
      if (returnRoundToSetup) setPendingMidRoundReturnToSetup(true);
    },
    clearPendingReturnToSetup: () => setPendingMidRoundReturnToSetup(false),
    dismissRebalancePrompt: () => setShowAttendanceRebalancePrompt(false),

    courtCount: courtSetup.courts,
    courtPlayerCounts: courtSetup.sizes,
    currentCourts: courtSetup.sizes.slice(0, courtSetup.courts),
    configCapacity,
    configSitting,
    isOverCapacity,
    hasDirtyCourtConfig,
    rebalanceChoices,
    isChoiceCurrent,
    shouldShowRebalancePrompt,
    decreaseCourts: () => {
      const next = removeCourt(courtSetup);
      if (next) saveCourtConfig(next);
    },
    increaseCourts: () => {
      const next = addCourt(courtSetup, presentCount);
      if (next) saveCourtConfig(next);
    },
    resizeCourt: (index: number, size: CourtSize) => saveCourtConfig(resizeCourt(courtSetup, index, size)),
    applyChoice: (choice: CourtChoice) => applyCourtConfiguration(choice.courtCount, choice.courts, "court_rebal"),
    applyCustom: (nextCourtCount: number, nextCourtPlayerCounts: (2 | 3 | 4)[]) =>
      applyCourtConfiguration(nextCourtCount, nextCourtPlayerCounts, "court_custom"),
    saveEditedCourts,

    overCapacityKey,
    isCourtAdjustmentModalOpen,
    dismissCourtAdjustment: () => setDismissedOverCapacityKey(overCapacityKey),
    reopenCourtAdjustment: () => setDismissedOverCapacityKey(null),
    bannerSentinelRef,
    bannerPinned,
    bannerTopOffset,
  };
}

export type SessionSettings = ReturnType<typeof useSessionSettings>;
