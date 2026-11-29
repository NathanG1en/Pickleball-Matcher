"use client";

import { useMemo } from "react";
import Link from "next/link";
import type { GroupOrganizerRecord, PlayerRecord } from "@/lib/domain/types";
import { formatDupr } from "@/lib/domain/rating-display";
import { usePlayerPreview } from "./player-preview-provider";

export function GroupLeaderboard({
  players,
  organizers,
}: {
  players: readonly PlayerRecord[];
  organizers: readonly GroupOrganizerRecord[];
}) {
  const playerPreview = usePlayerPreview();
  const sortedPlayers = useMemo(() => {
    return [...players].sort((a, b) => {
      if (b.rating !== a.rating) return b.rating - a.rating;
      return (b.ratedGamesPlayed ?? 0) - (a.ratedGamesPlayed ?? 0) || a.name.localeCompare(b.name);
    });
  }, [players]);

  if (players.length === 0) {
    return (
      <div className="rounded-2xl border-[3px] border-black bg-white p-6 text-center space-y-2">
        <p className="text-sm font-bold text-neutral-600">No players on the roster yet.</p>
      </div>
    );
  }

  return (
    <section aria-label="Group leaderboard" className="rounded-2xl border-[3px] border-black bg-white overflow-hidden min-w-0">
      <ul className="divide-y divide-neutral-200" data-testid="group-leaderboard-list">
        {sortedPlayers.map((player, index) => {
          const rank = index + 1;
          const organizer = player.accountId ? organizers.find((o) => o.accountId === player.accountId) : undefined;
          const playerUsername = player.username || organizer?.username;
          const gamesCount = player.ratedGamesPlayed ?? 0;

          return (
            <li
              key={player.id}
              onClick={() => playerPreview?.openPlayerPreview(player)}
              className={`flex items-center justify-between gap-3 px-4 py-3.5 cursor-pointer transition-colors ${
                rank === 1 ? "bg-[#f7fee7] hover:bg-[#ecfccb]" : "bg-white hover:bg-neutral-50"
              }`}
              data-testid={`leaderboard-row-${player.name}`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {/* Rank Badge */}
                <div
                  className={`w-9 h-9 rounded-xl border-2 border-black flex items-center justify-center text-sm font-black shrink-0 ${
                    rank === 1
                      ? "bg-[#ccff00] text-black"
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
                    {organizer && (
                      <span
                        className={`rounded-md border-2 border-black px-1.5 py-0.2 text-[10px] font-bold whitespace-nowrap shrink-0 ${
                          organizer.isHost ? "bg-[#fde047]" : "bg-[#bae6fd]"
                        }`}
                      >
                        {organizer.isHost ? "Host" : "Org"}
                      </span>
                    )}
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

              {/* DUPR Rating */}
              <div className="shrink-0 text-right">
                <div className="text-sm sm:text-base font-black text-black font-mono">
                  {formatDupr(player.rating)}
                </div>
                <div className="text-[11px] font-bold text-neutral-500">
                  DUPR
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
