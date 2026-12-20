"use client";

import React, { useState, useMemo, useEffect, useSyncExternalStore } from "react";
import { clearLineupDraft, readLineupDraft, saveLineupDraft } from "@/lib/rounds/lineup-draft";
import { getFirstServingTeam } from "@/lib/rounds/first-serve";
import { RoundGenerationIndicator } from "@/components/rounds/round-generation-indicator";
import { PlayCountPanel } from "@/components/sessions/play-count-panel";
import type { PlayCountRow } from "@/lib/sessions/play-count";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import {
  DEFAULT_UI_PREFERENCES,
  isPromptDismissed,
  mergeUiPreferences,
  readLocalUiPreferences,
  writeLocalUiPreferences,
} from "@/lib/preferences/ui-preferences";
import { buildCourtSynergies, type PairSynergiesMap } from "@/lib/synergy/lineup";
import {
  LockIcon,
  PencilIcon,
  ShuffleIcon,
  ZapIcon,
  AlertTriangleIcon,
  TargetIcon,
  ArrowDownToLineIcon,
  XIcon,
} from "@/components/ui/icons";

export interface RoundCourtData {
  readonly courtNumber: number;
  readonly team1: readonly string[];
  readonly team2: readonly string[];
}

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
  const [draft] = useState(() =>
    restoreDraft && draftKey && draftContext && canManage && round.status === "proposed"
      ? readLineupDraft(draftKey, draftContext, { courts, sitting: sittingPlayerIds })
      : null
  );
  const [localCourts, setLocalCourts] = useState<RoundCourtData[]>(() =>
    (draft?.courts ?? courts).map(c => ({ ...c, team1: [...c.team1], team2: [...c.team2] }))
  );
  const [localSitting, setLocalSitting] = useState<string[]>(() => [...(draft?.sitting ?? sittingPlayerIds)]);

  const courtSynergies = buildCourtSynergies(localCourts, playerAccounts ?? {}, pairSynergies);
  const viewerCourt = localCourts.find((court) => court.team1.includes(currentViewerPlayerId ?? "") || court.team2.includes(currentViewerPlayerId ?? ""));
  const partnerSynergy = viewerCourt
    ? courtSynergies[viewerCourt.courtNumber]?.[viewerCourt.team1.includes(currentViewerPlayerId ?? "") ? "team1" : "team2"]
    : null;

  const renderPartnerBadge = (syn: typeof partnerSynergy) => {
    if (!syn || syn.score === undefined) return null;
    const score = syn.score;
    const badgeStyle =
      score > 0
        ? "bg-emerald-100 text-emerald-950"
        : score < 0
        ? "bg-amber-100 text-amber-900"
        : "bg-neutral-100 text-neutral-800";
    return (
      <span className={`inline-flex items-center gap-1 rounded-full border border-black ${badgeStyle} px-2 py-0.5 text-xs font-bold `}>
        <ZapIcon className="h-3 w-3 shrink-0" />
        <span>{score > 0 ? `+${score}%` : `${score}%`} Synergy</span>
      </span>
    );
  };

  // Friction and interaction state
  const [isUnlocked, setIsUnlocked] = useState(false);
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
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [draggedPlayerId, setDraggedPlayerId] = useState<string | null>(null);
  const [activeDropZone, setActiveDropZone] = useState<string | null>(null);

  const nameFor = (id: string) => playerNames[id] ?? id;

  // Check if current lineup differs from the algorithm's recommendation
  const hasModifications = useMemo(() => {
    if (localCourts.length !== courts.length) return true;
    for (let i = 0; i < courts.length; i++) {
      const orig = courts[i];
      const curr = localCourts[i];
      if (!curr) return true;
      if (orig.courtNumber !== curr.courtNumber) return true;
      if (orig.team1.join(",") !== curr.team1.join(",")) return true;
      if (orig.team2.join(",") !== curr.team2.join(",")) return true;
    }
    const origSit = sittingPlayerIds.slice().sort().join(",");
    const currSit = localSitting.slice().sort().join(",");
    return origSit !== currSit;
  }, [localCourts, localSitting, courts, sittingPlayerIds]);

  useEffect(() => {
    if (!restoreDraft || !draftKey || !draftContext || !canManage || round.status !== "proposed") return;
    if (hasModifications) saveLineupDraft(draftKey, draftContext, { courts: localCourts, sitting: localSitting });
    else clearLineupDraft(draftKey);
  }, [restoreDraft, draftKey, draftContext, canManage, round.status, hasModifications, localCourts, localSitting]);

  // Count how many players are in different positions
  const modificationCount = useMemo(() => {
    let diff = 0;
    // Compare sitting
    const origSitSet = new Set(sittingPlayerIds);
    for (const id of localSitting) {
      if (!origSitSet.has(id)) diff += 1;
    }
    // Compare courts
    localCourts.forEach((curr, idx) => {
      const orig = courts[idx];
      if (!orig) {
        diff += curr.team1.length + curr.team2.length;
        return;
      }
      const origT1 = new Set(orig.team1);
      const origT2 = new Set(orig.team2);
      curr.team1.forEach((id) => {
        if (!origT1.has(id)) diff += 1;
      });
      curr.team2.forEach((id) => {
        if (!origT2.has(id)) diff += 1;
      });
    });
    return diff;
  }, [localCourts, localSitting, courts, sittingPlayerIds]);

  // Valid play is 1v1, 2v2, or 2v1. A single unassigned player belongs in sitting.
  const validationErrors = useMemo(() => {
    const errors: string[] = [];
    for (const c of localCourts) {
      const total = c.team1.length + c.team2.length;
      if (total === 0) continue; // Inactive court
      const valid = (c.team1.length === 1 && c.team2.length === 1) ||
        (c.team1.length === 2 && c.team2.length === 2) ||
        (c.team1.length === 2 && c.team2.length === 1) ||
        (c.team1.length === 1 && c.team2.length === 2);
      if (!valid) {
        errors.push(`Court ${c.courtNumber} must be 1v1, 2v2, or 2v1.`);
      }
    }
    return errors;
  }, [localCourts]);

  const isValidLineup = validationErrors.length === 0;

  // Core swap logic
  const swapPlayers = (idA: string, idB: string) => {
    if (idA === idB) return;

    setLocalCourts((prevCourts) => {
      let courtAInfo: { cIdx: number; team: "team1" | "team2"; pIdx: number } | null = null;
      let courtBInfo: { cIdx: number; team: "team1" | "team2"; pIdx: number } | null = null;

      prevCourts.forEach((c, cIdx) => {
        const t1A = c.team1.indexOf(idA);
        if (t1A !== -1) courtAInfo = { cIdx, team: "team1", pIdx: t1A };
        const t2A = c.team2.indexOf(idA);
        if (t2A !== -1) courtAInfo = { cIdx, team: "team2", pIdx: t2A };

        const t1B = c.team1.indexOf(idB);
        if (t1B !== -1) courtBInfo = { cIdx, team: "team1", pIdx: t1B };
        const t2B = c.team2.indexOf(idB);
        if (t2B !== -1) courtBInfo = { cIdx, team: "team2", pIdx: t2B };
      });

      const isASitting = localSitting.includes(idA);
      const isBSitting = localSitting.includes(idB);

      // Case 1: Both on courts
      if (courtAInfo && courtBInfo) {
        return prevCourts.map((c, cIdx) => {
          const t1 = [...c.team1];
          const t2 = [...c.team2];
          if (courtAInfo!.cIdx === cIdx) {
            if (courtAInfo!.team === "team1") t1[courtAInfo!.pIdx] = idB;
            else t2[courtAInfo!.pIdx] = idB;
          }
          if (courtBInfo!.cIdx === cIdx) {
            if (courtBInfo!.team === "team1") t1[courtBInfo!.pIdx] = idA;
            else t2[courtBInfo!.pIdx] = idA;
          }
          return { ...c, team1: t1, team2: t2 };
        });
      }

      // Case 2: A on court, B is sitting
      if (courtAInfo && isBSitting) {
        setLocalSitting((prevSitting) =>
          prevSitting.map((sId) => (sId === idB ? idA : sId))
        );
        return prevCourts.map((c, cIdx) => {
          if (courtAInfo!.cIdx !== cIdx) return c;
          const t1 = [...c.team1];
          const t2 = [...c.team2];
          if (courtAInfo!.team === "team1") t1[courtAInfo!.pIdx] = idB;
          else t2[courtAInfo!.pIdx] = idB;
          return { ...c, team1: t1, team2: t2 };
        });
      }

      // Case 3: B on court, A is sitting
      if (courtBInfo && isASitting) {
        setLocalSitting((prevSitting) =>
          prevSitting.map((sId) => (sId === idA ? idB : sId))
        );
        return prevCourts.map((c, cIdx) => {
          if (courtBInfo!.cIdx !== cIdx) return c;
          const t1 = [...c.team1];
          const t2 = [...c.team2];
          if (courtBInfo!.team === "team1") t1[courtBInfo!.pIdx] = idA;
          else t2[courtBInfo!.pIdx] = idA;
          return { ...c, team1: t1, team2: t2 };
        });
      }

      // Case 4: Both sitting
      if (isASitting && isBSitting) {
        setLocalSitting((prevSitting) => {
          const next = [...prevSitting];
          const idxA = next.indexOf(idA);
          const idxB = next.indexOf(idB);
          next[idxA] = idB;
          next[idxB] = idA;
          return next;
        });
        return prevCourts;
      }

      return prevCourts;
    });
  };

  // Move a player to sitting pool
  const moveToSitting = (playerId: string) => {
    if (localSitting.includes(playerId)) return;
    setLocalCourts((prevCourts) =>
      prevCourts.map((c) => ({
        ...c,
        team1: c.team1.filter((id) => id !== playerId),
        team2: c.team2.filter((id) => id !== playerId),
      }))
    );
    setLocalSitting((prevSitting) => [...prevSitting, playerId]);
  };

  // Move player to an open team slot (e.g. turning singles into doubles)
  const moveToTeam = (playerId: string, courtNumber: number, teamNum: 1 | 2) => {
    setLocalSitting((prevSitting) => prevSitting.filter((id) => id !== playerId));
    setLocalCourts((prevCourts) =>
      prevCourts.map((c) => {
        const cleanT1 = c.team1.filter((id) => id !== playerId);
        const cleanT2 = c.team2.filter((id) => id !== playerId);

        if (c.courtNumber === courtNumber) {
          if (teamNum === 1 && cleanT1.length < 2) {
            return { ...c, team1: [...cleanT1, playerId], team2: cleanT2 };
          }
          if (teamNum === 2 && cleanT2.length < 2) {
            return { ...c, team1: cleanT1, team2: [...cleanT2, playerId] };
          }
        }
        return { ...c, team1: cleanT1, team2: cleanT2 };
      })
    );
  };

  // Tap-to-swap click handler
  const handlePlayerClick = (playerId: string) => {
    if (!isUnlocked) return;
    if (!selectedPlayerId) {
      setSelectedPlayerId(playerId);
    } else if (selectedPlayerId === playerId) {
      setSelectedPlayerId(null);
    } else {
      swapPlayers(selectedPlayerId, playerId);
      setSelectedPlayerId(null);
    }
  };

  const handleResetToAlgorithm = () => {
    setLocalCourts(
      courts.map((c) => ({
        courtNumber: c.courtNumber,
        team1: [...c.team1],
        team2: [...c.team2],
      }))
    );
    setLocalSitting([...sittingPlayerIds]);
    setSelectedPlayerId(null);
  };

  const handleStartConfirm = () => {
    setShowConfirmStart(false);
    if (onStartRound) {
      if (hasModifications) {
        onStartRound({
          courts: localCourts.filter((c) => c.team1.length > 0 && c.team2.length > 0),
          sitting: localSitting,
        });
      } else {
        onStartRound();
      }
    }
  };

  return (
    <div className="current-round-view space-y-4 sm:space-y-5 text-[#111111]">
      {/* Round Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl md:text-4xl font-black uppercase tracking-tight text-[#111111] truncate">
            Round {round.roundNumber}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {round.status === "proposed" && (
            canManage ? (
              <>
                {canManage && onAddGame && (
                  <button
                    type="button"
                    onClick={onAddGame}
                    className="inline-flex min-h-10 sm:min-h-11 items-center justify-center gap-1 px-3 py-2 rounded-xl bg-white border-2 border-[#111111] font-bold text-xs sm:text-sm leading-tight text-center text-[#111111] shadow-[2px_2px_0px_0px_#111111] hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer touch-manipulation select-none"
                  >
                    <span>+ Add Game</span>
                  </button>
                )}
                {isUnlocked ? (
                  <button
                    type="button"
                    onClick={() => setIsUnlocked(false)}
                    className="inline-flex min-h-10 sm:min-h-11 items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#C8F82B] border-2 border-[#111111] font-bold text-xs sm:text-sm leading-tight text-center text-[#111111] shadow-[2px_2px_0px_0px_#111111] hover:bg-[#b9ea1e] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer touch-manipulation select-none"
                  >
                    <LockIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>Lock</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (shouldSkipManualEditPrompts()) {
                        setIsUnlocked(true);
                      } else {
                        setDontAskUnlockAgain(false);
                        setShowUnlockModal(true);
                      }
                    }}
                    className="inline-flex min-h-10 sm:min-h-11 items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white border-2 border-[#111111] font-bold text-xs sm:text-sm leading-tight text-center text-[#111111] shadow-[2px_2px_0px_0px_#111111] hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer touch-manipulation select-none"
                  >
                    <PencilIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>Manual Edit</span>
                  </button>
                )}
              </>
            ) : (
              <Badge variant="warning">Upcoming Round</Badge>
            )
          )}
          {round.status === "started" && <Badge variant="success">In Progress</Badge>}
          {round.status === "completed" && <Badge variant="default">Completed</Badge>}
        </div>
      </div>

      {/* Inline Matchmaking Variety Bar */}
      {round.status === "proposed" && canManage && allowRegenerate && (
        <div className="flex flex-wrap items-center justify-between gap-2 py-0.5">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-xs font-bold uppercase tracking-wider text-neutral-700">Variety</span>
            <button
              type="button"
              onClick={() => setShowVarietyInfo(true)}
              aria-label="What is Matchmaking Variety?"
              title="What is Matchmaking Variety?"
              className="relative inline-flex items-center justify-center w-4 h-4 rounded-full border border-[#111111] bg-white text-[10px] font-black text-[#111111] hover:bg-[#C8F82B] cursor-pointer before:absolute before:-inset-3 before:content-['']"
            >
              i
            </button>
          </div>
          <div className="inline-flex flex-wrap items-center gap-0.5 bg-white p-0.5 rounded-xl border-2 border-[#111111]">
            {[
              { value: 0, label: "Balanced" },
              { value: 0.5, label: "Varied" },
              { value: 1.0, label: "Wild" },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                disabled={isPending || isGeneratingRound}
                onClick={() => onChangeMatchmakingVariety?.(opt.value)}
                className={`min-h-8 sm:min-h-9 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold leading-tight transition-colors cursor-pointer ${
                  (matchmakingVariety ?? 0) === opt.value
                    ? "bg-[#111111] text-[#C8F82B]"
                    : "text-neutral-700 hover:text-black"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Manual Override Status Banner */}
      {round.status === "proposed" && isUnlocked && (
        <div className="p-4 bg-amber-100 border-[3px] border-black rounded-2xl shadow-[4px_4px_0px_0px_#000] space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ZapIcon className="h-5 w-5 text-black shrink-0" />
              <div>
                <h4 className="font-display text-sm font-black uppercase tracking-wide text-black">
                  Manual Adjustments Mode Active
                </h4>
                <p className="text-xs font-bold text-neutral-800">
                  Drag and drop or tap player names to swap them between courts or the sitting pool.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {hasModifications && (
                <button
                  type="button"
                  onClick={handleResetToAlgorithm}
                  className="min-h-11 px-3 rounded-lg bg-white border-2 border-black text-sm font-bold hover:bg-neutral-100 shadow-[2px_2px_0px_0px_#000]"
                >
                  ↺ Reset to Algorithm
                </button>
              )}
            </div>
          </div>

          {hasModifications && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-300 border-2 border-black text-xs font-bold shadow-[2px_2px_0px_0px_#000]">
              <AlertTriangleIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{modificationCount} manual position {modificationCount === 1 ? "change" : "changes"} active</span>
            </div>
          )}
        </div>
      )}

      {/* Selected Player Floating Bar (Tap-to-Swap helper) */}
      {selectedPlayerId && (
        <div className="sticky top-4 z-30 p-3 bg-[#ccff00] border-[3px] border-black rounded-2xl shadow-[4px_4px_0px_0px_#000] flex items-center justify-between gap-3 motion-safe:animate-pulse">
          <div className="flex items-center gap-2">
            <span className="text-base font-bold flex items-center gap-1.5">
              <TargetIcon className="h-4 w-4 shrink-0" />
              <span>Selected:</span>
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-white border-2 border-black font-black text-sm">
              {nameFor(selectedPlayerId)}
            </span>
            <span className="text-xs font-bold text-neutral-800 hidden sm:inline">
              Tap another player to swap, or tap an open slot / sitting pool.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSelectedPlayerId(null)}
            className="min-h-11 px-3 rounded-lg bg-white border-2 border-black text-sm font-bold hover:bg-neutral-100 shadow-[2px_2px_0px_0px_#000]"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Unbalanced Court Validation Error */}
      {!isValidLineup && (
        <div role="alert" className="p-4 bg-[#ff6b6b] border-[3px] border-black rounded-2xl shadow-[4px_4px_0px_0px_#000] text-black">
          <h4 className="font-display font-black uppercase text-sm mb-1 flex items-center gap-1.5">
            <AlertTriangleIcon className="h-4 w-4 shrink-0" />
            <span>Unbalanced Matchups Detected</span>
          </h4>
          <ul className="text-xs font-bold list-disc list-inside space-y-0.5">
            {validationErrors.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Courts Presentation */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {localCourts.map((court) => {
          const totalPlayers = court.team1.length + court.team2.length;
          const isSingles = court.team1.length === 1 && court.team2.length === 1;
          const isTeamVsOne = totalPlayers === 3;
          const isUnbalanced = totalPlayers > 0 && !isSingles && totalPlayers !== 4 && !isTeamVsOne;
          const isEmpty = totalPlayers === 0;
          const firstServingTeam =
            showFirstServer && court.team1.length > 0 && court.team2.length > 0
              ? getFirstServingTeam(`${round.id}:${court.courtNumber}`)
              : null;

          return (
            <div
              key={court.courtNumber}
              className={`court-card bg-[#FFFDF7] border-2 border-[#111111] rounded-2xl p-4 sm:p-5 shadow-[3px_3px_0px_0px_#111111] text-[#111111] transition-[transform,background-color,box-shadow,border-color,color,opacity] ${
                isUnbalanced ? "ring-4 ring-[#ff6b6b]" : ""
              }`}
            >
              <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-[#E5E5E0]">
                <span className="font-display text-xl sm:text-2xl font-black uppercase text-[#111111]">
                  Court {court.courtNumber}
                </span>
                {(isUnbalanced || isEmpty) && (
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-lg text-xs font-bold text-[#111111] border-[1.5px] border-[#111111] ${
                      isUnbalanced ? "bg-[#ff6b6b]" : "bg-neutral-200"
                    }`}
                  >
                    {isUnbalanced
                      ? `Unbalanced (${court.team1.length} vs ${court.team2.length})`
                      : "Inactive Court"}
                  </span>
                )}
              </div>

              <div className="space-y-2.5">
                {/* Team 1 */}
                <div
                  className={`p-3 bg-[#E8F4FD] rounded-xl transition-colors ${
                    activeDropZone === `court-${court.courtNumber}-t1`
                      ? "bg-sky-200 ring-2 ring-[#111111]"
                      : firstServingTeam === 1
                      ? "ring-1 ring-[#111111]"
                      : ""
                  }`}
                  onDragOver={(e) => {
                    if (!isUnlocked) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    setActiveDropZone(`court-${court.courtNumber}-t1`);
                  }}
                  onDragLeave={() => setActiveDropZone(null)}
                  onDrop={(e) => {
                    if (!isUnlocked) return;
                    e.preventDefault();
                    setActiveDropZone(null);
                    const draggedId = e.dataTransfer.getData("text/plain") || draggedPlayerId;
                    if (draggedId) {
                      if (court.team1.length < 2 && !court.team1.includes(draggedId)) {
                        moveToTeam(draggedId, court.courtNumber, 1);
                      } else if (court.team1.length > 0) {
                        swapPlayers(draggedId, court.team1[0]);
                      }
                    }
                    setDraggedPlayerId(null);
                  }}
                >
                  <div className="flex items-center justify-between gap-1.5 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-neutral-700 block">
                      {court.team1.length <= 1 && court.team2.length <= 1 ? "Player 1" : "Team 1"}
                    </span>
                    {firstServingTeam === 1 && (
                      <span
                        data-testid={`proposed-court-${court.courtNumber}-team-1-server`}
                        className="mr-auto rounded-full border border-[#111111]/30 bg-white px-2 py-0.5 text-[11px] font-bold text-[#111111]"
                      >
                        Serves first
                      </span>
                    )}
                    {Boolean(currentViewerPlayerId && court.team1.includes(currentViewerPlayerId) && court.team1.length === 2 && partnerSynergy && partnerSynergy.score !== undefined) && renderPartnerBadge(partnerSynergy)}
                    {Boolean(currentViewerPlayerId && court.team1.includes(currentViewerPlayerId) && court.team1.length === 2 && partnerSynergy?.score === undefined && playerAccounts && playerAccounts[court.team1.find((id) => id !== currentViewerPlayerId)!] === null) && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-900" title="Synergy cannot be calculated for guest players">
                        <AlertTriangleIcon className="h-3 w-3 shrink-0" />
                        <span>Guest Partner</span>
                      </span>
                    )}
                    {Boolean(currentViewerPlayerId && court.team1.includes(currentViewerPlayerId) && court.team1.length === 2 && partnerSynergy?.score === undefined && (!playerAccounts || playerAccounts[court.team1.find((id) => id !== currentViewerPlayerId)!] !== null)) && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-neutral-300 bg-white px-2 py-0.5 text-xs font-bold text-neutral-600" title="Chemistry unlocks after your first match together">
                        New Duo
                      </span>
                    )}

                    {isUnlocked && court.team1.length > 0 && (
                      <span className="text-xs font-bold text-neutral-600">
                        {isUnlocked ? "Drag / Tap to swap" : ""}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {court.team1.map((pId) => {
                      const isSelected = selectedPlayerId === pId;
                      return (
                        <div
                          key={pId}
                          draggable={isUnlocked}
                          onDragStart={(e) => {
                            if (!isUnlocked) return;
                            e.dataTransfer.setData("text/plain", pId);
                            setDraggedPlayerId(pId);
                          }}
                          onDragEnd={() => setDraggedPlayerId(null)}
                          onDragOver={(e) => {
                            if (!isUnlocked) return;
                            e.preventDefault();
                          }}
                          onDrop={(e) => {
                            if (!isUnlocked) return;
                            e.preventDefault();
                            e.stopPropagation();
                            const draggedId = e.dataTransfer.getData("text/plain") || draggedPlayerId;
                            if (draggedId) swapPlayers(draggedId, pId);
                            setDraggedPlayerId(null);
                          }}
                          onClick={() => handlePlayerClick(pId)}
                          className={`flex min-h-10 sm:min-h-11 items-center gap-1.5 px-3 py-1.5 rounded-lg border-[1.5px] border-[#111111] font-bold text-sm text-[#111111] transition-[transform,background-color,box-shadow,border-color,color,opacity] ${
                            isSelected
                              ? "bg-[#C8F82B] ring-2 ring-[#111111] scale-105"
                              : isUnlocked
                              ? "bg-white hover:bg-neutral-50 cursor-grab active:cursor-grabbing hover:scale-[1.02]"
                              : "bg-white"
                          }`}
                        >
                          {isUnlocked && <span className="text-neutral-600 select-none text-xs">⋮⋮</span>}
                          <span>{nameFor(pId)}</span>
                          {isUnlocked && (
                            <button
                              type="button"
                              title="Bench to sitting pool"
                              aria-label="Bench to sitting pool"
                              onClick={(e) => {
                                e.stopPropagation();
                                moveToSitting(pId);
                                if (selectedPlayerId === pId) setSelectedPlayerId(null);
                              }}
                              className="ml-1 p-0.5 text-neutral-600 hover:text-black rounded hover:bg-neutral-200"
                            >
                              <XIcon className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}

                    {/* Open partner slot if team has only 1 player */}
                    {isUnlocked && court.team1.length < 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedPlayerId) {
                            moveToTeam(selectedPlayerId, court.courtNumber, 1);
                            setSelectedPlayerId(null);
                          }
                        }}
                        className={`min-h-11 px-3 py-1.5 rounded-lg border-2 border-dashed border-black/60 text-sm font-bold text-neutral-700 transition-[transform,background-color,box-shadow,border-color,color,opacity] ${
                          selectedPlayerId
                            ? "bg-[#ccff00]/60 hover:bg-[#ccff00] border-black text-black motion-safe:animate-pulse cursor-pointer"
                            : "hover:border-black hover:text-black"
                        }`}
                      >
                        Add Partner
                      </button>
                    )}

                    {court.team1.length === 0 && (
                      <span className="text-xs font-bold text-neutral-600 italic py-1">
                        Empty team slot
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-center font-bold text-xs uppercase tracking-widest text-neutral-500 my-0.5">
                  VS
                </div>

                {/* Team 2 */}
                <div
                  className={`p-3 bg-[#FEF7C3] rounded-xl transition-colors ${
                    activeDropZone === `court-${court.courtNumber}-t2`
                      ? "bg-yellow-200 ring-2 ring-[#111111]"
                      : firstServingTeam === 2
                      ? "ring-1 ring-[#111111]"
                      : ""
                  }`}
                  onDragOver={(e) => {
                    if (!isUnlocked) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    setActiveDropZone(`court-${court.courtNumber}-t2`);
                  }}
                  onDragLeave={() => setActiveDropZone(null)}
                  onDrop={(e) => {
                    if (!isUnlocked) return;
                    e.preventDefault();
                    setActiveDropZone(null);
                    const draggedId = e.dataTransfer.getData("text/plain") || draggedPlayerId;
                    if (draggedId) {
                      if (court.team2.length < 2 && !court.team2.includes(draggedId)) {
                        moveToTeam(draggedId, court.courtNumber, 2);
                      } else if (court.team2.length > 0) {
                        swapPlayers(draggedId, court.team2[0]);
                      }
                    }
                    setDraggedPlayerId(null);
                  }}
                >
                  <div className="flex items-center justify-between gap-1.5 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-neutral-700 block">
                      {court.team1.length <= 1 && court.team2.length <= 1 ? "Player 2" : "Team 2"}
                    </span>
                    {firstServingTeam === 2 && (
                      <span
                        data-testid={`proposed-court-${court.courtNumber}-team-2-server`}
                        className="mr-auto rounded-full border border-[#111111]/30 bg-white px-2 py-0.5 text-[11px] font-bold text-[#111111]"
                      >
                        Serves first
                      </span>
                    )}
                    {Boolean(currentViewerPlayerId && court.team2.includes(currentViewerPlayerId) && court.team2.length === 2 && partnerSynergy && partnerSynergy.score !== undefined) && renderPartnerBadge(partnerSynergy)}
                    {Boolean(currentViewerPlayerId && court.team2.includes(currentViewerPlayerId) && court.team2.length === 2 && partnerSynergy?.score === undefined && playerAccounts && playerAccounts[court.team2.find((id) => id !== currentViewerPlayerId)!] === null) && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-900" title="Synergy cannot be calculated for guest players">
                        <AlertTriangleIcon className="h-3 w-3 shrink-0" />
                        <span>Guest Partner</span>
                      </span>
                    )}
                    {Boolean(currentViewerPlayerId && court.team2.includes(currentViewerPlayerId) && court.team2.length === 2 && partnerSynergy?.score === undefined && (!playerAccounts || playerAccounts[court.team2.find((id) => id !== currentViewerPlayerId)!] !== null)) && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-neutral-300 bg-white px-2 py-0.5 text-xs font-bold text-neutral-600" title="Chemistry unlocks after your first match together">
                        New Duo
                      </span>
                    )}

                    {isUnlocked && court.team2.length > 0 && (
                      <span className="text-xs font-bold text-neutral-600">
                        {isUnlocked ? "Drag / Tap to swap" : ""}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {court.team2.map((pId) => {
                      const isSelected = selectedPlayerId === pId;
                      return (
                        <div
                          key={pId}
                          draggable={isUnlocked}
                          onDragStart={(e) => {
                            if (!isUnlocked) return;
                            e.dataTransfer.setData("text/plain", pId);
                            setDraggedPlayerId(pId);
                          }}
                          onDragEnd={() => setDraggedPlayerId(null)}
                          onDragOver={(e) => {
                            if (!isUnlocked) return;
                            e.preventDefault();
                          }}
                          onDrop={(e) => {
                            if (!isUnlocked) return;
                            e.preventDefault();
                            e.stopPropagation();
                            const draggedId = e.dataTransfer.getData("text/plain") || draggedPlayerId;
                            if (draggedId) swapPlayers(draggedId, pId);
                            setDraggedPlayerId(null);
                          }}
                          onClick={() => handlePlayerClick(pId)}
                          className={`flex min-h-10 sm:min-h-11 items-center gap-1.5 px-3 py-1.5 rounded-lg border-[1.5px] border-[#111111] font-bold text-sm text-[#111111] transition-[transform,background-color,box-shadow,border-color,color,opacity] ${
                            isSelected
                              ? "bg-[#C8F82B] ring-2 ring-[#111111] scale-105"
                              : isUnlocked
                              ? "bg-white hover:bg-neutral-50 cursor-grab active:cursor-grabbing hover:scale-[1.02]"
                              : "bg-white"
                          }`}
                        >
                          {isUnlocked && <span className="text-neutral-600 select-none text-xs">⋮⋮</span>}
                          <span>{nameFor(pId)}</span>
                          {isUnlocked && (
                            <button
                              type="button"
                              title="Bench to sitting pool"
                              aria-label="Bench to sitting pool"
                              onClick={(e) => {
                                e.stopPropagation();
                                moveToSitting(pId);
                                if (selectedPlayerId === pId) setSelectedPlayerId(null);
                              }}
                              className="ml-1 p-0.5 text-neutral-600 hover:text-black rounded hover:bg-neutral-200"
                            >
                              <XIcon className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}

                    {/* Open partner slot if team has only 1 player */}
                    {isUnlocked && court.team2.length < 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedPlayerId) {
                            moveToTeam(selectedPlayerId, court.courtNumber, 2);
                            setSelectedPlayerId(null);
                          }
                        }}
                        className={`min-h-11 px-3 py-1.5 rounded-lg border-2 border-dashed border-black/60 text-sm font-bold text-neutral-700 transition-[transform,background-color,box-shadow,border-color,color,opacity] ${
                          selectedPlayerId
                            ? "bg-[#ccff00]/60 hover:bg-[#ccff00] border-black text-black motion-safe:animate-pulse cursor-pointer"
                            : "hover:border-black hover:text-black"
                        }`}
                      >
                        Add Partner
                      </button>
                    )}

                    {court.team2.length === 0 && (
                      <span className="text-xs font-bold text-neutral-600 italic py-1">
                        Empty team slot
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Sitting Players Section */}
      <section
        className={`bg-[#FFFDF7] border-2 border-[#111111] rounded-2xl p-4 sm:p-5 shadow-[3px_3px_0px_0px_#111111] transition-colors ${
          activeDropZone === "sitting-pool" ? "bg-amber-50 ring-2 ring-[#111111]" : ""
        }`}
        onDragOver={(e) => {
          if (!isUnlocked) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          setActiveDropZone("sitting-pool");
        }}
        onDragLeave={() => setActiveDropZone(null)}
        onDrop={(e) => {
          if (!isUnlocked) return;
          e.preventDefault();
          setActiveDropZone(null);
          const draggedId = e.dataTransfer.getData("text/plain") || draggedPlayerId;
          if (draggedId) {
            moveToSitting(draggedId);
          }
          setDraggedPlayerId(null);
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 pb-2.5 border-b border-[#E5E5E0]">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-[#111111]">
              Sitting this round ({localSitting.length})
            </h2>
            <p className="text-xs font-semibold text-neutral-600 mt-0.5">
              {isUnlocked
                ? "Drag players here to sit out, or drag sitting players to an active court."
                : "These players are taking a break and will have highest priority next round."}
            </p>
          </div>

          {/* Quick Drop Zone button for tap mode */}
          {isUnlocked && selectedPlayerId && !localSitting.includes(selectedPlayerId) && (
            <button
              type="button"
              onClick={() => {
                moveToSitting(selectedPlayerId);
                setSelectedPlayerId(null);
              }}
              className="min-h-10 sm:min-h-11 px-3 py-1.5 rounded-xl bg-[#FEF7C3] border-2 border-[#111111] font-bold text-sm text-[#111111] shadow-[2px_2px_0px_0px_#111111]"
            >
              Move {nameFor(selectedPlayerId)} to Sitting
            </button>
          )}
        </div>

        {/* Sitting Drop Zone Callout when dragging */}
        {isUnlocked && (
          <div
            className={`mb-3 p-3 rounded-xl border-[1.5px] border-dashed border-[#111111] text-center text-xs font-bold transition-[transform,background-color,box-shadow,border-color,color,opacity] flex items-center justify-center gap-1.5 ${
              activeDropZone === "sitting-pool"
                ? "bg-[#FEF7C3] scale-[1.01]"
                : "bg-neutral-50 text-neutral-600"
            }`}
          >
            <ArrowDownToLineIcon className="h-4 w-4 shrink-0" />
            <span>Drag players here to sit out (or tap player, then tap here)</span>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {localSitting.map((id) => {
            const isSelected = selectedPlayerId === id;
            return (
              <span
                key={id}
                draggable={isUnlocked}
                onDragStart={(e) => {
                  if (!isUnlocked) return;
                  e.dataTransfer.setData("text/plain", id);
                  setDraggedPlayerId(id);
                }}
                onDragEnd={() => setDraggedPlayerId(null)}
                onDragOver={(e) => {
                  if (!isUnlocked) return;
                  e.preventDefault();
                }}
                onDrop={(e) => {
                  if (!isUnlocked) return;
                  e.preventDefault();
                  e.stopPropagation();
                  const draggedId = e.dataTransfer.getData("text/plain") || draggedPlayerId;
                  if (draggedId) swapPlayers(draggedId, id);
                  setDraggedPlayerId(null);
                }}
                onClick={() => handlePlayerClick(id)}
                className={`inline-flex min-h-10 sm:min-h-11 items-center gap-1.5 px-3 py-1.5 rounded-lg border-[1.5px] border-[#111111] text-[#111111] text-sm font-bold transition-[transform,background-color,box-shadow,border-color,color,opacity] ${
                  isSelected
                    ? "bg-[#C8F82B] ring-2 ring-[#111111] scale-105"
                    : isUnlocked
                    ? "bg-[#FEF7C3] hover:bg-yellow-200 cursor-grab active:cursor-grabbing hover:scale-[1.02]"
                    : "bg-[#FEF7C3]"
                }`}
              >
                {isUnlocked && <span className="text-neutral-600 select-none text-xs">⋮⋮</span>}
                {nameFor(id)}
              </span>
            );
          })}
          {localSitting.length === 0 && (
            <span className="text-xs font-bold text-neutral-600 italic py-1">
              No players sitting this round.
            </span>
          )}
        </div>

        {playCountRows && playCountRows.length > 0 && (
          <div className="mt-4 pt-3 border-t border-[#E5E5E0]">
            <PlayCountPanel
              rows={playCountRows}
              playerNames={playerNames}
              viewerPlayerId={currentViewerPlayerId}
            />
          </div>
        )}
      </section>

      {/* Unlock Manual Edit Confirmation */}
      <Modal
        isOpen={showUnlockModal}
        onClose={() => setShowUnlockModal(false)}
        size="sm"
        role="alertdialog"
        showCloseButton={false}
      >
        <div className="space-y-4">
          <h3 className="font-display text-2xl font-black uppercase tracking-tight text-black">
            Edit Lineup Manually?
          </h3>
          <p className="text-sm font-bold text-neutral-700">
            This will override the suggested matchups for this round.
          </p>
          <label className="inline-flex items-center gap-2 text-xs font-bold text-neutral-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={dontAskUnlockAgain}
              onChange={(e) => setDontAskUnlockAgain(e.target.checked)}
              className="h-4 w-4 rounded border-2 border-black accent-black focus:ring-0 cursor-pointer"
            />
            <span>Don&apos;t ask me again</span>
          </label>
          <div className="flex gap-3 justify-end pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowUnlockModal(false)}
              className="text-sm"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => {
                if (dontAskUnlockAgain) dismissManualEditPrompts();
                setShowUnlockModal(false);
                setIsUnlocked(true);
              }}
              className="text-sm bg-[#C8F82B] text-[#111111] hover:bg-[#b9ea1e]"
            >
              Unlock
            </Button>
          </div>
        </div>
      </Modal>

      {/* Start Round / Custom Lineup Confirmation */}
      <Modal
        isOpen={showConfirmStart}
        onClose={() => setShowConfirmStart(false)}
        size="sm"
        role="alertdialog"
        showCloseButton={false}
      >
        <div className="space-y-4">
          <h3 className="font-display text-2xl font-black uppercase tracking-tight text-black">
            {hasModifications ? "Start Custom Lineup?" : `Start Round ${round.roundNumber}?`}
          </h3>
          <p className="text-sm font-bold text-neutral-700">
            {hasModifications
              ? `You made ${modificationCount} manual ${modificationCount === 1 ? "swap" : "swaps"} to the suggested matchups.`
              : `Court assignments and sitting players will lock in for Round ${round.roundNumber}.`}
          </p>
          {hasModifications && (
            <label className="inline-flex items-center gap-2 text-xs font-bold text-neutral-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={dontAskConfirmAgain}
                onChange={(e) => setDontAskConfirmAgain(e.target.checked)}
                className="h-4 w-4 rounded border-2 border-black accent-black focus:ring-0 cursor-pointer"
              />
              <span>Don&apos;t ask me again</span>
            </label>
          )}
          <div className="flex flex-wrap gap-2 justify-end pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowConfirmStart(false)}
              className="text-sm"
            >
              Cancel
            </Button>
            {hasModifications && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  handleResetToAlgorithm();
                  setShowConfirmStart(false);
                }}
                className="text-sm"
              >
                Reset Lineup
              </Button>
            )}
            <Button
              type="button"
              variant="primary"
              onClick={() => {
                if (hasModifications && dontAskConfirmAgain) {
                  dismissManualEditPrompts();
                }
                handleStartConfirm();
              }}
              disabled={isPending || isGeneratingRound || !isValidLineup}
              className="text-sm"
            >
              Confirm &amp; Start
            </Button>
          </div>
        </div>
      </Modal>

      {/* Persistent Bottom Mobile Action Area */}
      {canManage && (
        <div className="mobile-action-bar session-fixed-action-bar px-3 py-2.5 sm:px-4 sm:py-3 bg-[#FAF9F6]/95 backdrop-blur-md border-t-2 border-[#111111] shadow-[0px_-4px_0px_0px_rgba(0,0,0,0.06)]">
          <div className="w-full flex flex-wrap items-center gap-2.5 sm:gap-3">
            {allowRegenerate && (
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={onRegenerate}
                disabled={isPending || isGeneratingRound}
                data-testid="reshuffle-matchups-button"
                className="flex-1 min-h-12 py-2 px-3 bg-white text-[#111111] border-2 border-[#111111] rounded-xl text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2"
              >
                {isGeneratingRound ? (
                  <RoundGenerationIndicator />
                ) : (
                  <>
                    <ShuffleIcon className="h-4 w-4 shrink-0" />
                    <span>Reshuffle</span>
                  </>
                )}
              </Button>
            )}

            {round.status === "proposed" && (
              <Button
                type="button"
                variant="primary"
                size="lg"
                onClick={() => {
                  const shouldConfirmManual = hasModifications && !shouldSkipManualEditPrompts();
                  if (confirmMatchups || shouldConfirmManual) {
                    setDontAskConfirmAgain(false);
                    setShowConfirmStart(true);
                  } else {
                    handleStartConfirm();
                  }
                }}
                disabled={isPending || isGeneratingRound || !isValidLineup}
                className="flex-1 min-h-12 py-2 px-3 bg-[#C8F82B] hover:bg-[#b9ea1e] text-[#111111] border-2 border-[#111111] rounded-xl text-sm sm:text-base font-black"
              >
                Start Round
              </Button>
            )}

            {round.status === "started" && (
              <Button
                type="button"
                variant="primary"
                size="lg"
                onClick={onEnterResults}
                disabled={isPending}
                className="flex-1 min-h-12 py-2 px-3 bg-[#C8F82B] hover:bg-[#b9ea1e] text-[#111111] border-2 border-[#111111] rounded-xl text-sm sm:text-base font-black"
              >
                Enter Scores
              </Button>
            )}
          </div>
        </div>
      )}

      {showVarietyInfo && (
        <Modal
          isOpen={showVarietyInfo}
          onClose={() => setShowVarietyInfo(false)}
          title="Matchmaking Variety"
        >
          <div className="space-y-4 text-sm text-neutral-800">
            <p className="font-medium text-neutral-700">
              Controls how strictly the algorithm sticks to the single mathematically optimal lineup versus introducing fresh, unexpected pairings when generating or reshuffling matchups.
            </p>
            <div className="space-y-3">
              <div className="p-3 bg-neutral-50 rounded-xl border-2 border-black">
                <p className="font-bold text-black text-xs">Balanced (Default)</p>
                <p className="text-xs text-neutral-700 mt-1 font-semibold">
                  Strict mathematical optimization. Minimizes rating disparities and partner/opponent repeats. Best for competitive, closely-matched play.
                </p>
              </div>
              <div className="p-3 bg-neutral-50 rounded-xl border-2 border-black">
                <p className="font-bold text-black text-xs">Varied (Moderate)</p>
                <p className="text-xs text-neutral-700 mt-1 font-semibold">
                  Explores top-tier alternative pairings. Maintains strong skill balance while rotating partners and opponents who rarely play together.
                </p>
              </div>
              <div className="p-3 bg-neutral-50 rounded-xl border-2 border-black">
                <p className="font-bold text-black text-xs">Wild (High Variety)</p>
                <p className="text-xs text-neutral-700 mt-1 font-semibold">
                  Maximizes lineup diversity for surprising matchups and high social variety, while still respecting player sitting limits and 2v1 protections.
                </p>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
