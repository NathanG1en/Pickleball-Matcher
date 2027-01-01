"use client";

import React, { useState } from "react";
import { SessionHighlights } from "@/components/sessions/session-highlights";
import { SessionNameEditor } from "@/components/sessions/session-name-editor";
import {
  CompletedSessionEmptyState,
  PersonalSessionSummaryCard,
  SessionGroupBadge,
  SessionStandingsCard,
  SessionTimeRange,
} from "@/components/sessions/session-summary-parts";
import { Badge } from "@/components/ui";
import { ClientDate } from "@/components/ui/client-date-time";
import { RellyMascot } from "@/components/ui/relly-mascot";
import { computeViewerRatingChange } from "@/lib/domain/rating-display";
import type { AttendanceRecord, PlayerRecord, SessionRecord, StartedRoundRecord } from "@/lib/domain/types";
import { buildSessionPlayerStats, formatElapsed, viewerSessionStat } from "@/lib/sessions/session-stats";
import { toTitleCase } from "@/lib/utils/format-name";

export interface CompletedSessionViewProps {
  readonly groupId: string;
  readonly groupName?: string;
  readonly session: SessionRecord;
  readonly attendance: readonly AttendanceRecord[];
  readonly players: readonly PlayerRecord[];
  readonly rounds: readonly StartedRoundRecord[];
  readonly playerNames: Readonly<Record<string, string>>;
  readonly currentViewerPlayerId: string | null;
  readonly initialSessionName: string;
  readonly sessionName: string | null;
  readonly canEditSessionName: boolean;
  readonly onRenamed: (name: string) => void;
  /** One match card in the round list. */
  readonly renderMatch: (round: StartedRoundRecord, match: StartedRoundRecord["matches"][number]) => React.ReactNode;
}

