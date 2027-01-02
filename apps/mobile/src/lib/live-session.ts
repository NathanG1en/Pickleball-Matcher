import type { SessionSnapshotResponse } from "@relly/api-client";
import type {
  AttendanceRecord,
  PartnerRequestRecord,
  PlayerRecord,
  SessionGame,
  SessionRecord,
  StartedRoundRecord,
} from "@relly/core";

/** The live session as the shared rules in `@relly/core` expect it, with real dates. */
export interface LiveSnapshot {
  readonly groupName: string | null;
  readonly session: SessionRecord;
  /** The server keeps back private fields, such as share links. */
  readonly players: readonly PlayerRecord[];
  readonly attendance: readonly AttendanceRecord[];
  readonly startedRounds: readonly StartedRoundRecord[];
  /** Open play only. */
  readonly games?: readonly SessionGame[];
  readonly viewer: SessionSnapshotResponse["viewer"];
  readonly partnerRequests: readonly PartnerRequestRecord[];
  readonly pairSynergies: SessionSnapshotResponse["pairSynergies"];
}

/** Turns every `…At` field back into a date, at any depth. JSON carries dates as strings. */
export function reviveDates(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reviveDates);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      typeof item === "string" && key.endsWith("At") ? new Date(item) : reviveDates(item),
    ]),
  );
}

export function reviveSnapshot(response: SessionSnapshotResponse): LiveSnapshot {
  const revived = reviveDates(response) as LiveSnapshot;
  return {
    ...revived,
    players: revived.players.map((player) => ({
      ...player,
      rating: player.rating ?? 0,
      initialRating: player.initialRating ?? 0,
    })),
  };
}

/** The response with one match replaced, so a saved score shows before the next poll. */
export function withSavedMatch(
  response: SessionSnapshotResponse | undefined,
  match: SessionSnapshotResponse["startedRounds"][number]["matches"][number],
): SessionSnapshotResponse | undefined {
  if (!response) return response;
  return {
    ...response,
    startedRounds: response.startedRounds.map((round) => ({
      ...round,
      matches: round.matches.map((item) => (item.id === match.id ? match : item)),
    })),
  };
}

/** The roster players here now, in the order matchmaking and the pairing menus use. */
export function presentPlayerIds({
  players,
  attendance,
}: Pick<LiveSnapshot, "players" | "attendance">): string[] {
  const active = new Set(players.filter((player) => player.active).map((player) => player.id));
  return attendance
    .filter((record) => record.leftRound === null && active.has(record.playerId))
    .map((record) => record.playerId);
}

export function formatClock(date: Date): string {
  return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
