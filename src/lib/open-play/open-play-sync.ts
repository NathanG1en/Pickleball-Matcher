import type { AttendanceRecord, PlayerRecord, SessionRecord, StartedRoundRecord } from "@/lib/domain/types";

/**
 * Applying the open play live-sync payload (#233): JSON dates revived, and the server's copy
 * merged with changes this device made that the server hasn't returned yet.
 */

export interface OpenPlaySyncData {
  readonly session: SessionRecord;
  readonly players: PlayerRecord[];
  readonly attendance: AttendanceRecord[];
  readonly startedRounds: StartedRoundRecord[];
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
    startedRounds: data.startedRounds.map((sr) => ({
      ...sr,
      round: {
        ...sr.round,
        createdAt: reviveDate(sr.round.createdAt) ?? new Date(),
        startedAt: reviveDate(sr.round.startedAt) ?? new Date(),
        completedAt: reviveDate(sr.round.completedAt),
      },
      matches: sr.matches.map((m) => ({ ...m, completedAt: reviveDate(m.completedAt) })),
    })),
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
 * The server's rounds, with games still being saved here (their ids start with "opt_") added to
 * the first round. Unlike a page refresh (mergeServerGames), only those optimistic games are
 * kept, and they are dropped if the server has no rounds.
 */
export function mergeSyncedGames(
  server: readonly StartedRoundRecord[],
  local: readonly StartedRoundRecord[],
): readonly StartedRoundRecord[] {
  const serverMatchIds = new Set(server.flatMap((sr) => sr.matches.map((m) => m.id)));
  const pendingLocalMatches = local.flatMap((sr) => sr.matches.filter((m) => !serverMatchIds.has(m.id) && m.id.startsWith("opt_")));
  const pendingLocalMatchPlayers = local.flatMap((sr) =>
    sr.matchPlayers.filter((mp) => !serverMatchIds.has(mp.matchId) && mp.matchId.startsWith("opt_")),
  );
  if (server.length === 0) return server;
  return server.map((sr, idx) =>
    idx === 0
      ? { ...sr, matches: [...sr.matches, ...pendingLocalMatches], matchPlayers: [...sr.matchPlayers, ...pendingLocalMatchPlayers] }
      : sr,
  );
}
