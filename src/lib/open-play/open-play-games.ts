import type { AttendanceRecord, MatchRecord, PlayerRecord, SessionRecord, StartedRoundRecord } from "@/lib/domain/types";
import { detectDuplicateMatchPairs, type PotentialDuplicatePair } from "@/lib/sessions/duplicate-games";
import { formatElapsed } from "@/lib/sessions/session-stats";

/**
 * The open play screen's view of its games (#233): every game recorded in the session, who
 * played on which side, the standings and the viewer's own time there. All pure, so the screen
 * only holds state and renders.
 */

/** A game with its players' ids and names, in the order they were recorded. */
export type OpenPlayGame = MatchRecord & {
  readonly team1PlayerIds: string[];
  readonly team2PlayerIds: string[];
  readonly team1Names: string[];
  readonly team2Names: string[];
};

export interface NumberedGame {
  readonly match: OpenPlayGame;
  /** 1-based position among the session's games, kept when the list is filtered. */
  readonly gameNumber: number;
}

export interface OpenPlayStanding {
  readonly id: string;
  readonly name: string;
  readonly gamesPlayed: number;
  readonly wins: number;
  readonly losses: number;
  readonly winRate: number;
}

/**
 * The server's rounds, keeping games recorded here that the server hasn't returned yet. Those
 * are added to the first round. With no server rounds the local copy stays while it has such
 * games (the same array, so nothing re-renders).
 */
export function mergeServerGames(
  serverRounds: readonly StartedRoundRecord[],
  localRounds: readonly StartedRoundRecord[],
): readonly StartedRoundRecord[] {
  const serverMatchIds = new Set(serverRounds.flatMap((sr) => sr.matches.map((m) => m.id)));
  const pendingLocalMatches = localRounds.flatMap((sr) => sr.matches.filter((m) => !serverMatchIds.has(m.id)));
  const pendingLocalMatchPlayers = localRounds.flatMap((sr) => sr.matchPlayers.filter((mp) => !serverMatchIds.has(mp.matchId)));
  if (serverRounds.length > 0) {
    return serverRounds.map((sr, idx) =>
      idx === 0
        ? {
            ...sr,
            matches: [...sr.matches, ...pendingLocalMatches],
            matchPlayers: [...sr.matchPlayers, ...pendingLocalMatchPlayers],
          }
        : sr,
    );
  }
  return pendingLocalMatches.length > 0 ? localRounds : serverRounds;
}

/** Every game not cancelled or deleted here, with its players. Unknown players show by id. */
export function listOpenPlayGames(
  rounds: readonly StartedRoundRecord[],
  playerMap: ReadonlyMap<string, PlayerRecord>,
  deletedMatchIds: ReadonlySet<string>,
): OpenPlayGame[] {
  return rounds.flatMap((sr) =>
    sr.matches
      .filter((m) => m.status !== "cancelled" && !deletedMatchIds.has(m.id))
      .map((m) => {
        const t1MPs = sr.matchPlayers.filter((mp) => mp.matchId === m.id && mp.team === 1);
        const t2MPs = sr.matchPlayers.filter((mp) => mp.matchId === m.id && mp.team === 2);
        return {
          ...m,
          team1PlayerIds: t1MPs.map((mp) => mp.playerId),
          team2PlayerIds: t2MPs.map((mp) => mp.playerId),
          team1Names: t1MPs.map((mp) => playerMap.get(mp.playerId)?.name ?? mp.playerId),
          team2Names: t2MPs.map((mp) => playerMap.get(mp.playerId)?.name ?? mp.playerId),
        };
      }),
  );
}

export function numberGames(games: readonly OpenPlayGame[]): NumberedGame[] {
  return games.map((match, idx) => ({ match, gameNumber: idx + 1 }));
}

/** Only the viewer's games when filtering to them; everything otherwise or when signed out. */
export function filterGames(
  numbered: NumberedGame[],
  filter: "all" | "my_games",
  viewerPlayerId: string | null,
): NumberedGame[] {
  if (filter === "my_games" && viewerPlayerId) {
    return numbered.filter(
      ({ match }) => match.team1PlayerIds.includes(viewerPlayerId) || match.team2PlayerIds.includes(viewerPlayerId),
    );
  }
  return numbered;
}

