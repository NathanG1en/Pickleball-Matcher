"use client";

import React, { useRef, useState, useSyncExternalStore } from "react";
import type { PlayCountRow } from "@/lib/sessions/play-count";
import type { LineupCourt } from "@/lib/rounds/lineup-editing";
import {
  DEFAULT_UI_PREFERENCES,
  isPromptDismissed,
  mergeUiPreferences,
  readLocalUiPreferences,
  writeLocalUiPreferences,
} from "@/lib/preferences/ui-preferences";
import { buildCourtSynergies, type PairSynergiesMap } from "@/lib/synergy/lineup";
import { useDealLineup } from "@/components/moments/use-deal-lineup";
import { useLineupEditor } from "@/components/rounds/lineup/use-lineup-editor";
import { useLineupInteraction } from "@/components/rounds/lineup/use-lineup-interaction";
import { RoundHeader } from "@/components/rounds/lineup/round-header";
import { MatchmakingVarietyBar, MatchmakingVarietyInfoModal } from "@/components/rounds/lineup/matchmaking-variety";
import { ManualEditBanner, SelectedPlayerBar, UnbalancedLineupAlert } from "@/components/rounds/lineup/lineup-banners";
import { LineupCourtCard } from "@/components/rounds/lineup/lineup-court-card";
import { SittingPoolSection } from "@/components/rounds/lineup/sitting-pool-section";
import { StartRoundConfirmModal, UnlockLineupModal } from "@/components/rounds/lineup/round-confirm-modals";
import { RoundActionBar } from "@/components/rounds/lineup/round-action-bar";

export type RoundCourtData = LineupCourt;

export interface CurrentRoundViewProps {
  readonly draftKey?: string;
  readonly draftContext?: string;
  readonly round: {
    readonly id: string;
    readonly roundNumber: number;
    readonly status: "proposed" | "started" | "completed";
    readonly seed: number;
  };
  readonly courts: readonly RoundCourtData[];
  readonly sittingPlayerIds: readonly string[];
  readonly playerNames: Record<string, string>;
  readonly canRegenerate?: boolean;
  readonly isPending?: boolean;
  readonly isGeneratingRound?: boolean;
  readonly currentViewerPlayerId?: string | null;
  readonly pairSynergies?: PairSynergiesMap;
  readonly isOrganizer?: boolean;
  readonly playerAccounts?: Record<string, string | null>;
  readonly onStartRound?: (customProposal?: {
    courts: readonly RoundCourtData[];
    sitting: readonly string[];
  }) => void;
  readonly onRegenerate?: () => void;
  readonly onEnterResults?: () => void;
  readonly canManage?: boolean;
  readonly matchmakingVariety?: number;
  readonly onChangeMatchmakingVariety?: (variety: number) => void;
  readonly onAddGame?: () => void;
  readonly confirmMatchups?: boolean;
  readonly skipManualEditPrompts?: boolean;
  readonly onDismissManualEditPrompts?: () => void;
  readonly playCountRows?: readonly PlayCountRow[];
  readonly showFirstServer?: boolean;
}

const subscribeToHydration = () => () => {};

export function CurrentRoundView(props: CurrentRoundViewProps) {
  const hydrated = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  // Semantic inputs avoid discarding edits on a router refresh with new object references.
  const identity = JSON.stringify([hydrated, props.draftKey, props.draftContext, props.round.id, props.courts, props.sittingPlayerIds, props.playCountRows]);
  return <CurrentRoundEditor {...props} key={identity} restoreDraft={hydrated} />;
}

