import { createHash } from "node:crypto";
import type {
  AttendanceRecord,
  OpenPlaySyncGame,
  PlayerRecord,
  SessionRecord,
} from "@/lib/domain/types";

/**
 * Returns an opaque fingerprint for Open Play state: the session, roster, attendance and
 * every game with its score and players. Raw roster details are hashed before the stamp is
 * sent back to the browser or used in a request URL.
 */
export function buildOpenPlaySyncStamp(
  session: Pick<SessionRecord, "status" | "currentRoundNumber" | "version" | "name">,
  players: readonly Pick<PlayerRecord, "id" | "name" | "active" | "rating">[],
  attendance: readonly Pick<AttendanceRecord, "playerId" | "joinedRound" | "leftRound">[],
  games: readonly OpenPlaySyncGame[],
): string {
  const playerParts = [...players]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((p) => `${p.id}:${p.name}:${p.active ? 1 : 0}:${p.rating}`)
    .join(",");
  const attendanceParts = [...attendance]
    .sort((a, b) => a.playerId.localeCompare(b.playerId))
    .map((a) => `${a.playerId}:${a.joinedRound}:${a.leftRound ?? "-"}`)
    .join(",");
  const gameParts = games
    .map(({ game }) => game)
    .toSorted((a, b) => a.courtNumber - b.courtNumber || a.id.localeCompare(b.id))
    .map((game) => `${game.id}:${game.status}:${game.team1Score ?? "-"}:${game.team2Score ?? "-"}`)
    .join(",");
  const matchPlayerParts = games
    .flatMap((g) => g.matchPlayers)
    .map((mp) => `${mp.matchId}:${mp.team}:${mp.playerId}`)
    .sort()
    .join(",");
  const base = `${session.status}|${session.currentRoundNumber}|${session.version}|G[${gameParts}]`;
  const state = `${base}|${session.name ?? ""}|P[${playerParts}]|A[${attendanceParts}]|MP[${matchPlayerParts}]`;

  return createHash("sha256").update(state).digest("hex");
}
