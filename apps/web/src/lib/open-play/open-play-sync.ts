import type { AttendanceRecord, PlayerRecord, SessionGame, SessionRecord } from "@/lib/domain/types";

/**
 * Applying the open play live-sync payload (#233): JSON dates revived, and the server's copy
 * merged with changes this device made that the server hasn't returned yet.
 */

export interface OpenPlaySyncData {
  readonly session: SessionRecord;
  readonly players: PlayerRecord[];
  readonly attendance: AttendanceRecord[];
  readonly games: SessionGame[];
}

/** The sync route's JSON body. */
export interface OpenPlaySyncResponse {
  readonly ok: boolean;
  readonly unchanged?: boolean;
  readonly stamp?: string;
  readonly data?: OpenPlaySyncData;
}

function reviveDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  return value instanceof Date ? value : new Date(value);
}

/** Turns the payload's date strings back into Dates. A missing start time becomes now. */
export function reviveSyncData(data: OpenPlaySyncData): OpenPlaySyncData {
  return {
    ...data,
    session: {
      ...data.session,
      startedAt: reviveDate(data.session.startedAt) ?? new Date(),
      endedAt: reviveDate(data.session.endedAt),
    },
    games: data.games.map((g) => ({ ...g, game: { ...g.game, completedAt: reviveDate(g.game.completedAt) } })),
  };
}

/** The server's players, then any added here that the server doesn't have yet. */
export function mergeSyncedPlayers(server: readonly PlayerRecord[], local: readonly PlayerRecord[]): PlayerRecord[] {
  const serverIds = new Set(server.map((p) => p.id));
  return [...server, ...local.filter((p) => !serverIds.has(p.id))];
}

/** The server's attendance, then any player checked in here that the server doesn't list yet. */
export function mergeSyncedAttendance(
  server: readonly AttendanceRecord[],
  local: readonly AttendanceRecord[],
): AttendanceRecord[] {
  const serverPids = new Set(server.map((a) => a.playerId));
  return [...server, ...local.filter((a) => !serverPids.has(a.playerId))];
}

/**
 * The server's games, then games still being saved here (their ids start with "opt_"). Unlike
 * a page refresh (mergeServerGames), only those optimistic games are kept.
 */
export function mergeSyncedGames(
  server: readonly SessionGame[],
  local: readonly SessionGame[],
): readonly SessionGame[] {
  const serverIds = new Set(server.map((g) => g.game.id));
  const pending = local.filter((g) => !serverIds.has(g.game.id) && g.game.id.startsWith("opt_"));
  return pending.length > 0 ? [...server, ...pending] : server;
}
