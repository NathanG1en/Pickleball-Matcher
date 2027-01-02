"use client";

import React, { useEffect, useRef, useState } from "react";
import { PickleCelebration, isPickleScore } from "@/components/results/pickle-celebration";
import { RoundGenerationIndicator } from "@/components/rounds/round-generation-indicator";
import { Badge } from "@/components/ui/badge";
import { ChevronDownIcon, ShuffleIcon } from "@/components/ui/icons";
import { FlipScore } from "@/components/moments/flip-score";
import { RoundBalls } from "@/components/moments/round-balls";
import { BenchScene, PaddleTapScene, ServeScene } from "@/components/moments/scenes";
import { WinnerCrown } from "@/components/moments/winner-crown";

import { ClientTime } from "@/components/ui/client-date-time";
import type { PlayCountRow } from "@/lib/sessions/play-count";
import { getFirstServingTeam } from "@/lib/rounds/first-serve";

import type { RoundProposal } from "@/lib/domain/types";
import type { BaseMatchSummary } from "@/components/sessions/match-types";

export interface MatchScoreEntry extends BaseMatchSummary {
  /** Player ids in the same order as team1Names / team2Names, used to find the viewer. */
  readonly version: number;
  readonly startedAt?: Date | string | null;
  readonly completedAt?: Date | string | null;
}

export type ScoreDrafts = Readonly<Record<string, { team1: string; team2: string }>>;

export interface ResultsEntryViewProps {
  readonly pickledMatchId?: string | null;
  readonly roundId: string;
  readonly roundNumber: number;
  readonly matches: readonly MatchScoreEntry[];
  readonly fieldErrors?: Record<string, string>;
  readonly isPending?: boolean;
  readonly isGeneratingRound?: boolean;
  readonly savingMatchIds?: ReadonlySet<string>;
  readonly onSubmitResult?: (matchId: string, team1Score: number, team2Score: number) => void;
  readonly onCancelMatch?: (matchId: string) => void;
  readonly onNextRound?: () => void;
  readonly onReshuffleRound?: () => void;
  readonly onRerollUpcoming?: () => void;
  readonly canManage?: boolean;
  readonly scoreDrafts?: ScoreDrafts;
  readonly hasUnsavedScores?: boolean;
  /** Courts with unsaved score edits; Save All shows only when two or more are waiting. */
  readonly unsavedScoreCount?: number;
  readonly onScoreChange?: (matchId: string, team: "team1" | "team2", value: string) => void;
  readonly courtCount?: number;
  readonly sittingNames?: readonly string[];
  readonly onAddGame?: () => void;
  readonly onSaveAllScores?: () => void;
  readonly onSaveAndStartNextRound?: () => void;
  readonly upcomingProposal?: RoundProposal | null;
  readonly playerNames?: Readonly<Record<string, string>>;
  readonly confirmMatchups?: boolean;
  /** The roster player using this device, when they are on the session roster. */
  readonly viewerPlayerId?: string | null;
  readonly sittingPlayerIds?: readonly string[];
  readonly playCountRows?: readonly PlayCountRow[];
  readonly showFirstServer?: boolean;
}

/** What cancelling this match throws away, for the confirmation dialog. */
export function cancelMatchWarning(match: Pick<MatchScoreEntry, "status" | "team1Score" | "team2Score">): string {
  if (match.status === "completed" && match.team1Score !== null && match.team2Score !== null) {
    return `This removes the ${match.team1Score}–${match.team2Score} result and the rating changes from it. It can't be undone.`;
  }
  return "Nobody on this court gets a result this round. It can't be undone.";
}

/** Why Save & Start is unavailable, in words an organizer can act on; null when it isn't blocked. */
export function isTiedScore(scores: { team1: string; team2: string }): boolean {
  if (scores.team1.trim() === "" || scores.team2.trim() === "") return false;
  return Number(scores.team1) === Number(scores.team2);
}

