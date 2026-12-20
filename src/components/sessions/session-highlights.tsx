"use client";

import React, { useCallback, useId, useMemo, useRef, useState } from "react";
import { getSessionHighlights, type ClosestGame } from "@/lib/domain/session-highlights";
import type { PlayerRecord, StartedRoundRecord } from "@/lib/domain/types";
import { toTitleCase } from "@/lib/utils/format-name";

const MAX_INLINE_NAMES = 2;

interface PlayerWinLoss {
  wins: number;
  losses: number;
  winRate: number;
}

type ExpandedDetail = "tied" | "most_wins" | "most_partners" | null;

function getPlayerWinLossMap(
  rounds: readonly StartedRoundRecord[],
  excludedMatchIds?: ReadonlySet<string>,
): Map<string, PlayerWinLoss> {
  const counts = new Map<string, { wins: number; losses: number }>();

  for (const { round, matches, matchPlayers } of rounds) {
    if (round.status === "cancelled") continue;
    for (const match of matches) {
      const { team1Score, team2Score } = match;
      if (
        match.status !== "completed" ||
        excludedMatchIds?.has(match.id) ||
        team1Score === null ||
        team2Score === null ||
        team1Score === team2Score
      ) {
        continue;
      }
      const participants = (matchPlayers ?? []).filter((mp) => mp.matchId === match.id);
      const team1Won = team1Score > team2Score;
      for (const mp of participants) {
        const entry = counts.get(mp.playerId) ?? { wins: 0, losses: 0 };
        if ((mp.team === 1 && team1Won) || (mp.team === 2 && !team1Won)) {
          entry.wins += 1;
        } else {
          entry.losses += 1;
        }
        counts.set(mp.playerId, entry);
      }
    }
  }

  const result = new Map<string, PlayerWinLoss>();
  for (const [playerId, { wins, losses }] of counts) {
    const played = wins + losses;
    result.set(playerId, {
      wins,
      losses,
      winRate: played > 0 ? Math.round((wins / played) * 100) : 0,
    });
  }
  return result;
}

