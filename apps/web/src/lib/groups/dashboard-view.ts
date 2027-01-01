import type { GameFields, SessionGame, SessionRecord } from "@/lib/domain/types";
import type { CourtPollDetails } from "@/lib/polls/types";

/**
 * Shaping the group dashboard's data for its cards and lists (#291). The loader reads the
 * repositories; these turn what it read into what the page shows.
 */

/** A match player as the dashboard needs one: which match, which team. */
export interface DashboardMatchPlayer {
  readonly matchId: string;
  readonly playerId: string;
  readonly team: 1 | 2;
}

/** A started round, or an open play session's games shown as one group. */
export interface DashboardRoundGroup {
  readonly round: {
    readonly id: string;
    readonly roundNumber: number;
    readonly status: "started" | "completed" | "cancelled";
    readonly startedAt: Date | null;
    readonly completedAt: Date | null;
  };
  readonly matches: readonly GameFields[];
  readonly matchPlayers: readonly DashboardMatchPlayer[];
  readonly sits: readonly { readonly playerId: string }[];
}

/** A past session as the past sessions list and the recent summary strip show it. */
export interface DashboardPastSession {
  readonly id: string;
  readonly courtCount: number;
  readonly currentRoundNumber: number;
  readonly status: "active" | "completed";
  readonly startedAt: string;
  readonly endedAt: string | null;
  readonly rounds: readonly {
    readonly id: string;
    readonly roundNumber: number;
    readonly status: "started" | "completed" | "cancelled";
    readonly startedAt: string | null;
    readonly completedAt: string | null;
    readonly matches: readonly {
      readonly id: string;
      readonly courtNumber: number;
      readonly team1Names: readonly string[];
      readonly team2Names: readonly string[];
      readonly team1PlayerIds: readonly string[];
      readonly team2PlayerIds: readonly string[];
      readonly team1Score: number | null;
      readonly team2Score: number | null;
      readonly status: GameFields["status"];
      readonly completedAt: string | null;
    }[];
    readonly sittingNames: readonly string[];
    readonly sittingPlayerIds: readonly string[];
  }[];
  readonly totalGames: number;
  readonly type: "regular" | "open_play";
  readonly name: string | null;
}

/**
 * An open play session's games as the single group the past sessions list shows (#230).
 * Open play has no rounds; this is only the list's grouping.
 */
export function openPlayGamesAsOneGroup(session: SessionRecord, games: readonly SessionGame[]): DashboardRoundGroup[] {
  return [{
    round: {
      id: session.id,
      roundNumber: 1,
      status: session.status === "completed" ? "completed" as const : "started" as const,
      startedAt: session.startedAt,
      completedAt: session.endedAt,
    },
    matches: games.map((g) => g.game),
    matchPlayers: games.flatMap((g) => g.matchPlayers),
    sits: [] as readonly { readonly playerId: string }[],
  }];
}

/** Whether a session ended less than `hours` before `now`. */
export function endedWithinHours(endedAt: Date | null, hours: number, now: number): boolean {
  return endedAt !== null && now - endedAt.getTime() < hours * 60 * 60 * 1000;
}

/** The most recently ended completed session. */
export function latestCompletedSession(sessions: readonly SessionRecord[]): SessionRecord | undefined {
  return sessions.filter((s) => s.status === "completed")
    .sort((a, b) => (b.endedAt ?? b.startedAt).getTime() - (a.endedAt ?? a.startedAt).getTime())[0];
}

/** One team's player names in a match, falling back to the id for anyone off the roster. */
export function teamNames(
  matchPlayers: readonly DashboardMatchPlayer[],
  matchId: string,
  team: 1 | 2,
  playerNames: Readonly<Record<string, string>>,
): string[] {
  return matchPlayers
    .filter((mp) => mp.matchId === matchId && mp.team === team)
    .map((mp) => playerNames[mp.playerId] ?? mp.playerId);
}

/** A past session's rounds and games, with names, as the past sessions list shows them. */
export function summarizePastSession(
  session: SessionRecord,
  startedRounds: readonly DashboardRoundGroup[],
  playerNames: Readonly<Record<string, string>>,
): DashboardPastSession {
  let totalGames = 0;
  const rounds = startedRounds.map((sr) => {
    const roundMatches = sr.matches
      .filter((m) => m.status !== "cancelled")
      .map((m) => {
        const t1Players = sr.matchPlayers.filter((mp) => mp.matchId === m.id && mp.team === 1);
        const t2Players = sr.matchPlayers.filter((mp) => mp.matchId === m.id && mp.team === 2);
        return {
          id: m.id,
          courtNumber: m.courtNumber,
          team1Names: t1Players.map((mp) => playerNames[mp.playerId] ?? mp.playerId),
          team2Names: t2Players.map((mp) => playerNames[mp.playerId] ?? mp.playerId),
          team1PlayerIds: t1Players.map((mp) => mp.playerId),
          team2PlayerIds: t2Players.map((mp) => mp.playerId),
          team1Score: m.team1Score,
          team2Score: m.team2Score,
          status: m.status,
          completedAt: m.completedAt ? m.completedAt.toISOString() : null,
        };
      });
    totalGames += roundMatches.length;

    return {
      id: sr.round.id,
      roundNumber: sr.round.roundNumber,
      status: sr.round.status,
      startedAt: sr.round.startedAt ? sr.round.startedAt.toISOString() : null,
      completedAt: sr.round.completedAt ? sr.round.completedAt.toISOString() : null,
      matches: roundMatches,
      sittingNames: sr.sits.map((sit) => playerNames[sit.playerId] ?? sit.playerId),
      sittingPlayerIds: sr.sits.map((sit) => sit.playerId),
    };
  });

  return {
    id: session.id,
    courtCount: session.courtCount,
    currentRoundNumber: session.currentRoundNumber,
    status: session.status,
    startedAt: session.startedAt.toISOString(),
    endedAt: session.endedAt ? session.endedAt.toISOString() : null,
    rounds,
    totalGames,
    type: session.type ?? "regular",
    name: session.name ?? null,
  };
}

/** The court the viewer is playing on in the current games, if any. */
export function viewerCourtNumber(
  matches: readonly GameFields[],
  matchPlayers: readonly DashboardMatchPlayer[],
  viewerPlayerId: string | null,
): number | undefined {
  return viewerPlayerId
    ? matches.find((m) => matchPlayers.some((mp) => mp.matchId === m.id && mp.playerId === viewerPlayerId))?.courtNumber
    : undefined;
}

/** The warning shown before leaving or changing the group while a session runs. */
export function liveSessionWarning(hasActiveSession: boolean, viewerCourt: number | undefined): string | null {
  return hasActiveSession
    ? viewerCourt !== undefined
      ? `A session is running and you're playing on Court ${viewerCourt} right now.`
      : "A session is running right now."
    : null;
}

/** The polls a viewer sees: all for an organizer, otherwise their own drafts and polls they are asked in. */
export function pollsVisibleTo(
  polls: readonly CourtPollDetails[],
  viewer: { readonly isOrganizer: boolean; readonly accountId: string | null },
): CourtPollDetails[] {
  return polls.filter((item) => {
    if (viewer.isOrganizer) return true;
    if (item.poll.status === "draft") {
      return Boolean(viewer.accountId && item.poll.createdByAccountId === viewer.accountId);
    }
    return Boolean(viewer.accountId && item.audience.some((m) => m.accountId === viewer.accountId));
  });
}