/** Scored games that look like the same game entered twice, keyed by match id. */
export function duplicateGamePairs(games: readonly OpenPlayGame[]): Map<string, PotentialDuplicatePair> {
  const candidates = games
    .map((m, idx) => ({
      id: m.id,
      gameNumber: idx + 1,
      team1PlayerIds: m.team1PlayerIds,
      team2PlayerIds: m.team2PlayerIds,
      team1Score: m.team1Score,
      team2Score: m.team2Score,
      completedAt: m.completedAt,
    }))
    .filter((m) => m.team1Score !== null && m.team2Score !== null);
  return detectDuplicateMatchPairs(candidates);
}

/**
 * Everyone checked in or in a completed game, with games, wins and losses, sorted by wins, then
 * win rate, then name. A tied game counts as a loss here (unlike a regular session's stats).
 */
export function openPlayStandings(
  checkedInPlayers: readonly PlayerRecord[],
  completedGames: readonly OpenPlayGame[],
  playerMap: ReadonlyMap<string, PlayerRecord>,
): OpenPlayStanding[] {
  const participantIds = new Set<string>();
  for (const p of checkedInPlayers) participantIds.add(p.id);
  for (const m of completedGames) {
    for (const id of [...m.team1PlayerIds, ...m.team2PlayerIds]) participantIds.add(id);
  }

  return Array.from(participantIds)
    .map((pId) => {
      let gamesPlayed = 0;
      let wins = 0;
      let losses = 0;
      for (const m of completedGames) {
        if (m.team1Score === null || m.team2Score === null) continue;
        const isT1 = m.team1PlayerIds.includes(pId);
        const isT2 = m.team2PlayerIds.includes(pId);
        if (!isT1 && !isT2) continue;
        gamesPlayed += 1;
        if (isT1 && m.team1Score > m.team2Score) wins += 1;
        else if (isT2 && m.team2Score > m.team1Score) wins += 1;
        else losses += 1;
      }
      const winRate = gamesPlayed > 0 ? Math.round((wins / gamesPlayed) * 100) : 0;
      return { id: pId, name: playerMap.get(pId)?.name ?? pId, gamesPlayed, wins, losses, winRate };
    })
    .sort((a, b) => b.wins - a.wins || b.winRate - a.winRate || a.name.localeCompare(b.name));
}

/** The viewer's standing, or an empty one if they haven't played; null when signed out. */
export function viewerStanding(
  standings: readonly OpenPlayStanding[],
  viewerPlayerId: string | null,
  playerMap: ReadonlyMap<string, PlayerRecord>,
): OpenPlayStanding | null {
  if (!viewerPlayerId) return null;
  return (
    standings.find((stat) => stat.id === viewerPlayerId) ?? {
      id: viewerPlayerId,
      name: playerMap.get(viewerPlayerId)?.name ?? "You",
      gamesPlayed: 0,
      wins: 0,
      losses: 0,
      winRate: 0,
    }
  );
}

/** How long a finished session ran, like "1h 35m"; null while it is still going. */
export function sessionDuration(session: Pick<SessionRecord, "startedAt" | "endedAt">): string | null {
  return session.endedAt && session.startedAt ? formatElapsed(session.startedAt, session.endedAt) : null;
}

/**
 * When the viewer was there in a finished session: from check-in (or the start) to leaving (or
 * the end), kept inside the session. Null while it runs, when signed out, or when they neither
 * checked in nor played.
 */
export function viewerTimeRange(
  session: Pick<SessionRecord, "startedAt" | "endedAt">,
  viewerAttendance: AttendanceRecord | undefined,
  viewerPlayerId: string | null,
  viewerGamesPlayed: number,
): { start: Date; end: Date; durationFormatted: string } | null {
  if (!session.endedAt || !session.startedAt || !viewerPlayerId || !(viewerAttendance || viewerGamesPlayed > 0)) {
    return null;
  }
  const sessionStartMs = new Date(session.startedAt).getTime();
  const sessionEndMs = new Date(session.endedAt).getTime();
  const rawJoinedMs = viewerAttendance?.joinedAt ? new Date(viewerAttendance.joinedAt).getTime() : sessionStartMs;
  const rawLeftMs = viewerAttendance?.leftAt ? new Date(viewerAttendance.leftAt).getTime() : sessionEndMs;
  const clampedStartMs = Math.min(sessionEndMs, Math.max(sessionStartMs, rawJoinedMs));
  const clampedEndMs = Math.min(sessionEndMs, Math.max(clampedStartMs, rawLeftMs));
  return {
    start: new Date(clampedStartMs),
    end: new Date(clampedEndMs),
    durationFormatted: formatElapsed(new Date(clampedStartMs), new Date(clampedEndMs)),
  };
}
