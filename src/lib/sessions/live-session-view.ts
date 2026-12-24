import type { AttendanceRecord, MatchRecord, RoundProposal, SessionRecord, StartedRoundRecord } from "@/lib/domain/types";

/**
 * What the live session screen shows for its rounds (#291): the score rows of the round in
 * progress, which typed scores are unsaved or ready to save, team names, and the plain-text
 * results export. Pure, so the screen and its tests share them.
 */

type Drafts = Readonly<Record<string, { team1: string; team2: string }>>;

/** One match of the round in progress, as the score entry view lists it. */
export interface LiveScoreRow {
  readonly id: string;
  readonly courtNumber: number;
  readonly team1Names: readonly string[];
  readonly team2Names: readonly string[];
  readonly team1PlayerIds: readonly string[];
  readonly team2PlayerIds: readonly string[];
  readonly team1Score: number | null;
  readonly team2Score: number | null;
  readonly status: MatchRecord["status"];
  readonly version: number;
  readonly startedAt?: Date | string | null;
  readonly completedAt?: Date | string | null;
}

/** The latest round's matches with their players' names; a missing team reads "Player 1"/"Player 2". */
export function buildScoreRows(
  latest: StartedRoundRecord | undefined,
  playerNames: Readonly<Record<string, string>>,
): LiveScoreRow[] {
  if (!latest) return [];
  return latest.matches.map((match) => {
    const team1Ids = (latest.matchPlayers ?? [])
      .filter((mp) => mp.matchId === match.id && mp.team === 1)
      .map((mp) => mp.playerId);
    const team2Ids = (latest.matchPlayers ?? [])
      .filter((mp) => mp.matchId === match.id && mp.team === 2)
      .map((mp) => mp.playerId);
    const team1Players = team1Ids.map((id) => playerNames[id] ?? id);
    const team2Players = team2Ids.map((id) => playerNames[id] ?? id);
    return {
      id: match.id,
      courtNumber: match.courtNumber,
      team1Names: team1Players.length > 0 ? team1Players : ["Player 1"],
      team2Names: team2Players.length > 0 ? team2Players : ["Player 2"],
      team1PlayerIds: team1Ids,
      team2PlayerIds: team2Ids,
      team1Score: match.team1Score,
      team2Score: match.team2Score,
      status: match.status,
      version: match.version,
      startedAt: latest.round.startedAt,
      completedAt: match.completedAt,
    };
  });
}

/** How many live matches have a typed score that differs from the saved one. */
export function countUnsavedScores(rows: readonly LiveScoreRow[], drafts: Drafts): number {
  return rows.filter((match) => {
    const draft = drafts[match.id];
    if (!draft || match.status === "cancelled") return false;
    const team1 = draft.team1.trim() === "" ? null : Number(draft.team1);
    const team2 = draft.team2.trim() === "" ? null : Number(draft.team2);
    return team1 !== match.team1Score || team2 !== match.team2Score;
  }).length;
}

export interface ReadyScore {
  readonly matchId: string;
  readonly team1Score: number;
  readonly team2Score: number;
  readonly version: number;
}

/** The typed scores that can be saved: both filled, whole, non-negative and not tied. */
export function readyScores(rows: readonly LiveScoreRow[], drafts: Drafts): ReadyScore[] {
  const entries: ReadyScore[] = [];
  for (const match of rows) {
    const draft = drafts[match.id];
    if (draft && draft.team1 !== "" && draft.team2 !== "") {
      const t1 = parseInt(draft.team1, 10);
      const t2 = parseInt(draft.team2, 10);
      if (!isNaN(t1) && !isNaN(t2) && t1 !== t2 && t1 >= 0 && t2 >= 0) {
        entries.push({ matchId: match.id, team1Score: t1, team2Score: t2, version: match.version });
      }
    }
  }
  return entries;
}

/** A match's two teams as "A & B", or "Team 1"/"Team 2" when unknown. */
export function matchTeamNames(
  rounds: readonly StartedRoundRecord[],
  match: MatchRecord,
  playerNames: Readonly<Record<string, string>>,
): { team1: string; team2: string } {
  const sr = rounds.find((r) => r.matches.some((m) => m.id === match.id));
  if (!sr) return { team1: "Team 1", team2: "Team 2" };
  const t1 = (sr.matchPlayers ?? [])
    .filter((mp) => mp.matchId === match.id && mp.team === 1)
    .map((mp) => playerNames[mp.playerId] ?? mp.playerId);
  const t2 = (sr.matchPlayers ?? [])
    .filter((mp) => mp.matchId === match.id && mp.team === 2)
    .map((mp) => playerNames[mp.playerId] ?? mp.playerId);
  return {
    team1: t1.length > 0 ? t1.join(" & ") : "Team 1",
    team2: t2.length > 0 ? t2.join(" & ") : "Team 2",
  };
}

/** The pending matches of rounds still being played, leaving out ones being saved. */
export function inProgressMatches(
  rounds: readonly StartedRoundRecord[],
  savingMatchIds: ReadonlySet<string>,
): MatchRecord[] {
  return rounds
    .filter((sr) => sr.round.status === "started")
    .flatMap((sr) => sr.matches.filter((m) => m.status === "pending" && !savingMatchIds.has(m.id)));
}

/** The completed rounds' results as plain text, one court per line. */
export function sessionResultsText(
  groupName: string | undefined,
  title: string,
  rounds: readonly StartedRoundRecord[],
  playerNames: Readonly<Record<string, string>>,
): string {
  const lines: string[] = [];
  lines.push(`${groupName ?? "Pickleball"} — ${title}`);
  lines.push("");
  const completedRounds = rounds.filter((r) => r.round.status === "completed");
  if (completedRounds.length === 0) {
    lines.push("No completed rounds yet.");
  } else {
    for (const r of completedRounds) {
      lines.push(`Round ${r.round.roundNumber}`);
      for (const m of r.matches) {
        if (m.status === "cancelled") continue;
        const mPlayers = r.matchPlayers.filter((mp) => mp.matchId === m.id);
        const t1 = mPlayers
          .filter((mp) => mp.team === 1)
          .map((mp) => playerNames[mp.playerId] ?? "Unknown")
          .join(" & ");
        const t2 = mPlayers
          .filter((mp) => mp.team === 2)
          .map((mp) => playerNames[mp.playerId] ?? "Unknown")
          .join(" & ");
        lines.push(`  Court ${m.courtNumber}: ${t1} (${m.team1Score ?? 0}) vs ${t2} (${m.team2Score ?? 0})`);
      }
      lines.push("");
    }
  }
  return lines.join("\n");
}

/**
 * The one player sitting out of the proposed lineup while their Stay Together partner is
 * present, or null. The screen tells them their pairing is kept for later rounds.
 */
export function sittingStayTogetherPlayer(
  proposal: RoundProposal | null,
  session: Pick<SessionRecord, "stayTogetherPairs">,
  attendance: readonly AttendanceRecord[],
): string | null {
  if (proposal?.sitting.length !== 1) return null;
  const sitter = proposal.sitting[0];
  const paired = (session.stayTogetherPairs ?? []).some(
    (pair) =>
      pair.includes(sitter) &&
      pair.every((id) => attendance.some((a) => a.playerId === id && a.leftRound === null)),
  );
  return paired ? sitter : null;
}
