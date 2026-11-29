"use client";

import { useMemo } from "react";
import Link from "next/link";
import type { GroupOrganizerRecord, PlayerRecord } from "@/lib/domain/types";
import { formatDupr } from "@/lib/domain/rating-display";
import { TrophyIcon, UserRoundIcon } from "@/components/ui/icons";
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
      <div className="rounded-2xl border-2 border-black bg-white p-6 text-center space-y-2">
        <p className="text-sm font-bold text-neutral-600">No players on the roster yet.</p>
      </div>
    );
  }

  return (
    <section aria-label="Group leaderboard" className="space-y-3 rounded-2xl border-2 border-black bg-white p-4 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg border-2 border-black bg-[#fde047] flex items-center justify-center shrink-0">
            <TrophyIcon className="w-4 h-4 text-black" />
          </div>
          <h2 className="font-display text-xl font-black uppercase text-black">
            Leaderboard
          </h2>
        </div>
        <span className="text-xs font-bold text-neutral-600">
          Ranked by DUPR rating
        </span>
      </div>

      <ul className="divide-y-2 divide-neutral-200 rounded-xl border-2 border-black bg-[#FFFDF7] px-3.5" data-testid="group-leaderboard-list">
        {sortedPlayers.map((player, index) => {
          const rank = index + 1;
          const organizer = player.accountId ? organizers.find((o) => o.accountId === player.accountId) : undefined;
          const playerUsername = player.username || organizer?.username;
          const initials = player.name
            .split(" ")
            .map((n) => n[0])
            .filter(Boolean)
            .slice(0, 2)
            .join("")
            .toUpperCase();

          return (
            <li
              key={player.id}
              onClick={() => playerPreview?.openPlayerPreview(player)}
              className="flex items-center justify-between gap-3 py-3 cursor-pointer hover:bg-neutral-100/60 transition-colors"
              data-testid={`leaderboard-row-${player.name}`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {/* Rank Badge */}
                <div
                  className={`w-7 h-7 rounded-lg border-2 border-black flex items-center justify-center text-xs font-black shrink-0 ${
                    rank === 1
                      ? "bg-[#fde047] text-black"
                      : rank === 2
                      ? "bg-neutral-200 text-black"
                      : rank === 3
                      ? "bg-[#fed7aa] text-black"
                      : "bg-white text-neutral-600"
                  }`}
                >
                  {rank}
                </div>

                {/* Avatar */}
                <div className="w-8 h-8 rounded-full border-2 border-black bg-white flex items-center justify-center font-black text-xs text-black shrink-0 select-none">
                  {initials || <UserRoundIcon className="w-4 h-4 text-black" />}
                </div>

                {/* Name & Handle */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-1.5 min-w-0">
                    <span className="truncate text-sm sm:text-base font-black text-black">
                      {player.name}
                    </span>
                    {playerUsername && (
                      <Link
                        href={`/players/${encodeURIComponent(playerUsername)}`}
                        onClick={(e) => e.stopPropagation()}
                        className="truncate text-xs font-bold text-neutral-600 hover:text-black hover:underline cursor-pointer shrink"
                      >
                        @{playerUsername}
                      </Link>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-neutral-600 flex-wrap mt-0.5">
                    <span>{player.ratedGamesPlayed ?? 0} {(player.ratedGamesPlayed ?? 0) === 1 ? "game" : "games"}</span>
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
                </div>
              </div>

              {/* Rating */}
              <div className="shrink-0 text-right">
                <span className="inline-flex items-center px-2 py-0.5 rounded-lg border-2 border-black bg-[#ccff00] text-xs font-mono font-black text-black shadow-[1px_1px_0px_0px_#000]">
                  {formatDupr(player.rating)}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

