"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { SessionOptionsMenu } from "@/components/sessions/session-options-menu";
import { formatSessionDate } from "@/lib/utils/date";
import { useHydrated } from "@/lib/utils/hydration";
import { ClientTime } from "@/components/ui/client-date-time";

import type { PlayerRecord } from "@/lib/domain/types";
import { usePlayerPreview } from "./player-preview-provider";
import { SessionSummarySheet } from "./session-summary-sheet";

export interface PastSessionMatchData {
  readonly id: string;
  readonly courtNumber: number;
  readonly team1Names: readonly string[];
  readonly team2Names: readonly string[];
  readonly team1PlayerIds?: readonly string[];
  readonly team2PlayerIds?: readonly string[];
  readonly team1Score: number | null;
  readonly team2Score: number | null;
  readonly status: "pending" | "completed" | "cancelled";
  readonly completedAt?: string | null;
}

export interface PastSessionRoundData {
  readonly id: string;
  readonly roundNumber: number;
  readonly status: "started" | "completed" | "cancelled";
  readonly matches: readonly PastSessionMatchData[];
  readonly sittingNames: readonly string[];
  readonly sittingPlayerIds?: readonly string[];
  readonly startedAt?: string | null;
  readonly completedAt?: string | null;
}

export interface PastSessionData {
  readonly id: string;
  readonly courtCount: number;
  readonly currentRoundNumber: number;
  readonly status: "active" | "completed";
  readonly startedAt: string;
  readonly endedAt: string | null;
  readonly rounds: readonly PastSessionRoundData[];
  readonly totalGames: number;
  readonly type?: "regular" | "open_play";
  readonly name?: string | null;
}

export interface PastSessionsListProps {
  readonly groupId: string;
  readonly sessions: readonly PastSessionData[];
  readonly players?: readonly PlayerRecord[];
  readonly isOrganizer?: boolean;
  readonly initialExpandedSessionIds?: Record<string, boolean>;
}

