import type {
  AttendanceRecord,
  PlayerRecord,
  SessionRecord,
  StartedRoundRecord,
} from "@/lib/domain/types";

/**
 * A compact fingerprint of everything a session viewer sees change mid-session:
 * session status and round number, which rounds have started or finished, and
 * each match's status and score. Two snapshots with the same stamp render the
 * same live view, so viewers only need to refresh when the stamp changes.
 */
export function buildSessionLiveStamp(
  session: Pick<SessionRecord, "status" | "currentRoundNumber" | "version">,
  startedRounds: readonly Pick<StartedRoundRecord, "round" | "matches">[],
): string {
  const rounds = startedRounds.map(({ round, matches }) => {
    const matchParts = [...matches]
      .sort((a, b) => a.courtNumber - b.courtNumber || a.id.localeCompare(b.id))
      .map((match) => `${match.id}:${match.status}:${match.team1Score ?? "-"}:${match.team2Score ?? "-"}`)
      .join(",");
    return `${round.id}:${round.status}[${matchParts}]`;
  });
  return `${session.status}|${session.currentRoundNumber}|${session.version}|${rounds.join(";")}`;
}

/**
 * A compact fingerprint for open-play live sync covering session metadata,
 * roster/attendance, matches, and match player assignments.
 */
export function buildOpenPlaySyncStamp(
  session: Pick<SessionRecord, "status" | "currentRoundNumber" | "version" | "name">,
  players: readonly Pick<PlayerRecord, "id" | "name" | "active" | "rating">[],
  attendance: readonly Pick<AttendanceRecord, "playerId" | "joinedRound" | "leftRound">[],
  startedRounds: readonly Pick<StartedRoundRecord, "round" | "matches" | "matchPlayers">[],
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
  return `${base}|${session.name ?? ""}|P[${playerParts}]|A[${attendanceParts}]|MP[${matchPlayerParts}]`;
}
