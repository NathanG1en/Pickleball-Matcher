import { createHash } from "node:crypto";
import type {
  AttendanceRecord,
  LiveStampRound,
  MatchPlayerRecord,
  PlayerRecord,
  SessionRecord,
} from "@/lib/domain/types";
import { buildSessionLiveStamp } from "@/lib/sessions/live-stamp";

/**
 * Returns an opaque fingerprint for Open Play state. Raw roster details are
 * hashed before the stamp is sent back to the browser or used in a request URL.
 */
export function buildOpenPlaySyncStamp(
  session: Pick<SessionRecord, "status" | "currentRoundNumber" | "version" | "name">,
  players: readonly Pick<PlayerRecord, "id" | "name" | "active" | "rating">[],
  attendance: readonly Pick<AttendanceRecord, "playerId" | "joinedRound" | "leftRound">[],
  startedRounds: readonly (LiveStampRound & { readonly matchPlayers: readonly Pick<MatchPlayerRecord, "matchId" | "team" | "playerId">[] })[],
): string {
  const base = buildSessionLiveStamp(session, startedRounds);
  const playerParts = [...players]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((p) => `${p.id}:${p.name}:${p.active ? 1 : 0}:${p.rating}`)
    .join(",");
  const attendanceParts = [...attendance]
    .sort((a, b) => a.playerId.localeCompare(b.playerId))
    .map((a) => `${a.playerId}:${a.joinedRound}:${a.leftRound ?? "-"}`)
    .join(",");
  const matchPlayerParts = startedRounds
    .flatMap((sr) => sr.matchPlayers)
    .map((mp) => `${mp.matchId}:${mp.team}:${mp.playerId}`)
    .sort()
    .join(",");
  const state = `${base}|${session.name ?? ""}|P[${playerParts}]|A[${attendanceParts}]|MP[${matchPlayerParts}]`;

  return createHash("sha256").update(state).digest("hex");
}