function CurrentRoundEditor({
  draftKey,
  draftContext,
  restoreDraft,
  round,
  courts,
  sittingPlayerIds,
  playerNames,
  canRegenerate,
  isPending = false,
  isGeneratingRound = false,
  currentViewerPlayerId = null,
  pairSynergies = {},
  playerAccounts,
  onStartRound,
  onRegenerate,
  onEnterResults,
  canManage = true,
  matchmakingVariety = 0,
  onChangeMatchmakingVariety,
  onAddGame,
  confirmMatchups = false,
  skipManualEditPrompts,
  onDismissManualEditPrompts,
  playCountRows,
  showFirstServer = true,
}: CurrentRoundViewProps & { restoreDraft: boolean }) {
  const allowRegenerate = canRegenerate !== undefined ? canRegenerate : Boolean(onRegenerate);
  const [showVarietyInfo, setShowVarietyInfo] = useState(false);
  const editor = useLineupEditor({
    courts,
    sittingPlayerIds,
    draft: { key: draftKey, context: draftContext, enabled: restoreDraft && canManage && round.status === "proposed" },
  });
  const interaction = useLineupInteraction(editor);
  const courtsRef = useRef<HTMLDivElement>(null);
  useDealLineup(courtsRef, JSON.stringify([round.roundNumber, courts]), restoreDraft && round.status === "proposed");
  const { hasModifications, modificationCount, isValidLineup } = editor;

  const courtSynergies = buildCourtSynergies(editor.courts, playerAccounts ?? {}, pairSynergies);
  const viewerCourt = editor.courts.find((court) => court.team1.includes(currentViewerPlayerId ?? "") || court.team2.includes(currentViewerPlayerId ?? ""));
  const partnerSynergy = viewerCourt
    ? courtSynergies[viewerCourt.courtNumber]?.[viewerCourt.team1.includes(currentViewerPlayerId ?? "") ? "team1" : "team2"]
    : null;

  // Friction for manual edits
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [showConfirmStart, setShowConfirmStart] = useState(false);
  const [dontAskUnlockAgain, setDontAskUnlockAgain] = useState(false);
  const [dontAskConfirmAgain, setDontAskConfirmAgain] = useState(false);

  const shouldSkipManualEditPrompts = () => {
    if (skipManualEditPrompts !== undefined) return skipManualEditPrompts;
    const local = readLocalUiPreferences();
    return local ? isPromptDismissed(local, "manual_edit") : false;
  };

  const dismissManualEditPrompts = () => {
    if (onDismissManualEditPrompts) {
      onDismissManualEditPrompts();
      return;
    }
    const current = readLocalUiPreferences() ?? DEFAULT_UI_PREFERENCES;
    writeLocalUiPreferences(mergeUiPreferences(current, { dismissPrompt: "manual_edit" }));
  };

  const nameFor = (id: string) => playerNames[id] ?? id;

  const handleResetToAlgorithm = () => {
    editor.reset();
    interaction.clearSelection();
  };

  const handleStartConfirm = () => {
    setShowConfirmStart(false);
    if (onStartRound) {
      const customProposal = editor.customProposal();
      if (customProposal) onStartRound(customProposal);
      else onStartRound();
    }
  };

  return (
    <div className="current-round-view space-y-4 sm:space-y-5 text-black">
      <RoundHeader
        roundNumber={round.roundNumber}
        status={round.status}
        canManage={canManage}
        onAddGame={onAddGame}
        isUnlocked={interaction.isUnlocked}
        onLock={interaction.lock}
        onRequestUnlock={() => {
          if (shouldSkipManualEditPrompts()) {
            interaction.unlock();
          } else {
            setDontAskUnlockAgain(false);
            setShowUnlockModal(true);
          }
        }}
      />

      {round.status === "proposed" && canManage && allowRegenerate && (
        <MatchmakingVarietyBar
          value={matchmakingVariety ?? 0}
          disabled={isPending || isGeneratingRound}
          onChange={onChangeMatchmakingVariety}
          onShowInfo={() => setShowVarietyInfo(true)}
        />
      )}

      {round.status === "proposed" && interaction.isUnlocked && (
        <ManualEditBanner
          hasModifications={hasModifications}
          modificationCount={modificationCount}
          onReset={handleResetToAlgorithm}
        />
      )}

      {interaction.selectedPlayerId && (
        <SelectedPlayerBar name={nameFor(interaction.selectedPlayerId)} onCancel={interaction.clearSelection} />
      )}

      {!isValidLineup && <UnbalancedLineupAlert errors={editor.validationErrors} />}

      <div ref={courtsRef} className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {editor.courts.map((court) => (
          <LineupCourtCard
            key={court.courtNumber}
            court={court}
            roundId={round.id}
            showFirstServer={showFirstServer}
            currentViewerPlayerId={currentViewerPlayerId}
            partnerSynergy={partnerSynergy}
            playerAccounts={playerAccounts}
            nameFor={nameFor}
            editor={editor}
            interaction={interaction}
          />
        ))}
      </div>

      <SittingPoolSection
        editor={editor}
        interaction={interaction}
        nameFor={nameFor}
        playCountRows={playCountRows}
        playerNames={playerNames}
        currentViewerPlayerId={currentViewerPlayerId}
      />

      <UnlockLineupModal
        isOpen={showUnlockModal}
        onClose={() => setShowUnlockModal(false)}
        dontAskAgain={dontAskUnlockAgain}
        onDontAskAgainChange={setDontAskUnlockAgain}
        onUnlock={() => {
          if (dontAskUnlockAgain) dismissManualEditPrompts();
          setShowUnlockModal(false);
          interaction.unlock();
        }}
      />

      <StartRoundConfirmModal
        isOpen={showConfirmStart}
        onClose={() => setShowConfirmStart(false)}
        roundNumber={round.roundNumber}
        hasModifications={hasModifications}
        modificationCount={modificationCount}
        dontAskAgain={dontAskConfirmAgain}
        onDontAskAgainChange={setDontAskConfirmAgain}
        onResetLineup={() => {
          handleResetToAlgorithm();
          setShowConfirmStart(false);
        }}
        onConfirm={() => {
          if (hasModifications && dontAskConfirmAgain) {
            dismissManualEditPrompts();
          }
          handleStartConfirm();
        }}
        confirmDisabled={isPending || isGeneratingRound || !isValidLineup}
      />

      {canManage && (
        <RoundActionBar
          status={round.status}
          allowRegenerate={allowRegenerate}
          onRegenerate={onRegenerate}
          onStart={() => {
            const shouldConfirmManual = hasModifications && !shouldSkipManualEditPrompts();
            if (confirmMatchups || shouldConfirmManual) {
              setDontAskConfirmAgain(false);
              setShowConfirmStart(true);
            } else {
              handleStartConfirm();
            }
          }}
          onEnterResults={onEnterResults}
          isPending={isPending}
          isGeneratingRound={isGeneratingRound}
          isValidLineup={isValidLineup}
        />
      )}

      {showVarietyInfo && <MatchmakingVarietyInfoModal onClose={() => setShowVarietyInfo(false)} />}
    </div>
  );
}
