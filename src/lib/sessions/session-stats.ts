import { formatSessionDuprDelta } from "@/lib/domain/rating-display";
import type { AttendanceRecord, PlayerRecord, StartedRoundRecord } from "@/lib/domain/types";
import type { RellyPose } from "@/lib/mascot/relly-motion";

/** One player's record for a session, as the standings and the personal summary show it. */
export interface SessionPlayerStat {
  readonly id: string;
  readonly name: string;
  readonly gamesPlayed: number;
  readonly wins: number;
  readonly losses: number;
  /** Wins as a whole percentage of games played; 0 with no games. */
  readonly winRate: number;
}

/** Time between two instants as "45m" or "1h 5m", never less than one minute. */
export function formatElapsed(start: Date | string, end: Date | string): string {
  const diffMinutes = Math.max(1, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000));
  const hours = Math.floor(diffMinutes / 60);
  const mins = diffMinutes % 60;
  return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
}

/**
 * Every player who attended (unless since removed from the roster), played or sat out a round,
 * with their completed games, wins and losses, sorted by wins, then win rate, then name.
 * A tied game counts as played but is neither a win nor a loss.
 */
export function buildSessionPlayerStats(
  attendance: readonly AttendanceRecord[],
  players: readonly PlayerRecord[],
  rounds: readonly StartedRoundRecord[],
): SessionPlayerStat[] {
  const attendeePlayerIds = new Set<string>();
  for (const att of attendance) {
    const player = players.find((p) => p.id === att.playerId);
    if (player && !player.active) continue;
    attendeePlayerIds.add(att.playerId);
  }
  for (const sr of rounds) {
    for (const mp of sr.matchPlayers ?? []) attendeePlayerIds.add(mp.playerId);
    for (const sit of sr.sits ?? []) attendeePlayerIds.add(sit.playerId);
  }

  return Array.from(attendeePlayerIds)
    .map((pId) => {
      const player = players.find((p) => p.id === pId);
      let gamesPlayed = 0;
      let wins = 0;
      let losses = 0;

      for (const sr of rounds) {
        for (const m of sr.matches) {
          if (m.status !== "completed" || m.team1Score === null || m.team2Score === null) continue;
          const mp = (sr.matchPlayers ?? []).find((entry) => entry.matchId === m.id && entry.playerId === pId);
          if (!mp) continue;
          gamesPlayed += 1;
          if ((mp.team === 1 && m.team1Score > m.team2Score) || (mp.team === 2 && m.team2Score > m.team1Score)) {
            wins += 1;
          } else if ((mp.team === 1 && m.team1Score < m.team2Score) || (mp.team === 2 && m.team2Score < m.team1Score)) {
            losses += 1;
          }
        }
      }

      return {
        id: pId,
        name: player?.name ?? pId,
        gamesPlayed,
        wins,
        losses,
        winRate: gamesPlayed > 0 ? Math.round((wins / gamesPlayed) * 100) : 0,
      };
    })
    .sort((a, b) => b.wins - a.wins || b.winRate - a.winRate || a.name.localeCompare(b.name));
}

/** The viewer's line from the standings, or an empty record when they played no part. */
export function viewerSessionStat(
  stats: readonly SessionPlayerStat[],
  viewerPlayerId: string | null,
  players: readonly PlayerRecord[],
): SessionPlayerStat | null {
  if (!viewerPlayerId) return null;
  return (
    stats.find((stat) => stat.id === viewerPlayerId) ?? {
      id: viewerPlayerId,
      name: players.find((p) => p.id === viewerPlayerId)?.name ?? "You",
      gamesPlayed: 0,
      wins: 0,
      losses: 0,
      winRate: 0,
    }
  );
}

/** Pick Relly's pose for the viewer's completed session card based on rating delta and record. */
export function getSessionSummaryRellyPose(
  stats: { readonly wins: number; readonly losses: number; readonly gamesPlayed: number },
  ratingChange: { readonly before: number; readonly after: number } | null,
): RellyPose {
  if (stats.gamesPlayed === 0) return "wave";

  if (ratingChange) {
    const { isPositive, isNegative } = formatSessionDuprDelta(ratingChange.after - ratingChange.before);
    if (isPositive) return "celebrate";
    if (isNegative) return "tired";
  }

  if (stats.wins > stats.losses) return "celebrate";
  if (stats.losses > stats.wins) return "tired";
  return "wave";
}