export function saveAndStartBlocker(
  matches: readonly MatchScoreEntry[],
  getScores: (match: MatchScoreEntry) => { team1: string; team2: string },
  hasScoreErrors: boolean,
): string | null {
  if (hasScoreErrors) return "Fix the score errors above to continue.";
  const needing = matches
    .filter((m) => {
      if (m.status === "cancelled") return false;
      const s = getScores(m);
      const t1 = Number(s.team1);
      const t2 = Number(s.team2);
      return !s.team1 || !s.team2 || !Number.isSafeInteger(t1) || !Number.isSafeInteger(t2) || t1 === t2 || t1 < 0 || t2 < 0;
    })
    .map((m) => m.courtNumber);
  if (needing.length === 0) return null;
  const courts = needing.length === 1
    ? `Court ${needing[0]} needs a score`
    : `Courts ${needing.slice(0, -1).join(", ")} and ${needing.at(-1)} need scores`;
  return `${courts}. Enter ${needing.length === 1 ? "it" : "them"}, or cancel ${needing.length === 1 ? "that game" : "those games"}, to start the next round.`;
}

type ViewerRoundState =
  | { kind: "playing"; match: MatchScoreEntry; team: 1 | 2; partners: readonly string[]; opponents: readonly string[] }
  | { kind: "sitting" }
  | null;

export function getViewerRoundState(
  matches: readonly MatchScoreEntry[],
  viewerPlayerId: string | null | undefined,
  sittingPlayerIds: readonly string[] = [],
): ViewerRoundState {
  if (!viewerPlayerId) return null;
  for (const match of matches) {
    const index1 = match.team1PlayerIds?.indexOf(viewerPlayerId) ?? -1;
    const index2 = match.team2PlayerIds?.indexOf(viewerPlayerId) ?? -1;
    if (index1 >= 0 || index2 >= 0) {
      const team: 1 | 2 = index1 >= 0 ? 1 : 2;
      const ownNames = team === 1 ? match.team1Names : match.team2Names;
      const ownIndex = team === 1 ? index1 : index2;
      return {
        kind: "playing",
        match,
        team,
        partners: ownNames.filter((_, i) => i !== ownIndex),
        opponents: team === 1 ? match.team2Names : match.team1Names,
      };
    }
  }
  return sittingPlayerIds.includes(viewerPlayerId) ? { kind: "sitting" } : null;
}

function ViewerRoundCard({
  roundId,
  state,
  showFirstServer = true,
}: {
  roundId: string;
  state: NonNullable<ViewerRoundState>;
  showFirstServer?: boolean;
}) {
  if (state.kind === "sitting") {
    return (
      <section
        data-testid="viewer-round-card"
        aria-live="polite"
        className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border-[3px] border-black bg-white p-4"
      >
        <div className="min-w-40 flex-1">
          <h2 className="font-display text-3xl font-black uppercase leading-none text-black">You&apos;re sitting out</h2>
          <p className="mt-2 text-sm font-bold text-neutral-800">
            Take a breather. You&apos;ll have priority when the next round is made.
          </p>
        </div>
        <BenchScene onceKey={`bench:${roundId}`} />
      </section>
    );
  }

  const { match, team, partners, opponents } = state;
  const ownScore = team === 1 ? match.team1Score : match.team2Score;
  const otherScore = team === 1 ? match.team2Score : match.team1Score;
  const isFinal = match.status === "completed" && ownScore !== null && otherScore !== null;
  const firstServingTeam =
    showFirstServer && match.status !== "cancelled" && !isFinal ? getFirstServingTeam(match.id) : null;

  return (
    <section
      data-testid="viewer-round-card"
      aria-live="polite"
      className="rounded-2xl border-[3px] border-black bg-accent p-4"
    >
      <h2 className="font-display text-3xl font-black uppercase leading-none text-black">
        You&apos;re on Court {match.courtNumber}
      </h2>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
      <dl className="grid min-w-36 flex-1 grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="font-bold text-black/70">With</dt>
        <dd className="font-black text-black">{partners.length > 0 ? partners.join(" & ") : "Singles"}</dd>
        <dt className="font-bold text-black/70">Vs</dt>
        <dd className="font-black text-black">{opponents.join(" & ")}</dd>
        {firstServingTeam && (
          <>
            <dt className="font-bold text-black/70">Serve</dt>
            <dd className="font-black text-black">
              {firstServingTeam === team ? "Your team serves first" : "Opponents serve first"}
            </dd>
          </>
        )}
      </dl>
      {firstServingTeam && <ServeScene viewerServes={firstServingTeam === team} onceKey={`serve:${match.id}`} />}
      {isFinal && <PaddleTapScene onceKey={`tap:${match.id}`} />}
      </div>
      {match.status === "cancelled" ? (
        <p className="mt-3 text-sm font-bold text-black">This game was cancelled by the organizer.</p>
      ) : isFinal ? (
        <p className="mt-3 text-sm font-black text-black">
          Final · You {ownScore > otherScore ? "won" : "lost"} {ownScore}–{otherScore}
        </p>
      ) : null}
    </section>
  );
}

