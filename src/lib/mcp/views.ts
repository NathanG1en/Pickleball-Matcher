import { z } from "zod";
import type { DomainRepository } from "@/lib/domain/repositories";
import type {
  AttendanceRecord,
  GameFields,
  MatchPlayerRecord,
  PlayerRecord,
  RoundProposal,
  SessionRecord,
  StartedRoundRecord,
} from "@/lib/domain/types";

/**
 * What tools send to the AI app (#318). Each view lists its fields one by one, so a field added
 * to a record never leaks by default. Other players are a name and a roster id: no ratings,
 * genders, usernames, emails, account ids or guest links.
 */
export const playerViewSchema = z.object({
  player_id: z.string(),
  name: z.string(),
});

export const sessionSummarySchema = z.object({
  session_id: z.string(),
  name: z.string().nullable(),
  type: z.enum(["open_play", "rounds"]),
  status: z.string(),
  started_at: z.string(),
  ended_at: z.string().nullable(),
});

export const gameViewSchema = z.object({
  match_id: z.string(),
  match_version: z.number().int(),
  court: z.number().int(),
  status: z.string(),
  team1: z.array(playerViewSchema),
  team2: z.array(playerViewSchema),
  score: z.object({ team1: z.number().int(), team2: z.number().int() }).nullable(),
});

const roundViewSchema = z.object({
  round_id: z.string(),
  round_number: z.number().int(),
  status: z.string(),
  games: z.array(gameViewSchema),
  sitting_out: z.array(playerViewSchema),
});

export const proposalViewSchema = z.object({
  courts: z.array(z.object({
    court: z.number().int(),
    team1: z.array(playerViewSchema),
    team2: z.array(playerViewSchema),
  })),
  sitting_out: z.array(playerViewSchema),
});

export const sessionViewSchema = sessionSummarySchema.extend({
  group_id: z.string(),
  present_players: z.array(playerViewSchema),
  games_played: z.number().int().optional(),
  games: z.array(gameViewSchema).optional(),
  court_count: z.number().int().optional(),
  players_per_court: z.array(z.number().int()).nullable().optional(),
  rounds_played: z.number().int().optional(),
  rounds: z.array(roundViewSchema).optional(),
});

export interface PlayerView { readonly player_id: string; readonly name: string }

export const playerView = (player: Pick<PlayerRecord, "id" | "name">): PlayerView =>
  ({ player_id: player.id, name: player.name });

type Names = (playerId: string) => PlayerView;

function namesFrom(roster: readonly PlayerRecord[]): Names {
  const byId = new Map(roster.map((player) => [player.id, player]));
  return (playerId) => playerView(byId.get(playerId) ?? { id: playerId, name: "Former player" });
}

export const sessionSummary = (session: SessionRecord) => ({
  session_id: session.id,
  name: session.name ?? null,
  type: session.type === "open_play" ? "open_play" as const : "rounds" as const,
  status: session.status,
  started_at: session.startedAt.toISOString(),
  ended_at: session.endedAt?.toISOString() ?? null,
});

function gameView(game: GameFields, players: readonly MatchPlayerRecord[], names: Names) {
  const team = (side: 1 | 2) =>
    players.filter((p) => p.matchId === game.id && p.team === side).map((p) => names(p.playerId));
  return {
    match_id: game.id,
    match_version: game.version,
    court: game.courtNumber,
    status: game.status,
    team1: team(1),
    team2: team(2),
    score: game.team1Score === null || game.team2Score === null
      ? null
      : { team1: game.team1Score, team2: game.team2Score },
  };
}

const roundView = (record: StartedRoundRecord, names: Names) => ({
  round_id: record.round.id,
  round_number: record.round.roundNumber,
  status: record.round.status,
  games: record.matches.map((match) => gameView(match, record.matchPlayers, names)),
  sitting_out: record.sits.map((sit) => names(sit.playerId)),
});

export function proposalView(proposal: RoundProposal, roster: readonly PlayerRecord[]) {
  const names = namesFrom(roster);
  return {
    courts: proposal.courts.map((court) => ({
      court: court.courtNumber,
      team1: court.team1.map(names),
      team2: court.team2.map(names),
    })),
    sitting_out: proposal.sitting.map(names),
  };
}

export const isPresent = (record: AttendanceRecord) => record.leftRound === null;

const RECENT_GAMES = 10;

type SessionReads = Pick<
  DomainRepository,
  "listPlayers" | "listAttendance" | "listStartedRounds" | "listSessionGames"
>;

/** A session with its current round or latest games; `allGames` sends every one. */
export async function sessionView(repository: SessionReads, session: SessionRecord, allGames = false) {
  const openPlay = session.type === "open_play";
  const [roster, attendance, rounds, games] = await Promise.all([
    repository.listPlayers(session.groupId, { includeInactive: true }),
    repository.listAttendance(session.id),
    openPlay ? [] : repository.listStartedRounds(session.id),
    openPlay ? repository.listSessionGames(session.id) : [],
  ]);
  const names = namesFrom(roster);
  const active = new Set(roster.filter((player) => player.active).map((player) => player.id));
  const base = {
    ...sessionSummary(session),
    group_id: session.groupId,
    present_players: attendance.filter((a) => isPresent(a) && active.has(a.playerId)).map((a) => names(a.playerId)),
  };
  if (openPlay) {
    const newestFirst = games.toSorted((a, b) =>
      (b.game.completedAt?.getTime() ?? 0) - (a.game.completedAt?.getTime() ?? 0));
    return {
      ...base,
      games_played: games.length,
      games: (allGames ? newestFirst : newestFirst.slice(0, RECENT_GAMES))
        .map(({ game, matchPlayers }) => gameView(game, matchPlayers, names)),
    };
  }
  const inOrder = rounds.toSorted((a, b) => a.round.roundNumber - b.round.roundNumber);
  return {
    ...base,
    court_count: session.courtCount,
    players_per_court: session.courtPlayerCounts ?? null,
    rounds_played: inOrder.length,
    rounds: (allGames ? inOrder : inOrder.slice(-1)).map((record) => roundView(record, names)),
  };
}
