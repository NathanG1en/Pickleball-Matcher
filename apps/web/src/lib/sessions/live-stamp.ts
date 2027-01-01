import type {
  LiveStampRound,
  SessionRecord,
} from "@/lib/domain/types";

/**
 * A compact fingerprint of everything a session viewer sees change mid-session:
 * session status and round number, which rounds have started or finished, and
 * each match's status and score. Two snapshots with the same stamp render the
 * same live view, so viewers only need to refresh when the stamp changes.
 */
export function buildSessionLiveStamp(
  session: Pick<SessionRecord, "status" | "currentRoundNumber" | "version">,
  startedRounds: readonly LiveStampRound[],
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
 * A short digest of a live stamp, for the poll URL: a long session's stamp lists every match
 * and would make the URL grow with each round. It only has to tell "same" from "changed"
 * (cyrb53, 53 bits), and runs the same in the browser and on the server.
 */
export function liveStampDigest(stamp: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < stamp.length; i++) {
    const code = stamp.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
