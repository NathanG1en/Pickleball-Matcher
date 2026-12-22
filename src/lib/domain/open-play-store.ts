import {
  OpenPlaySession,
  type NewOpenPlayGame,
  type OpenPlayGameRecord,
} from "@/lib/domain/open-play";
import type { PlayRepository } from "@/lib/domain/repositories";
import type {
  MatchPlayerRecord,
  MatchRecord,
  RoundRecord,
  SessionRecord,
  SessionServiceDependencies,
  StartedRoundRecord,
} from "@/lib/domain/types";

/**
 * Loads and saves the open play aggregate (#230). Storage still files a session's games
 * under one round, the same shape regular sessions use, and this store is the only place
 * that knows it: it creates that hidden round, puts new games in it, and keeps its times in
 * step with the session. A later step stores games against the session directly and
 * replaces this mapping; the aggregate and its use cases don't change then.
 *
 * Make one store per transaction: it remembers the rounds behind each session it loaded.
 */
export interface OpenPlayStore {
  /** The open play session with its attendance and games, or null if none (or not open play). */
  load(sessionId: string): Promise<OpenPlaySession | null>;
  create(openPlay: OpenPlaySession): Promise<void>;
  /** Files a new game in the session; `recordedAt` times the session's storage if it has none yet. */
  insertGame(openPlay: OpenPlaySession, game: NewOpenPlayGame, recordedAt: Date): Promise<MatchRecord>;
  updateGame(game: OpenPlayGameRecord, expectedVersion: number): Promise<MatchRecord>;
  deleteGame(gameId: string): Promise<void>;
  /** Marks the session ended at `endedAt`. */
  saveEnded(openPlay: OpenPlaySession, endedAt: Date): Promise<SessionRecord>;
  /** Saves a session moved with `OpenPlaySession.movedTo`, with its games. */
  saveMoved(before: OpenPlaySession, after: OpenPlaySession): Promise<SessionRecord>;
}

type StoreIds = Pick<SessionServiceDependencies, "nextId" | "nextSeed">;

const EMPTY_SCORE_BREAKDOWN = {
  playingTime: 0,
  consecutiveSit: 0,
  partnerRepeat: 0,
  skillBalance: 0,
  opponentRepeat: 0,
  tieBreak: 0,
  total: 0,
};

function matchPlayers(matchId: string, game: Pick<OpenPlayGameRecord, "team1PlayerIds" | "team2PlayerIds">): MatchPlayerRecord[] {
  return [
    ...game.team1PlayerIds.map((playerId) => ({ matchId, playerId, team: 1 as const, ratingBefore: null, ratingAfter: null })),
    ...game.team2PlayerIds.map((playerId) => ({ matchId, playerId, team: 2 as const, ratingBefore: null, ratingAfter: null })),
  ];
}

/** The games stored in a session's rounds, in the order storage lists them. */
export function openPlayGamesFromRounds(rounds: readonly StartedRoundRecord[]): OpenPlayGameRecord[] {
  return rounds.flatMap((sr) =>
    sr.matches.map((match) => {
      const players = sr.matchPlayers.filter((mp) => mp.matchId === match.id);
      return {
        match,
        team1PlayerIds: players.filter((mp) => mp.team === 1).map((mp) => mp.playerId),
        team2PlayerIds: players.filter((mp) => mp.team === 2).map((mp) => mp.playerId),
      };
    }),
  );
}

/** When the session's storage was last set up on the clock: the latest round's creation. */
export function openPlayRecordedAtFromRounds(rounds: readonly { readonly round: Pick<RoundRecord, "createdAt"> }[]): Date | null {
  if (rounds.length === 0) return null;
  return new Date(Math.max(...rounds.map((sr) => sr.round.createdAt.getTime())));
}

/**
 * The store for one transaction. `ids` is needed only to create sessions and their first
 * game; a store that only loads, ends or moves sessions can leave it out.
 */
