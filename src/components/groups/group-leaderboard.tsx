"use client";

import { useMemo, useRef } from "react";
import Link from "next/link";
import type { GroupOrganizerRecord, PlayerRecord } from "@/lib/domain/types";
import {
  getGroupLeaderboardPlayers,
  getGroupLeaderboardRankMap,
  MIN_GROUP_LEADERBOARD_GAMES,
} from "@/lib/domain/leaderboard";
import { formatDupr } from "@/lib/domain/rating-display";
import { useLeaderboardMoves } from "@/components/moments/use-leaderboard-moves";
import { canViewGroupPlayerDetails } from "./player-preview-sheet";
import { usePlayerPreview } from "./player-preview-provider";

export function GroupLeaderboard({
  players,
  organizers,
  currentAccountId,
  isGroupMember = true,
  groupId,
}: {
  players: readonly PlayerRecord[];
  organizers: readonly GroupOrganizerRecord[];
  currentAccountId?: string | null;
  isGroupMember?: boolean;
  /** Remembers the order last seen on this device, so rows can slide to their new places. */
  groupId?: string;
}) {
  const playerPreview = usePlayerPreview();
  const sortedPlayers = useMemo(() => getGroupLeaderboardPlayers(players), [players]);
  const rankByPlayerId = useMemo(() => getGroupLeaderboardRankMap(players), [players]);
  const listRef = useRef<HTMLUListElement>(null);
  useLeaderboardMoves(listRef, groupId, sortedPlayers.map((player) => player.id).join(","));

  if (players.length === 0) {
    return (
      <div className="rounded-2xl border-[3px] border-black bg-white p-6 text-center space-y-2">
        <p className="text-sm font-bold text-neutral-600">No players on the roster yet.</p>
      </div>
    );
  }

  if (sortedPlayers.length === 0) {
    return (
      <div
        className="rounded-2xl border-[3px] border-black bg-white p-6 text-center space-y-1.5"
        data-testid="group-leaderboard-empty"
      >
        <p className="text-sm font-black text-black">No players on the leaderboard yet.</p>
        <p className="text-xs font-bold text-neutral-600">
          Play at least {MIN_GROUP_LEADERBOARD_GAMES} games to qualify for the leaderboard.
        </p>
      </div>
    );
  }

  const hasUnqualifiedPlayers = sortedPlayers.length < players.length;

  return (
    <section aria-label="Group leaderboard" className="rounded-2xl border-[3px] border-black bg-white overflow-hidden min-w-0">
      <ul ref={listRef} className="divide-y divide-neutral-200" data-testid="group-leaderboard-list">
        {sortedPlayers.map((player, index) => {
          const rank = rankByPlayerId.get(player.id) ?? index + 1;
          const organizer = player.accountId ? organizers.find((o) => o.accountId === player.accountId) : undefined;
          const playerUsername = player.username || organizer?.username;
          const gamesCount = player.ratedGamesPlayed ?? 0;
          const showRating = canViewGroupPlayerDetails(player, currentAccountId, isGroupMember);

          return (
            <li
              key={player.id}
              data-player-id={player.id}
              onClick={() => playerPreview?.openPlayerPreview(player)}
              className={`flex items-center justify-between gap-3 px-4 py-3.5 cursor-pointer touch-manipulation transition-colors ${
                rank === 1
                  ? "bg-lime-50 [@media(hover:hover)]:hover:bg-lime-100 active:bg-lime-100"
                  : "bg-white [@media(hover:hover)]:hover:bg-neutral-50 active:bg-neutral-100"
              }`}
              data-testid={`leaderboard-row-${player.name}`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {/* Rank Badge */}
                <div
                  className={`w-9 h-9 rounded-xl border-2 border-black flex items-center justify-center text-sm font-black shrink-0 ${
                    rank === 1
                      ? "bg-accent text-black"
                      : "bg-white text-black"
                  }`}
                >
                  #{rank}
                </div>

                {/* Name & Metadata */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-1.5 min-w-0">
                    <span className="truncate text-sm sm:text-base font-black text-black">
                      {player.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-neutral-600 flex-wrap mt-0.5">
                    <span>{gamesCount} {gamesCount === 1 ? "game" : "games"}</span>
                    {playerUsername && (
                      <>
                        <span aria-hidden="true">·</span>
                        <Link
                          href={`/players/${encodeURIComponent(playerUsername)}`}
                          onClick={(e) => e.stopPropagation()}
                          className="truncate hover:text-black hover:underline cursor-pointer shrink"
                        >
                          @{playerUsername}
                        </Link>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Rating */}
              <div className="shrink-0 text-right">
                <div className="text-sm sm:text-base font-black text-black font-mono">
                  {showRating ? formatDupr(player.rating) : "—"}
                </div>
                <div className="text-[11px] font-bold text-neutral-500">
                  Rating
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {hasUnqualifiedPlayers && (
        <p className="px-4 py-2.5 text-xs font-bold text-neutral-500 border-t border-neutral-200 bg-neutral-50/60">
          Minimum {MIN_GROUP_LEADERBOARD_GAMES} games required to appear on the leaderboard.
        </p>
      )}
    </section>
  );
}