export function calculateWinnerSelection(
  team: 1 | 2,
  currentScores: { team1: string; team2: string }
): { team1: string; team2: string } {
  if (team === 1) {
    const curT2 = parseInt(currentScores.team2, 10);
    return {
      team1: "11",
      team2: curT2 >= 11 ? "" : currentScores.team2,
    };
  } else {
    const curT1 = parseInt(currentScores.team1, 10);
    return {
      team1: curT1 >= 11 ? "" : currentScores.team1,
      team2: "11",
    };
  }
}

export function getMatchWinnerState(scores: { team1: string; team2: string }): {
  isT1Winner: boolean;
  isT2Winner: boolean;
} {
  const parsedT1 = parseInt(scores.team1, 10);
  const parsedT2 = parseInt(scores.team2, 10);
  return {
    isT1Winner: !isNaN(parsedT1) && (isNaN(parsedT2) ? parsedT1 >= 11 : parsedT1 > parsedT2),
    isT2Winner: !isNaN(parsedT2) && (isNaN(parsedT1) ? parsedT2 >= 11 : parsedT2 > parsedT1),
  };
}

export function ResultsEntryView({
  roundId,
  roundNumber,
  pickledMatchId = null,
  matches,
  fieldErrors = {},
  isPending = false,
  isGeneratingRound = false,
  savingMatchIds,
  onSubmitResult,
  onCancelMatch,
  onNextRound,
  onReshuffleRound,
  onRerollUpcoming,
  canManage = true,
  scoreDrafts = {},
  onScoreChange,
  sittingNames = [],
  onAddGame,
  onSaveAndStartNextRound,
  upcomingProposal,
  playerNames = {},
  confirmMatchups = false,
  viewerPlayerId = null,
  sittingPlayerIds = [],
  playCountRows,
  showFirstServer = true,
}: ResultsEntryViewProps) {
  const [openDrawer, setOpenDrawer] = useState<"stats" | "up_next" | null>(null);
  const autoSaveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    const timers = autoSaveTimers.current;
    return () => {
      Object.values(timers).forEach(clearTimeout);
    };
  }, []);

  const viewerState = getViewerRoundState(matches, viewerPlayerId, sittingPlayerIds);
  const getScores = (match: MatchScoreEntry) => scoreDrafts[match.id] ?? {
    team1: match.team1Score !== null ? String(match.team1Score) : "",
    team2: match.team2Score !== null ? String(match.team2Score) : "",
  };

  const isValidScorePair = (s: { team1: string; team2: string }) => {
    if (!s.team1.trim() || !s.team2.trim()) return false;
    const t1 = Number(s.team1);
    const t2 = Number(s.team2);
    return Number.isSafeInteger(t1) && Number.isSafeInteger(t2) && t1 !== t2 && t1 >= 0 && t2 >= 0;
  };

  const trySubmitScores = (match: MatchScoreEntry, s: { team1: string; team2: string }) => {
    if (autoSaveTimers.current[match.id]) {
      clearTimeout(autoSaveTimers.current[match.id]);
      delete autoSaveTimers.current[match.id];
    }
    if (!canManage || match.status === "cancelled" || !onSubmitResult) return;
    if (savingMatchIds?.has(match.id)) return;
    if (!isValidScorePair(s)) return;
    const t1 = Number(s.team1);
    const t2 = Number(s.team2);
    if (match.status === "completed" && t1 === match.team1Score && t2 === match.team2Score) return;
    onSubmitResult(match.id, t1, t2);
  };

  const scheduleAutoSave = (match: MatchScoreEntry, nextScores: { team1: string; team2: string }) => {
    if (autoSaveTimers.current[match.id]) {
      clearTimeout(autoSaveTimers.current[match.id]);
    }
    if (!isValidScorePair(nextScores)) return;
    autoSaveTimers.current[match.id] = setTimeout(() => {
      trySubmitScores(match, nextScores);
    }, 1100);
  };

  const allMatchesHaveScores = matches.length > 0 && matches.every((m) => {
    if (m.status === "cancelled") return true;
    return isValidScorePair(getScores(m));
  });

  const isSaving = Boolean(savingMatchIds && savingMatchIds.size > 0);
  const hasScoreErrors = matches.some((m) => Boolean(fieldErrors[m.id]) || (m.status !== "cancelled" && isTiedScore(getScores(m))));

  const isSaveAndStartDisabled = !allMatchesHaveScores || hasScoreErrors || isPending || isGeneratingRound || isSaving;
  const saveAndStartBlockedReason = isPending || isGeneratingRound || isSaving
    ? null
    : saveAndStartBlocker(matches, getScores, hasScoreErrors);

  const needingCourts = matches
    .filter((m) => m.status !== "cancelled" && !isValidScorePair(getScores(m)))
    .map((m) => m.courtNumber);

  const conciseProgressHelper = hasScoreErrors
    ? "Fix score errors above"
    : needingCourts.length === 1
    ? `Court ${needingCourts[0]} needs a score`
    : needingCourts.length > 1
    ? `Courts ${needingCourts.join(", ")} need scores`
    : `All courts ready for Round ${roundNumber + 1}!`;

  const courtsDone = matches.map((m) => m.status === "cancelled" || m.status === "completed" || isValidScorePair(getScores(m)));
  const doneCount = courtsDone.filter(Boolean).length;
  const hasUtilityStrip = Boolean(
    (sittingNames && sittingNames.length > 0) ||
    (playCountRows && playCountRows.length > 0) ||
    upcomingProposal
  );

  return (
    <div className="results-entry-view space-y-4 text-black">
      {/* Round Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl md:text-4xl font-black uppercase tracking-tight text-black truncate">
            Round {roundNumber}
          </h1>
          {!canManage && (
            <span className="inline-block px-2 py-0.5 rounded-lg text-xs font-bold text-black bg-accent border border-black shrink-0">
              Live Games
            </span>
          )}
        </div>
        {canManage && (onAddGame || onReshuffleRound) && (
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {onAddGame && (
              <button
                type="button"
                onClick={onAddGame}
                disabled={isPending || isGeneratingRound}
                className="inline-flex min-h-10 sm:min-h-11 items-center justify-center gap-1 px-3 py-2 rounded-xl bg-white border-2 border-black font-bold text-xs sm:text-sm leading-tight text-center text-black shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer touch-manipulation select-none"
              >
                <span>+ Add Game</span>
              </button>
            )}
            {onReshuffleRound && (
              <button
                type="button"
                onClick={onReshuffleRound}
                disabled={isPending || isGeneratingRound}
                data-testid="reshuffle-matchups-button"
                className="inline-flex min-h-10 sm:min-h-11 items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white border-2 border-black font-bold text-xs sm:text-sm leading-tight text-center text-black shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer touch-manipulation select-none"
              >
                <ShuffleIcon className="h-3.5 w-3.5 shrink-0" />
                <span>Reshuffle</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* The viewer's own assignment, pinned above the courts for players */}
      {!canManage && viewerState && (
        <ViewerRoundCard
          key={`${roundNumber}-${viewerState.kind}`}
          roundId={roundId}
          state={viewerState}
          showFirstServer={showFirstServer}
        />
      )}

      {/* Single Compact Utility Strip */}
      {hasUtilityStrip && (
        <div
          data-testid="sitting-out-panel"
          className="bg-surface border-2 border-black rounded-xl overflow-hidden"
        >
          <div className="px-3 py-2 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 min-w-0 text-xs">
              <span className="font-bold text-neutral-600 shrink-0">Sitting:</span>
              <span className="font-black text-black truncate">
                {sittingNames && sittingNames.length > 0 ? sittingNames.join(", ") : "None"}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {playCountRows && playCountRows.length > 0 && (
                <button
                  type="button"
                  aria-expanded={openDrawer === "stats"}
                  onClick={() => setOpenDrawer((prev) => (prev === "stats" ? null : "stats"))}
                  className={`relative inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border-[1.5px] border-black text-xs font-bold cursor-pointer touch-manipulation transition-colors before:absolute before:-inset-y-2 before:inset-x-0 before:content-[''] ${
                    openDrawer === "stats" ? "bg-black text-accent" : "bg-white text-black hover:bg-neutral-50"
                  }`}
                >
                  <span>Stats</span>
                  <ChevronDownIcon className={`h-3 w-3 transition-transform ${openDrawer === "stats" ? "rotate-180" : ""}`} />
                </button>
              )}
              {upcomingProposal && (
                <button
                  type="button"
                  aria-expanded={openDrawer === "up_next"}
                  onClick={() => setOpenDrawer((prev) => (prev === "up_next" ? null : "up_next"))}
                  className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border-[1.5px] border-black text-xs font-bold cursor-pointer touch-manipulation transition-colors before:absolute before:-inset-y-2 before:inset-x-0 before:content-[''] ${
                    openDrawer === "up_next" ? "bg-black text-accent" : "bg-white text-black hover:bg-neutral-50"
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-accent border border-black shrink-0" />
                  <span>Up Next (R{roundNumber + 1})</span>
                  <ChevronDownIcon className={`h-3 w-3 transition-transform ${openDrawer === "up_next" ? "rotate-180" : ""}`} />
                </button>
              )}
            </div>
          </div>

          {/* Inline Collapsible Stats Drawer */}
          {openDrawer === "stats" && playCountRows && playCountRows.length > 0 && (
            <div className="border-t border-divider px-3 py-2.5 bg-white">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-divider text-left text-[11px] font-black uppercase tracking-wider text-neutral-500">
                    <th className="py-1 pr-2">Player</th>
                    <th className="py-1 px-2 text-right">Played</th>
                    <th className="py-1 pl-2 text-right">Sat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider">
                  {playCountRows.map((row) => {
                    const isViewer = Boolean(viewerPlayerId && row.playerId === viewerPlayerId);
                    return (
                      <tr key={row.playerId} className={isViewer ? "bg-accent/20 font-black" : ""}>
                        <td className="py-1.5 pr-2 font-bold text-black">
                          {playerNames[row.playerId] ?? row.playerId}
                          {isViewer && <span className="ml-1.5 text-[10px] font-black uppercase text-neutral-600">(You)</span>}
                        </td>
                        <td className="py-1.5 px-2 text-right font-bold tabular-nums">{row.played}</td>
                        <td className="py-1.5 pl-2 text-right font-bold tabular-nums text-neutral-600">{row.sat}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Inline Collapsible Up Next Drawer */}
          {openDrawer === "up_next" && upcomingProposal && (
            <div data-testid="upcoming-lineup-preview" className="border-t border-divider px-3 py-2.5 bg-white space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-neutral-500">
                  Round {roundNumber + 1} Lineup Preview
                </span>
                {onRerollUpcoming && (
                  <button
                    type="button"
                    onClick={onRerollUpcoming}
                    className="relative min-h-8 px-1.5 text-xs font-black text-black underline hover:no-underline cursor-pointer touch-manipulation before:absolute before:-inset-y-1.5 before:-inset-x-1 before:content-['']"
                  >
                    Reroll R{roundNumber + 1}
                  </button>
                )}
              </div>
              <div className="divide-y divide-divider">
                {upcomingProposal.courts.map((c) => (
                  <div key={c.courtNumber} className="py-1.5 text-xs">
                    <span className="font-black text-black">Court {c.courtNumber}: </span>
                    <span className="font-semibold text-neutral-800">
                      {c.team1.map((id) => playerNames[id] ?? id).join(" & ")} vs{" "}
                      {c.team2.map((id) => playerNames[id] ?? id).join(" & ")}
                    </span>
                  </div>
                ))}
              </div>
              {upcomingProposal.sitting.length > 0 && (
                <p className="text-xs font-semibold text-neutral-600 pt-1 border-t border-divider">
                  <span className="font-bold">Sitting Next: </span>
                  {upcomingProposal.sitting.map((id) => playerNames[id] ?? id).join(", ")}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Courts scoring grid */}
      <div
        className={
          matches.length === 1
            ? "grid grid-cols-1 max-w-2xl lg:max-w-3xl mx-auto gap-4"
            : matches.length === 2
            ? "grid grid-cols-1 md:grid-cols-2 max-w-5xl xl:max-w-6xl mx-auto gap-4 lg:gap-5"
            : "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        }
      >
        {matches.map((match) => {
          const matchScores = getScores(match);
          const err = fieldErrors[match.id];
          const isTie = isTiedScore(matchScores);
          const isCancelled = match.status === "cancelled";
          const isCompleted = match.status === "completed";
          const isMatchSaving = isPending || Boolean(savingMatchIds?.has(match.id));
          const isSingles = match.team1Names.length === 1 && match.team2Names.length === 1;
          const isViewerTeam1 = Boolean(viewerPlayerId && match.team1PlayerIds?.includes(viewerPlayerId));
          const isViewerTeam2 = Boolean(viewerPlayerId && match.team2PlayerIds?.includes(viewerPlayerId));
          const firstServingTeam =
            showFirstServer && !isCancelled && !isCompleted ? getFirstServingTeam(match.id) : null;

          const hasRecordedResult = !isCancelled && isCompleted;
          const { isT1Winner, isT2Winner } = getMatchWinnerState(matchScores);

          const handleSelectWinner = (team: 1 | 2) => {
            if (!canManage || isCancelled || isMatchSaving) return;
            const next = calculateWinnerSelection(team, matchScores);
            if (next.team1 !== matchScores.team1) {
              onScoreChange?.(match.id, "team1", next.team1);
            }
            if (next.team2 !== matchScores.team2) {
              onScoreChange?.(match.id, "team2", next.team2);
            }
            if (isValidScorePair(next)) {
              if (autoSaveTimers.current[match.id]) {
                clearTimeout(autoSaveTimers.current[match.id]);
              }
              trySubmitScores(match, next);
            }
          };

          const handleTeamScoreChange = (team: "team1" | "team2", val: string) => {
            onScoreChange?.(match.id, team, val);
            const nextScores = { ...matchScores, [team]: val };
            scheduleAutoSave(match, nextScores);
          };

          const renderTeamRow = (team: 1 | 2) => {
            const teamNames = team === 1 ? match.team1Names : match.team2Names;
            const isViewer = team === 1 ? isViewerTeam1 : isViewerTeam2;
            const isServing = firstServingTeam === team;
            const scoreVal = team === 1 ? matchScores.team1 : matchScores.team2;
            const isWinner = (team === 1 ? isT1Winner : isT2Winner) && !isCancelled && !isTie;
            const bgClass = team === 1 ? "bg-team-1" : "bg-team-2";

            return (
              <div
                data-viewer-team={isViewer ? "true" : undefined}
                className={`flex flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl ${bgClass} transition-[transform,background-color,box-shadow,border-color,color,opacity] ${
                  isWinner && hasRecordedResult ? "ring-2 ring-black" : isServing ? "ring-1 ring-black" : ""
                }`}
              >
                <div className="min-w-0 flex-1 flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-bold text-black break-words">
                    {teamNames.map((name, idx) => (
                      <React.Fragment key={`${name}-${idx}`}>
                        {idx > 0 && <span className="text-neutral-500 font-semibold"> &amp; </span>}
                        <span className="text-black">{name}</span>
                      </React.Fragment>
                    ))}
                  </span>
                  {isViewer && (
                    <span className="rounded bg-black px-1.5 py-0.5 text-[10px] font-black uppercase text-accent shrink-0">
                      YOU
                    </span>
                  )}
                  {isServing && (
                    <span
                      data-testid={`court-${match.courtNumber}-team-${team}-server`}
                      className="rounded-md border border-black/25 bg-white px-1.5 py-0.5 text-[11px] font-bold text-black shrink-0"
                    >
                      Serves first
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {canManage ? (
                    <input
                      type="number"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      min={0}
                      max={99}
                      aria-label={`Court ${match.courtNumber} Team ${team} score`}
                      disabled={isCancelled}
                      value={scoreVal}
                      onChange={(e) => handleTeamScoreChange(team === 1 ? "team1" : "team2", e.target.value)}
                      onBlur={() => trySubmitScores(match, matchScores)}
                      placeholder="–"
                      className="min-w-12 w-12 min-h-9 py-1 bg-white border-[1.5px] border-black text-black rounded-lg text-base font-display font-black text-center focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20 disabled:opacity-40"
                    />
                  ) : (
                    <FlipScore
                      value={scoreVal}
                      empty={<span className="text-xs font-bold text-neutral-600 italic px-1">In Play</span>}
                    />
                  )}
                  {canManage && !isCancelled && (
                    <button
                      type="button"
                      onClick={() => handleSelectWinner(team)}
                      disabled={isMatchSaving}
                      data-testid={`court-${match.courtNumber}-team-${team}-winner-button`}
                      aria-label={`Select Court ${match.courtNumber} Team ${team} as Winner`}
                      className={`relative inline-flex min-h-9 py-1.5 items-center justify-center gap-1 px-2.5 rounded-lg border-[1.5px] border-black text-xs font-bold leading-tight transition-colors cursor-pointer touch-manipulation shrink-0 disabled:opacity-40 before:absolute before:-inset-y-1 before:inset-x-0 before:content-[''] ${
                        isWinner
                          ? "bg-black text-accent"
                          : "bg-warning hover:bg-yellow-400 text-black"
                      }`}
                    >
                      <WinnerCrown isWinner={isWinner} />
                      <span>{isWinner ? "Won" : "Win"}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          };

          return (
            <div
              key={match.id}
              data-testid={`court-match-${match.courtNumber}`}
              className={`border-2 rounded-2xl p-4 space-y-2.5 transition-[background-color,border-color,opacity] ${
                isCancelled
                  ? "bg-neutral-100 opacity-60 border-neutral-400"
                  : hasRecordedResult
                  ? "bg-emerald-50 border-emerald-600"
                  : "bg-surface border-black"
              }`}
            >
              {/* Card Header */}
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-divider">
                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                  <span className="font-display text-xl sm:text-2xl font-black uppercase text-black">
                    Court {match.courtNumber}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {isCancelled && <Badge variant="muted">{isSingles ? "Unrecorded" : "Cancelled"}</Badge>}
                  {isMatchSaving && !isCancelled ? (
                    <span
                      role="status"
                      aria-live="polite"
                      className="inline-flex items-center gap-1 rounded-lg bg-warning border border-black px-2 py-0.5 text-xs font-bold text-black"
                    >
                      Saving…
                    </span>
                  ) : hasRecordedResult && !isCancelled ? (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 border border-emerald-700 px-2 py-0.5 text-xs font-bold text-emerald-900">
                      ✓ Recorded
                    </span>
                  ) : null}
                  {canManage && !isCancelled && onCancelMatch && (
                    <button
                      type="button"
                      onClick={() => onCancelMatch(match.id)}
                      disabled={isMatchSaving}
                      aria-label="Cancel match"
                      className="relative min-h-8 px-2 py-1 text-xs font-bold text-red-700 hover:underline cursor-pointer touch-manipulation disabled:opacity-40 before:absolute before:-inset-y-1.5 before:-inset-x-1 before:content-['']"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>

              {/* Single-Row Team Scoring Zones */}
              <div className="space-y-2">
                {renderTeamRow(1)}
                {renderTeamRow(2)}
              </div>

              {/* Error message */}
              {isTie && !isCancelled && canManage && !err && (
                <div role="alert" data-testid={`tie-warning-${match.courtNumber}`} className="p-2 rounded-lg bg-warning border-[1.5px] border-black text-black font-bold text-xs">
                  Pickleball matches cannot end in a tie. Change one of the scores.
                </div>
              )}
              {err && (
                <div role="alert" className="p-2 rounded-lg bg-danger border-[1.5px] border-black text-black font-bold text-xs">
                  {err}
                </div>
              )}

              {/* Match Timestamps */}
              {isCompleted && (match.startedAt || match.completedAt) && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold text-neutral-600 pt-1 border-t border-divider">
                  {match.startedAt && (
                    <ClientTime
                      date={match.startedAt}
                      prefix={<span className="text-neutral-700 font-black">Started: </span>}
                    />
                  )}
                  {match.completedAt && (
                    <ClientTime
                      date={match.completedAt}
                      prefix={<span className="text-neutral-700 font-black">Finished: </span>}
                    />
                  )}
                </div>
              )}

              {pickledMatchId === match.id && isCompleted && isPickleScore(match.team1Score, match.team2Score) && (
                <PickleCelebration key={match.id} />
              )}
            </div>
          );
        })}
      </div>

      {/* Single-Row Sticky Round Progress Footer */}
      {canManage && (
        <div className="mobile-action-bar session-fixed-action-bar px-3 py-2.5 sm:px-4 sm:py-3 bg-surface border-t-2 border-black">
          <div className="w-full flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-[11px] font-black uppercase tracking-wider text-neutral-600">
                  Round Progress
                </span>
                <span className="rounded-md bg-neutral-200 px-1.5 py-0.5 text-[11px] font-bold text-black">
                  {doneCount} of {matches.length} done
                </span>
                <RoundBalls done={courtsDone} />
              </div>
              {saveAndStartBlockedReason ? (
                <p
                  id="save-start-blocked-reason"
                  data-testid="save-start-blocked-reason"
                  role="status"
                  className="text-xs font-bold text-neutral-700 truncate mt-0.5"
                >
                  {conciseProgressHelper}
                </p>
              ) : (
                <p className="text-xs font-bold text-emerald-800 truncate mt-0.5">
                  All courts ready for Round {roundNumber + 1}!
                </p>
              )}
            </div>
            {(onSaveAndStartNextRound || onNextRound) && (
              <button
                type="button"
                disabled={isSaveAndStartDisabled}
                aria-describedby={saveAndStartBlockedReason ? "save-start-blocked-reason" : undefined}
                onClick={() => {
                  const startFn = onSaveAndStartNextRound ?? onNextRound;
                  startFn?.();
                }}
                data-testid="save-and-start-next-round-button"
                title={
                  confirmMatchups
                    ? `Save all scores and review Round ${roundNumber + 1} matchups`
                    : `Save all scores and start Round ${roundNumber + 1}`
                }
                className={`min-h-11 py-2 px-3.5 rounded-xl border-2 text-xs sm:text-sm font-black leading-tight text-center shrink-0 touch-manipulation transition-[transform,background-color,box-shadow,border-color,color,opacity] ${
                  isSaveAndStartDisabled
                    ? "bg-neutral-200 text-neutral-500 border-neutral-400 cursor-not-allowed"
                    : "bg-accent hover:bg-accent-hover text-black border-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 cursor-pointer"
                }`}
              >
                <span className="sr-only">Next Round</span>
                {isGeneratingRound
                  ? <RoundGenerationIndicator />
                  : confirmMatchups
                  ? `Review R${roundNumber + 1} →`
                  : `Save & Start R${roundNumber + 1} →`}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