export function openPlayStore(repository: PlayRepository, ids?: StoreIds): OpenPlayStore {
  const roundsBySession = new Map<string, readonly RoundRecord[]>();

  const requireIds = (): StoreIds => {
    if (!ids) throw new Error("This open play store can't create sessions or games.");
    return ids;
  };

  const rounds = async (sessionId: string): Promise<readonly RoundRecord[]> => {
    const known = roundsBySession.get(sessionId);
    if (known) return known;
    const loaded = (await repository.listStartedRounds(sessionId)).map((sr) => sr.round);
    roundsBySession.set(sessionId, loaded);
    return loaded;
  };

  /** The hidden round a session's games are filed under, created at `createdAt` and started at `startedAt`. */
  const insertRound = async (sessionId: string, createdAt: Date, startedAt: Date): Promise<RoundRecord> => {
    const { nextId, nextSeed } = requireIds();
    const round: RoundRecord = {
      id: nextId("round"),
      sessionId,
      roundNumber: 1,
      status: "started",
      seed: nextSeed(),
      scoreBreakdown: EMPTY_SCORE_BREAKDOWN,
      createdAt,
      startedAt,
      completedAt: null,
      version: 1,
    };
    await repository.insertStartedRound({ round, matches: [], matchPlayers: [], sits: [] });
    roundsBySession.set(sessionId, [...(roundsBySession.get(sessionId) ?? []), round]);
    return round;
  };

  return {
    async load(sessionId) {
      const session = await repository.getSession(sessionId);
      if (!session || session.type !== "open_play") return null;
      const [attendance, startedRounds] = await Promise.all([
        repository.listAttendance(sessionId),
        repository.listStartedRounds(sessionId),
      ]);
      roundsBySession.set(sessionId, startedRounds.map((sr) => sr.round));
      return OpenPlaySession.fromState({
        session,
        attendance,
        games: openPlayGamesFromRounds(startedRounds),
        recordedAt: openPlayRecordedAtFromRounds(startedRounds),
      });
    },

    async create(openPlay) {
      await repository.insertSession(openPlay.session, openPlay.attendance);
      roundsBySession.set(openPlay.session.id, []);
      await insertRound(openPlay.session.id, openPlay.recordedAt ?? openPlay.session.startedAt, openPlay.session.startedAt);
    },

    async insertGame(openPlay, game, recordedAt) {
      // New games go in the session's first round, which is made if it is missing.
      const round = (await rounds(openPlay.session.id))[0]
        ?? await insertRound(openPlay.session.id, recordedAt, recordedAt);
      const match: MatchRecord = {
        id: game.id,
        roundId: round.id,
        courtNumber: game.courtNumber,
        status: "completed",
        team1Score: game.team1Score,
        team2Score: game.team2Score,
        completedAt: game.completedAt,
        version: 1,
        rated: game.rated,
      };
      await repository.insertMatch(match, matchPlayers(match.id, game));
      return match;
    },

    async updateGame(game, expectedVersion) {
      const updated = await repository.updateMatch(game.match, expectedVersion);
      await repository.updateMatchPlayers(game.match.id, matchPlayers(game.match.id, game));
      return updated;
    },

    async deleteGame(gameId) {
      await repository.deleteMatch(gameId);
    },

    async saveEnded(openPlay, endedAt) {
      for (const round of await rounds(openPlay.session.id)) {
        if (round.status === "started") {
          await repository.updateRound({ ...round, status: "completed", completedAt: endedAt }, round.version);
        }
      }
      return repository.updateSession({ ...openPlay.session, status: "completed", endedAt }, openPlay.session.version);
    },

    async saveMoved(before, after) {
      const deltaMs = after.session.startedAt.getTime() - before.session.startedAt.getTime();
      const moved = await repository.updateSession(after.session, before.session.version);
      for (const round of await rounds(before.session.id)) {
        await repository.updateRound({
          ...round,
          createdAt: after.session.status === "active" && after.recordedAt
            ? after.recordedAt
            : new Date(round.createdAt.getTime() + deltaMs),
          startedAt: round.startedAt ? new Date(round.startedAt.getTime() + deltaMs) : after.session.startedAt,
          completedAt: round.completedAt ? new Date(round.completedAt.getTime() + deltaMs) : null,
        }, round.version);
      }
      // movedTo keeps each game's version, so it is the version this transaction read.
      if (after.games.length > 0) {
        await repository.updateMatches(after.games.map((g) => ({ record: g.match, expectedVersion: g.match.version })));
      }
      return moved;
    },
  };
}