export function PastSessionsList({
  groupId,
  sessions,
  players = [],
  isOrganizer = false,
  initialExpandedSessionIds,
}: PastSessionsListProps) {
  const isHydrated = useHydrated();
  const playerPreview = usePlayerPreview();
  const [expandedSessionIds, setExpandedSessionIds] = useState<Record<string, boolean>>(
    initialExpandedSessionIds ?? {},
  );
  const [renamedSessionNames, setRenamedSessionNames] = useState<Record<string, string>>({});
  const [summarySession, setSummarySession] = useState<PastSessionData | null>(null);

  const playerById = React.useMemo(() => {
    const map = new Map<string, PlayerRecord>();
    for (const p of players) {
      map.set(p.id, p);
    }
    return map;
  }, [players]);

  const playerByName = React.useMemo(() => {
    const map = new Map<string, PlayerRecord>();
    for (const p of players) {
      if (!map.has(p.name)) {
        map.set(p.name, p);
      }
    }
    return map;
  }, [players]);

  const renderTappablePlayers = (
    names: readonly string[],
    playerIds: readonly string[] | undefined,
    separator: string,
    fallback: string,
  ) => {
    if (names.length === 0) return fallback;
    return names.map((name, idx) => {
      const pId = playerIds?.[idx];
      const matchedPlayer = (pId ? playerById.get(pId) : undefined) ?? playerByName.get(name);
      return (
        <React.Fragment key={`${name}-${idx}`}>
          {idx > 0 && separator}
          {matchedPlayer && playerPreview ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                playerPreview.openPlayerPreview(matchedPlayer);
              }}
              className="hover:underline cursor-pointer text-left"
            >
              {name}
            </button>
          ) : (
            name
          )}
        </React.Fragment>
      );
    });
  };

  const toggleExpand = (sessionId: string) => {
    setExpandedSessionIds((prev) => ({
      ...prev,
      [sessionId]: !prev[sessionId],
    }));
  };

  if (sessions.length === 0) {
    return <p className="text-sm font-bold text-neutral-600" data-testid="past-sessions-list">No sessions played yet.</p>;
  }

  return (
    <>
    <div className="divide-y divide-neutral-200" data-testid="past-sessions-list">
      {sessions.map((session) => {
        const isExpanded = Boolean(expandedSessionIds[session.id]);
        const currentName = renamedSessionNames[session.id] ?? session.name;
        const formattedDate = isHydrated ? formatSessionDate(session.startedAt) : "";

        return (
          <div key={session.id} className="py-3.5 space-y-3" data-testid={`past-session-item-${session.id}`}>
            {/* Session Header Row */}
            <div className="flex items-center justify-between gap-3">
              <div
                className="flex-1 cursor-pointer select-none min-w-0"
                onClick={() => toggleExpand(session.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleExpand(session.id);
                  }
                }}
                aria-expanded={isExpanded}
                aria-label={currentName ? `${currentName} · ${formattedDate}` : `Session from ${formattedDate}`}
              >
                <span suppressHydrationWarning className="font-black text-black text-sm sm:text-base block truncate">
                  {currentName ? `${currentName} · ${formattedDate}` : formattedDate}
                </span>
                <span className="text-xs font-bold text-neutral-600 block mt-0.5">
                  {session.type === "open_play"
                    ? `${session.totalGames} game${session.totalGames !== 1 ? "s" : ""}`
                    : `${session.courtCount} court${session.courtCount > 1 ? "s" : ""} · ${session.rounds.length} round${session.rounds.length !== 1 ? "s" : ""} · ${session.totalGames} game${session.totalGames !== 1 ? "s" : ""}`}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSummarySession(session)}
                  data-testid={`open-session-summary-${session.id}`}
                  className="px-2.5 py-1 rounded-lg text-xs sm:text-sm font-black text-black hover:bg-neutral-100 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Summary →
                </button>
                {/* Downward Arrow to expand */}
                <button
                  type="button"
                  onClick={() => toggleExpand(session.id)}
                  className="p-1.5 text-black hover:translate-y-0.5 transition-transform cursor-pointer"
                  aria-label={isExpanded ? `Collapse games for ${formattedDate}` : `Expand games for ${formattedDate}`}
                  data-testid={`expand-session-arrow-${session.id}`}
                >
                  <svg
                    className={`w-4 h-4 text-black transition-transform duration-200 ${
                      isExpanded ? "rotate-180" : ""
                    }`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {isOrganizer && (
                  <SessionOptionsMenu
                    groupId={groupId}
                    sessionId={session.id}
                    sessionName={currentName}
                    sessionDate={session.startedAt}
                    redirectTo={`/g/${groupId}`}
                    dataTestId={`session-options-menu-button-${session.id}`}
                    onRenamed={(newName) => {
                      setRenamedSessionNames((prev) => ({
                        ...prev,
                        [session.id]: newName,
                      }));
                    }}
                  />
                )}
              </div>
            </div>

            {/* Expanded Content: Categorized by Rounds, Sized to fit 5 games with scrolling */}
            {isExpanded && (
              <div
                className="session-summary-expand bg-neutral-50 border-2 border-black rounded-2xl p-4 space-y-4"
                data-testid={`expanded-session-content-${session.id}`}
              >
                {session.rounds.length === 0 ? (
                  <p className="text-xs font-bold text-neutral-600 py-1">No games played in this session.</p>
                ) : (
                  /* Container sized to fit approximately 5 games and scrollable */
                  <div
                    className="max-h-[390px] overflow-y-auto space-y-3.5 pr-1.5 scrollbar-thin"
                    data-testid={`session-games-scroll-container-${session.id}`}
                  >
                    {session.type === "open_play" ? (
                      <div className="space-y-2">
                        {session.rounds.flatMap((r) => r.matches).map((m, idx) => {
                          const isT1Winner =
                            m.team1Score !== null &&
                            m.team2Score !== null &&
                            m.team1Score > m.team2Score;
                          const isT2Winner =
                            m.team1Score !== null &&
                            m.team2Score !== null &&
                            m.team2Score > m.team1Score;

                          return (
                            <div
                              key={m.id}
                              className="p-3 bg-[#FFFDF7] border-2 border-black rounded-xl text-xs space-y-1.5"
                              data-testid={`match-card-${m.id}`}
                            >
                              <div className="flex items-center justify-between text-xs font-bold text-neutral-600">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span>Game {idx + 1}</span>
                                  {m.status === "completed" && m.completedAt && (
                                    <span className="text-xs font-bold text-neutral-600 normal-case flex items-center gap-1">
                                      <span>•</span>
                                      <ClientTime date={m.completedAt} />
                                    </span>
                                  )}
                                </div>
                                {m.status === "completed" &&
                                m.team1Score !== null &&
                                m.team2Score !== null ? (
                                  <span className="font-mono font-black text-black">
                                    {m.team1Score} – {m.team2Score}
                                  </span>
                                ) : (
                                  <Badge
                                    variant={m.status === "cancelled" ? "muted" : "warning"}
                                    className="text-xs py-0 px-1.5"
                                  >
                                    {m.status === "cancelled" ? "Cancelled" : "In Play"}
                                  </Badge>
                                )}
                              </div>

                              <div className="space-y-1 pt-0.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={`truncate font-bold ${
                                      isT1Winner ? "font-black text-black" : "text-neutral-800"
                                    }`}
                                  >
                                    {renderTappablePlayers(m.team1Names, m.team1PlayerIds, " & ", "Team 1")}
                                  </span>
                                  <span
                                    className={`font-mono text-xs px-2 py-0.5 rounded border-2 border-black font-black flex-shrink-0 ${
                                      isT1Winner
                                        ? "bg-[#ccff00] text-black"
                                        : "bg-neutral-100 text-neutral-800"
                                    }`}
                                  >
                                    {m.team1Score ?? 0}
                                  </span>
                                </div>

                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={`truncate font-bold ${
                                      isT2Winner ? "font-black text-black" : "text-neutral-800"
                                    }`}
                                  >
                                    {renderTappablePlayers(m.team2Names, m.team2PlayerIds, " & ", "Team 2")}
                                  </span>
                                  <span
                                    className={`font-mono text-xs px-2 py-0.5 rounded border-2 border-black font-black flex-shrink-0 ${
                                      isT2Winner
                                        ? "bg-[#ccff00] text-black"
                                        : "bg-neutral-100 text-neutral-800"
                                    }`}
                                  >
                                    {m.team2Score ?? 0}
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      session.rounds.map((round) => (
                        <div key={round.id} className="space-y-2" data-testid={`round-section-${round.roundNumber}`}>
                          <div className="flex items-center justify-between text-xs font-bold text-neutral-600 bg-[#FFFDF7] px-3.5 py-1.5 rounded-xl border-2 border-black/20">
                            <span>Round {round.roundNumber}</span>
                            <span className="text-xs font-bold text-neutral-600">
                              {round.matches.length} game{round.matches.length !== 1 ? "s" : ""}
                            </span>
                          </div>

                          {round.sittingNames.length > 0 && (
                            <p className="text-xs font-bold text-neutral-600 pl-1">
                              Sitting out: {renderTappablePlayers(round.sittingNames, round.sittingPlayerIds, ", ", "")}
                            </p>
                          )}

                          <div className="space-y-2">
                            {round.matches.map((m) => {
                              const isT1Winner =
                                m.team1Score !== null &&
                                m.team2Score !== null &&
                                m.team1Score > m.team2Score;
                              const isT2Winner =
                                m.team1Score !== null &&
                                m.team2Score !== null &&
                                m.team2Score > m.team1Score;

                              return (
                                <div
                                  key={m.id}
                                  className="p-3 bg-[#FFFDF7] border-2 border-black rounded-xl text-xs space-y-1.5"
                                  data-testid={`match-card-${m.id}`}
                                >
                                  <div className="flex items-center justify-between text-xs font-bold text-neutral-600">
                                    <span>Court {m.courtNumber}</span>
                                    {m.status === "completed" &&
                                    m.team1Score !== null &&
                                    m.team2Score !== null ? (
                                      <span className="font-mono font-black text-black">
                                        {m.team1Score} – {m.team2Score}
                                      </span>
                                    ) : (
                                      <Badge
                                        variant={m.status === "cancelled" ? "muted" : "warning"}
                                        className="text-xs py-0 px-1.5"
                                      >
                                        {m.status === "cancelled" ? "Cancelled" : "In Play"}
                                      </Badge>
                                    )}
                                  </div>

                                  <div className="space-y-1 pt-0.5">
                                    <div className="flex items-center justify-between gap-2">
                                      <span
                                        className={`truncate font-bold ${
                                          isT1Winner ? "font-black text-black" : "text-neutral-800"
                                        }`}
                                      >
                                        {renderTappablePlayers(m.team1Names, m.team1PlayerIds, " & ", "Team 1")}
                                      </span>
                                      <span
                                        className={`font-mono text-xs px-2 py-0.5 rounded border-2 border-black font-black flex-shrink-0 ${
                                          isT1Winner
                                            ? "bg-[#ccff00] text-black"
                                            : "bg-neutral-100 text-neutral-800"
                                        }`}
                                      >
                                        {m.team1Score ?? 0}
                                      </span>
                                    </div>

                                    <div className="flex items-center justify-between gap-2">
                                      <span
                                        className={`truncate font-bold ${
                                          isT2Winner ? "font-black text-black" : "text-neutral-800"
                                        }`}
                                      >
                                        {renderTappablePlayers(m.team2Names, m.team2PlayerIds, " & ", "Team 2")}
                                      </span>
                                      <span
                                        className={`font-mono text-xs px-2 py-0.5 rounded border-2 border-black font-black flex-shrink-0 ${
                                          isT2Winner
                                            ? "bg-[#ccff00] text-black"
                                            : "bg-neutral-100 text-neutral-800"
                                        }`}
                                      >
                                        {m.team2Score ?? 0}
                                      </span>
                                    </div>
                                  </div>

                                  {m.status === "completed" && (round.startedAt || m.completedAt || round.completedAt) && (
                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold text-neutral-600 pt-1 border-t border-neutral-100">
                                      {round.startedAt && (
                                        <ClientTime
                                          date={round.startedAt}
                                          prefix={<span className="text-neutral-700 font-black">Started: </span>}
                                        />
                                      )}
                                      {(m.completedAt ?? round.completedAt) && (
                                        <ClientTime
                                          date={m.completedAt ?? round.completedAt!}
                                          prefix={<span className="text-neutral-700 font-black">Finished: </span>}
                                        />
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* Fully expandable: Link to full session page */}
                <div className="pt-2 border-t-2 border-black/10 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-neutral-600">
                    Started {formattedDate} · {session.rounds.length} round{session.rounds.length !== 1 ? "s" : ""} · {session.totalGames} game{session.totalGames !== 1 ? "s" : ""}
                  </span>
                  <Link
                    href={`/g/${groupId}/sessions/${session.id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black hover:bg-neutral-800 text-white text-sm font-bold shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] transition-transform active:translate-x-0.5 active:translate-y-0.5 shrink-0"
                    data-testid={`view-full-session-link-${session.id}`}
                  >
                    <span>View Full Session</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>

    <SessionSummarySheet
      isOpen={Boolean(summarySession)}
      onClose={() => setSummarySession(null)}
      groupId={groupId}
      session={summarySession}
    />
    </>
  );
}
