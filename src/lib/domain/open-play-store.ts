import {
  OpenPlaySession,
  type NewOpenPlayGame,
  type OpenPlayGameRecord,
} from "@/lib/domain/open-play";
import type { PlayRepository } from "@/lib/domain/repositories";
import type {
  GameFields,
  MatchPlayerRecord,
  SessionGame,
  SessionGameRecord,
  SessionRecord,
} from "@/lib/domain/types";

/** Loads and saves the open play aggregate (#230). Games are stored against their session. */
export interface OpenPlayStore {
  /** The open play session with its attendance and games, or null if none (or not open play). */
  load(sessionId: string): Promise<OpenPlaySession | null>;
  create(openPlay: OpenPlaySession): Promise<void>;
  insertGame(openPlay: OpenPlaySession, game: NewOpenPlayGame): Promise<SessionGameRecord>;
  updateGame(game: OpenPlayGameRecord, expectedVersion: number): Promise<SessionGameRecord>;
  deleteGame(gameId: string): Promise<void>;
  /** Marks the session ended at `endedAt`. */
  saveEnded(openPlay: OpenPlaySession, endedAt: Date): Promise<SessionRecord>;
  /** Saves a session moved with `OpenPlaySession.movedTo`, with its games. */
  saveMoved(before: OpenPlaySession, after: OpenPlaySession): Promise<SessionRecord>;
}

function matchPlayers(matchId: string, game: Pick<OpenPlayGameRecord, "team1PlayerIds" | "team2PlayerIds">): MatchPlayerRecord[] {
  return [
    ...game.team1PlayerIds.map((playerId) => ({ matchId, playerId, team: 1 as const, ratingBefore: null, ratingAfter: null })),
    ...game.team2PlayerIds.map((playerId) => ({ matchId, playerId, team: 2 as const, ratingBefore: null, ratingAfter: null })),
  ];
}

/** A game's own fields, filed against its session. */
export function sessionGameRecord(match: GameFields, sessionId: string): SessionGameRecord {
  return {
    id: match.id, sessionId, courtNumber: match.courtNumber, status: match.status, team1Score: match.team1Score,
    team2Score: match.team2Score, completedAt: match.completedAt, version: match.version, rated: match.rated,
  };
}

/** Stored games with who played on each side. */
export function openPlayGameRecords(games: readonly SessionGame[]): OpenPlayGameRecord[] {
  return games.map(({ game, matchPlayers: players }) => ({
    match: game,
    team1PlayerIds: players.filter((mp) => mp.team === 1).map((mp) => mp.playerId),
    team2PlayerIds: players.filter((mp) => mp.team === 2).map((mp) => mp.playerId),
  }));
}

/** The play steps the store reads and writes (#290). */
export type OpenPlayStoreRepository = Pick<
  PlayRepository,
  | "getSession"
  | "listAttendance"
  | "listSessionGames"
  | "insertSession"
  | "updateSession"
  | "insertSessionGame"
  | "updateMatch"
  | "updateMatches"
  | "updateMatchPlayers"
  | "deleteMatch"
>;

/** The store for one transaction. */
export function openPlayStore(repository: OpenPlayStoreRepository): OpenPlayStore {
  return {
    async load(sessionId) {
      const session = await repository.getSession(sessionId);
      if (!session || session.type !== "open_play") return null;
      const [attendance, games] = await Promise.all([
        repository.listAttendance(sessionId),
        repository.listSessionGames(sessionId),
      ]);
      return OpenPlaySession.fromState({ session, attendance, games: openPlayGameRecords(games), recordedAt: session.recordedAt ?? null });
    },

    async create(openPlay) {
      await repository.insertSession({ ...openPlay.session, recordedAt: openPlay.recordedAt }, openPlay.attendance);
    },

    async insertGame(openPlay, game) {
      const record: SessionGameRecord = {
        id: game.id,
        sessionId: openPlay.session.id,
        courtNumber: game.courtNumber,
        status: "completed",
        team1Score: game.team1Score,
        team2Score: game.team2Score,
        completedAt: game.completedAt,
        version: 1,
        rated: game.rated,
      };
      await repository.insertSessionGame(record, matchPlayers(record.id, game));
      return record;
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
      return repository.updateSession({ ...openPlay.session, status: "completed", endedAt }, openPlay.session.version);
    },

    async saveMoved(before, after) {
      const moved = await repository.updateSession({ ...after.session, recordedAt: after.recordedAt }, before.session.version);
      // movedTo keeps each game's version, so it is the version this transaction read.
      if (after.games.length > 0) {
        await repository.updateMatches(after.games.map((g) => ({ record: g.match, expectedVersion: g.match.version })));
      }
      return moved;
    },
  };
}