/** A finished session: its header, stat bar, the viewer's summary, highlights, standings and every round. */
export function CompletedSessionView({
  groupId,
  groupName,
  session,
  attendance,
  players,
  rounds,
  playerNames,
  currentViewerPlayerId,
  initialSessionName,
  sessionName,
  canEditSessionName,
  onRenamed,
  renderMatch,
}: CompletedSessionViewProps) {
  const [roundsFilter, setRoundsFilter] = useState<"all" | "my_games">("all");
  const [showAllRounds, setShowAllRounds] = useState(false);

  const countedSessionRounds = rounds.filter(
    (sr) =>
      sr.round.status !== "cancelled" &&
      sr.matches.some((m) => m.status !== "cancelled"),
  );
  const completedSessionMatches = rounds.reduce(
    (acc, r) => acc + r.matches.filter((m) => m.status === "completed").length,
    0,
  );
  const cancelledSessionMatches = rounds.reduce(
    (acc, r) => acc + r.matches.filter((m) => m.status === "cancelled").length,
    0,
  );

  const sessionPlayerStats = buildSessionPlayerStats(attendance, players, rounds);
  const viewerSessionStats = viewerSessionStat(sessionPlayerStats, currentViewerPlayerId, players);
  // The viewer's rating before their first rated game and after their last one this session.
  const viewerRatingChange = computeViewerRatingChange(rounds, currentViewerPlayerId);
  const durationFormatted =
    session.endedAt && session.startedAt ? formatElapsed(session.startedAt, session.endedAt) : null;

  return (
    <div className="space-y-6" data-testid="completed-session-full-view">
      {/* Unboxed Header */}
      <header className={`min-w-0 space-y-1.5 ${!viewerSessionStats ? "pr-24" : ""}`.trim()}>
        {groupName && <SessionGroupBadge groupName={groupName} />}
        <SessionNameEditor
          groupId={groupId}
          sessionId={session.id}
          initialName={initialSessionName}
          canEdit={canEditSessionName}
          headingTag="h1"
          className="font-display text-3xl sm:text-4xl font-black uppercase text-black tracking-tight leading-none"
          onRenamed={(newName) => onRenamed(newName)}
        />
        {sessionName && (
          <p className="text-sm font-bold text-neutral-800">
            <ClientDate
              date={session.startedAt}
              options={{
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
              }}
            />
          </p>
        )}
        <SessionTimeRange
          startedAt={session.startedAt}
          endedAt={session.endedAt}
          durationFormatted={durationFormatted}
        />
      </header>

      {/* Compact 4-Column Stat Bar */}
      <div className="relative">
        {!viewerSessionStats && (
          <RellyMascot
            pose="peek"
            size="sm"
            hideExclamation
            playbackMode="hover"
            className="absolute -top-[64px] right-4 z-10"
          />
        )}
        <div className="grid grid-cols-4 rounded-2xl border-2 border-black bg-white divide-x-2 divide-black/10 overflow-hidden text-center py-3">
          <div className="px-2">
            <span className="font-display text-xl sm:text-2xl font-black text-black block leading-none">
              {session.courtCount}
            </span>
            <span className="text-[11px] sm:text-xs font-bold text-neutral-500 uppercase tracking-wider mt-1 block">
              {session.courtCount === 1 ? "Court" : "Courts"}
            </span>
          </div>
          <div className="px-2">
            <span className="font-display text-xl sm:text-2xl font-black text-black block leading-none">
              {countedSessionRounds.length}
            </span>
            <span className="text-[11px] sm:text-xs font-bold text-neutral-500 uppercase tracking-wider mt-1 block">
              {countedSessionRounds.length === 1 ? "Round" : "Rounds"}
            </span>
          </div>
          <div className="px-2">
            <span className="font-display text-xl sm:text-2xl font-black text-black block leading-none">
              {completedSessionMatches}
            </span>
            <span className="text-[11px] sm:text-xs font-bold text-neutral-500 uppercase tracking-wider mt-1 block">
              {completedSessionMatches === 1 ? "Game" : "Games"}
            </span>
            {cancelledSessionMatches > 0 && (
              <span className="text-[10px] font-bold text-neutral-500 block mt-0.5">
                {cancelledSessionMatches} cancelled
              </span>
            )}
          </div>
          <div className="px-2">
            <span className="font-display text-xl sm:text-2xl font-black text-black block leading-none">
              {sessionPlayerStats.length}
            </span>
            <span className="text-[11px] sm:text-xs font-bold text-neutral-500 uppercase tracking-wider mt-1 block">
              {sessionPlayerStats.length === 1 ? "Player" : "Players"}
            </span>
          </div>
        </div>
      </div>

      {/* Personal Session View (when a player is signed in) */}
      {viewerSessionStats && (
        <PersonalSessionSummaryCard
          stats={viewerSessionStats}
          ratingChange={viewerRatingChange}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Sidebar Column (Right on desktop, first in mobile flow: Highlights & Standings) */}
        <div className="lg:col-span-5 xl:col-span-4 min-w-0 space-y-6 order-1 lg:order-2">
          <SessionHighlights rounds={rounds} players={players} />

          {/* Standings Card */}
          <SessionStandingsCard
            stats={sessionPlayerStats}
            className="bg-white border-2 border-black rounded-2xl sm:rounded-3xl p-5 sm:p-6 space-y-4"
          />
        </div>

        {/* Primary Column (Left on desktop: Flattened Rounds) */}
        <div className="lg:col-span-7 xl:col-span-8 min-w-0 space-y-6 order-2 lg:order-1">
          {(() => {
            const INITIAL_VISIBLE_ROUNDS = 3;
            const filteredRounds =
              roundsFilter === "my_games" && currentViewerPlayerId
                ? rounds
                    .map((sr) => ({
                      ...sr,
                      matches: sr.matches.filter(
                        (m) =>
                          m.status !== "cancelled" &&
                          (sr.matchPlayers ?? []).some(
                            (mp) => mp.matchId === m.id && mp.playerId === currentViewerPlayerId,
                          ),
                      ),
                    }))
                    .filter((sr) => sr.matches.length > 0)
                : rounds;
            const visibleRounds = showAllRounds
              ? filteredRounds
              : filteredRounds.slice(0, INITIAL_VISIBLE_ROUNDS);
            const hasMoreRounds = filteredRounds.length > INITIAL_VISIBLE_ROUNDS;

            return (
              <section className="space-y-5" data-testid="session-rounds-section">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="inline-block w-1.5 h-6 rounded-full bg-accent border border-black shrink-0"
                        aria-hidden="true"
                      />
                      <h2 className="font-display text-2xl font-black uppercase tracking-tight text-black leading-none">
                        Rounds
                      </h2>
                    </div>
                    <p className="text-xs font-bold text-neutral-700 pl-4">
                      {completedSessionMatches} completed game{completedSessionMatches === 1 ? "" : "s"} across {countedSessionRounds.length} round{countedSessionRounds.length === 1 ? "" : "s"}
                    </p>
                  </div>
                  {rounds.length > 0 && currentViewerPlayerId && (
                    <div
                      className="inline-flex rounded-xl border-2 border-black bg-white p-0.5"
                      role="group"
                      aria-label="Filter rounds"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setRoundsFilter("all");
                          setShowAllRounds(false);
                        }}
                        aria-pressed={roundsFilter === "all"}
                        className={`px-3 py-1 rounded-lg text-xs font-black transition-colors cursor-pointer ${
                          roundsFilter === "all"
                            ? "bg-black text-white"
                            : "text-neutral-600 hover:text-black"
                        }`}
                      >
                        All ({countedSessionRounds.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRoundsFilter("my_games");
                          setShowAllRounds(false);
                        }}
                        aria-pressed={roundsFilter === "my_games"}
                        className={`px-3 py-1 rounded-lg text-xs font-black transition-colors cursor-pointer ${
                          roundsFilter === "my_games"
                            ? "bg-black text-white"
                            : "text-neutral-600 hover:text-black"
                        }`}
                      >
                        My Games
                      </button>
                    </div>
                  )}
                </div>

                {rounds.length === 0 ? (
                  <CompletedSessionEmptyState message="No rounds played in this session." />
                ) : filteredRounds.length === 0 ? (
                  <CompletedSessionEmptyState message="You didn't play in any rounds this session." />
                ) : (
                  <div className="space-y-6">
                    {visibleRounds.map((sr) => (
                      <div key={sr.round.id} className="space-y-3">
                        <div className="flex items-center gap-3">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-black text-white font-display text-sm font-black uppercase tracking-wider shrink-0">
                            Round {sr.round.roundNumber}
                          </span>
                          <div className="h-[2px] flex-1 bg-black/20" aria-hidden="true" />
                          {sr.round.status !== "completed" && (
                            <Badge variant="warning">In Progress</Badge>
                          )}
                        </div>

                        {roundsFilter === "all" && (sr.sits ?? []).length > 0 && (
                          <p className="text-xs font-bold text-neutral-600">
                            Sitting out:{" "}
                            {(sr.sits ?? [])
                              .map((s) => toTitleCase(playerNames[s.playerId] ?? s.playerId))
                              .join(", ")}
                          </p>
                        )}

                        <div className="space-y-2.5">
                          {sr.matches.map((m) => renderMatch(sr, m))}
                        </div>
                      </div>
                    ))}

                    {hasMoreRounds && (
                      <button
                        type="button"
                        onClick={() => setShowAllRounds((prev) => !prev)}
                        className="w-full py-3 px-4 rounded-2xl border-2 border-black bg-white font-display text-sm font-black uppercase tracking-wider text-black shadow-[3px_3px_0_#000] hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
                      >
                        {showAllRounds
                          ? "Show Fewer Rounds"
                          : `Show All ${filteredRounds.length} Rounds`}
                      </button>
                    )}
                  </div>
                )}
              </section>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