export function SessionHighlights({
  rounds,
  players,
  excludedMatchIds,
}: {
  readonly rounds: readonly StartedRoundRecord[];
  readonly players: readonly PlayerRecord[];
  readonly excludedMatchIds?: ReadonlySet<string>;
}) {
  const headingId = useId();
  const trackRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [expandedDetail, setExpandedDetail] = useState<ExpandedDetail>(null);

  const highlights = useMemo(
    () => getSessionHighlights(rounds, excludedMatchIds),
    [rounds, excludedMatchIds],
  );
  const winLossMap = useMemo(
    () => getPlayerWinLossMap(rounds, excludedMatchIds),
    [rounds, excludedMatchIds],
  );

  const names = useMemo(
    () => new Map(players.map((player) => [player.id, toTitleCase(player.name)])),
    [players],
  );

  const sortedNameList = (ids: readonly string[]) =>
    ids.map((id) => names.get(id) ?? "Former Player").sort((a, b) => a.localeCompare(b));

  const formatNames = (ids: readonly string[], separator = " · ") =>
    sortedNameList(ids).join(separator);

  const formatWinnerFirst = (game: ClosestGame) => {
    const team1Won = game.team1Score > game.team2Score;
    const winnerScore = team1Won ? game.team1Score : game.team2Score;
    const loserScore = team1Won ? game.team2Score : game.team1Score;
    const winnerIds = team1Won ? game.team1 : game.team2;
    const loserIds = team1Won ? game.team2 : game.team1;
    const winnerNames = formatNames(winnerIds, " & ") || "Team 1";
    const loserNames = formatNames(loserIds, " & ") || "Team 2";
    const margin = Math.abs(game.team1Score - game.team2Score);
    return {
      score: `${winnerScore}–${loserScore}`,
      matchup: `${winnerNames} def. ${loserNames}`,
      margin,
    };
  };

  const closest = highlights.closestGames[0];

  const cardCount =
    (closest ? 1 : 0) +
    (highlights.mostWins ? 1 : 0) +
    (highlights.mostPartners ? 1 : 0);

  const handleScroll = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const cards = Array.from(track.children) as HTMLElement[];
    if (cards.length === 0) return;

    const trackLeft = track.getBoundingClientRect().left;
    let bestIdx = 0;
    let bestDistance = Infinity;
    cards.forEach((card, idx) => {
      const dist = Math.abs(card.getBoundingClientRect().left - trackLeft);
      if (dist < bestDistance) {
        bestDistance = dist;
        bestIdx = idx;
      }
    });
    setActiveIndex(bestIdx);
  }, []);

  const scrollToCard = useCallback((idx: number) => {
    const track = trackRef.current;
    if (!track) return;
    const cards = Array.from(track.children) as HTMLElement[];
    const first = cards[0];
    const target = cards[idx];
    if (!first || !target) return;
    track.scrollTo({
      left: target.offsetLeft - first.offsetLeft,
      behavior: "smooth",
    });
    setActiveIndex(idx);
  }, []);

  const toggleDetail = (detail: Exclude<ExpandedDetail, null>) => {
    setExpandedDetail((prev) => (prev === detail ? null : detail));
  };

  if (!closest) return null;

  const closestInfo = formatWinnerFirst(closest);
  const tiedMatches = highlights.closestGames.slice(1);

  const mostWinsNames = highlights.mostWins ? sortedNameList(highlights.mostWins.playerIds) : [];
  const mostWinsExtraCount = Math.max(0, mostWinsNames.length - MAX_INLINE_NAMES);
  const mostWinsRecord =
    highlights.mostWins && highlights.mostWins.playerIds.length === 1
      ? winLossMap.get(highlights.mostWins.playerIds[0]!)
      : undefined;

  const mostPartnersNames = highlights.mostPartners ? sortedNameList(highlights.mostPartners.playerIds) : [];
  const mostPartnersExtraCount = Math.max(0, mostPartnersNames.length - MAX_INLINE_NAMES);

  return (
    <section
      aria-labelledby={headingId}
      data-testid="session-highlights"
      className="space-y-3 text-[#111] min-w-0"
    >
      <div className="space-y-1">
        <div className="flex items-center gap-2.5">
          <span
            className="inline-block w-1.5 h-6 rounded-full bg-[#C6F832] border border-[#111] shrink-0"
            aria-hidden="true"
          />
          <h2
            id={headingId}
            className="font-display text-2xl font-black uppercase tracking-tight text-black leading-none"
          >
            Highlights
          </h2>
        </div>
        <p className="text-xs font-bold text-neutral-700 pl-4">
          Top moments from {highlights.completedGames} completed game{highlights.completedGames === 1 ? "" : "s"}
        </p>
      </div>

      {/* Apple-Native Peek Carousel */}
      <div
        ref={trackRef}
        onScroll={handleScroll}
        className="flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar -mx-4 px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0 pb-2 scroll-pl-4 sm:scroll-pl-6 lg:scroll-pl-0"
      >
        {/* Card 1: NAIL-BITER */}
        <article
          data-testid="highlight-closest-game"
          className="w-[84%] shrink-0 snap-start rounded-[18px] border-2 border-[#111] shadow-[4px_4px_0_#111] bg-gradient-to-br from-[#bae6fd] to-[#c7d2fe] p-4 flex flex-col justify-between min-h-[128px] text-[#111]"
        >
          <div className="space-y-1.5">
            <h3 className="text-[11px] font-black uppercase tracking-widest text-[#111]/70">
              Nail-Biter
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-display text-3xl font-black tabular-nums leading-none">
                {closestInfo.score}
              </p>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-black bg-white/85 border border-[#111]">
                +{closestInfo.margin} pt{closestInfo.margin === 1 ? "" : "s"}
              </span>
            </div>
            <p className="text-sm font-bold leading-snug break-words">
              {closestInfo.matchup}
            </p>
          </div>

          {tiedMatches.length > 0 && (
            <button
              type="button"
              onClick={() => toggleDetail("tied")}
              aria-expanded={expandedDetail === "tied"}
              data-testid="toggle-tied-matches"
              className="mt-2 inline-flex items-center gap-1 text-xs font-black underline underline-offset-4 cursor-pointer self-start text-[#111] hover:opacity-75"
            >
              +{tiedMatches.length} tied match{tiedMatches.length === 1 ? "" : "es"} ›
            </button>
          )}
        </article>

        {/* Card 2: MOST WINS */}
        {highlights.mostWins && (
          <article
            data-testid="highlight-most-wins"
            className="w-[84%] shrink-0 snap-start rounded-[18px] border-2 border-[#111] shadow-[4px_4px_0_#111] bg-gradient-to-br from-[#fef08a] to-[#fed7aa] p-4 flex flex-col justify-between min-h-[128px] text-[#111]"
          >
            <div className="space-y-1.5">
              <h3 className="text-[11px] font-black uppercase tracking-widest text-[#111]/70">
                Most Wins
              </h3>
              <p className="font-display text-3xl font-black leading-tight break-words">
                {mostWinsNames.slice(0, MAX_INLINE_NAMES).join(" · ")}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5">
              <p className="text-sm font-bold text-[#111]/85">
                {mostWinsRecord
                  ? `${mostWinsRecord.wins}W – ${mostWinsRecord.losses}L · ${mostWinsRecord.winRate}% win rate`
                  : `${highlights.mostWins.count} win${highlights.mostWins.count === 1 ? "" : "s"} each`}
              </p>
              {mostWinsExtraCount > 0 && (
                <button
                  type="button"
                  onClick={() => toggleDetail("most_wins")}
                  aria-expanded={expandedDetail === "most_wins"}
                  data-testid="toggle-more-wins"
                  className="inline-flex items-center gap-1 text-xs font-black underline underline-offset-4 cursor-pointer text-[#111] hover:opacity-75"
                >
                  +{mostWinsExtraCount} more player{mostWinsExtraCount === 1 ? "" : "s"} ›
                </button>
              )}
            </div>
          </article>
        )}

        {/* Card 3: MOST PARTNERS */}
        {highlights.mostPartners && (
          <article
            data-testid="highlight-most-partners"
            className="w-[84%] shrink-0 snap-start rounded-[18px] border-2 border-[#111] shadow-[4px_4px_0_#111] bg-gradient-to-br from-[#d9f99d] to-[#a7f3d0] p-4 flex flex-col justify-between min-h-[128px] text-[#111]"
          >
            <div className="space-y-1.5">
              <h3 className="text-[11px] font-black uppercase tracking-widest text-[#111]/70">
                Most Partners
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-display text-3xl font-black leading-none">
                  {highlights.mostPartners.count} Partner{highlights.mostPartners.count === 1 ? "" : "s"}
                </p>
                {highlights.mostPartners.playerIds.length > 1 && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-black bg-white/85 border border-[#111]">
                    {highlights.mostPartners.playerIds.length}-Way Tie
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5">
              <p className="text-sm font-bold leading-snug break-words">
                {mostPartnersNames.slice(0, MAX_INLINE_NAMES).join(" · ")}
              </p>
              {mostPartnersExtraCount > 0 && (
                <button
                  type="button"
                  onClick={() => toggleDetail("most_partners")}
                  aria-expanded={expandedDetail === "most_partners"}
                  data-testid="toggle-more-partners"
                  className="inline-flex items-center gap-1 text-xs font-black underline underline-offset-4 cursor-pointer text-[#111] hover:opacity-75"
                >
                  +{mostPartnersExtraCount} more player{mostPartnersExtraCount === 1 ? "" : "s"} ›
                </button>
              )}
            </div>
          </article>
        )}
      </div>

      {/* iOS-Style Page Control */}
      {cardCount > 1 && (
        <div
          className="flex items-center justify-center gap-1.5"
          role="group"
          aria-label="Highlight card pagination"
        >
          {Array.from({ length: cardCount }, (_, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => scrollToCard(idx)}
                aria-label={`Show highlight ${idx + 1} of ${cardCount}`}
                aria-pressed={isActive}
                className="p-1 cursor-pointer flex items-center justify-center"
              >
                <span
                  className={
                    isActive
                      ? "block h-[6px] w-[18px] rounded-full bg-[#111] transition-[transform,background-color,box-shadow,border-color,color,opacity] duration-200"
                      : "block h-[6px] w-[6px] rounded-full bg-black/25 hover:bg-black/45 transition-[transform,background-color,box-shadow,border-color,color,opacity] duration-200"
                  }
                />
              </button>
            );
          })}
        </div>
      )}

      {/* Expandable Extra Info Drawer */}
      {expandedDetail === "tied" && tiedMatches.length > 0 && (
        <div
          data-testid="tied-matches-drawer"
          className="rounded-2xl border-2 border-[#111] bg-white p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-black">
              Tied {closestInfo.margin}-point matches
            </h3>
            <button
              type="button"
              onClick={() => setExpandedDetail(null)}
              aria-label="Close tied matches"
              className="text-xs font-bold text-neutral-600 hover:text-black underline cursor-pointer"
            >
              Close
            </button>
          </div>
          <ul className="space-y-1.5 text-xs font-bold text-neutral-800">
            {tiedMatches.map((game) => {
              const info = formatWinnerFirst(game);
              return (
                <li key={game.id} className="break-words">
                  <span className="font-black text-black tabular-nums">{info.score}</span>
                  {" · "}
                  {info.matchup}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {expandedDetail === "most_wins" && highlights.mostWins && mostWinsExtraCount > 0 && (
        <div
          data-testid="highlight-extra-drawer"
          className="rounded-2xl border-2 border-[#111] bg-white p-4 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-black">
              All Most Wins ({highlights.mostWins.count} win{highlights.mostWins.count === 1 ? "" : "s"} each)
            </h3>
            <button
              type="button"
              onClick={() => setExpandedDetail(null)}
              aria-label="Close extra players"
              className="text-xs font-bold text-neutral-600 hover:text-black underline cursor-pointer"
            >
              Close
            </button>
          </div>
          <p className="text-xs font-bold text-neutral-800 break-words">
            {mostWinsNames.join(" · ")}
          </p>
        </div>
      )}

      {expandedDetail === "most_partners" && highlights.mostPartners && mostPartnersExtraCount > 0 && (
        <div
          data-testid="highlight-extra-drawer"
          className="rounded-2xl border-2 border-[#111] bg-white p-4 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-black">
              All Most Partners ({highlights.mostPartners.count} partner{highlights.mostPartners.count === 1 ? "" : "s"} each)
            </h3>
            <button
              type="button"
              onClick={() => setExpandedDetail(null)}
              aria-label="Close extra players"
              className="text-xs font-bold text-neutral-600 hover:text-black underline cursor-pointer"
            >
              Close
            </button>
          </div>
          <p className="text-xs font-bold text-neutral-800 break-words">
            {mostPartnersNames.join(" · ")}
          </p>
        </div>
      )}
    </section>
  );
}
