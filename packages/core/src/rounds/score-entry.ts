/**
 * The rules of entering scores for the round in progress, shared by the web and mobile screens:
 * which scores can be saved, who is winning, what blocks the next round, and the viewer's own game.
 */

export interface BaseMatchSummary {
  readonly id: string;
  readonly courtNumber: number;
  readonly team1Names: readonly string[];
  readonly team2Names: readonly string[];
  readonly team1PlayerIds?: readonly string[];
  readonly team2PlayerIds?: readonly string[];
  readonly team1Score: number | null;
  readonly team2Score: number | null;
  readonly status: "pending" | "completed" | "cancelled";
}

export interface MatchScoreEntry extends BaseMatchSummary {
  /** Player ids in the same order as team1Names / team2Names, used to find the viewer. */
  readonly version: number;
  readonly startedAt?: Date | string | null;
  readonly completedAt?: Date | string | null;
}

/** Both scores filled, whole, not negative and not tied. */
export function isValidScorePair(s: { team1: string; team2: string }): boolean {
  if (!s.team1.trim() || !s.team2.trim()) return false;
  const t1 = Number(s.team1);
  const t2 = Number(s.team2);
  return Number.isSafeInteger(t1) && Number.isSafeInteger(t2) && t1 !== t2 && t1 >= 0 && t2 >= 0;
}

/** The short line under Round Progress. */
export function roundProgressHelper(needingCourts: readonly number[], hasScoreErrors: boolean, nextRound: number): string {
  if (hasScoreErrors) return "Fix score errors above";
  if (needingCourts.length === 1) return `Court ${needingCourts[0]} needs a score`;
  if (needingCourts.length > 1) return `Courts ${needingCourts.join(", ")} need scores`;
  return `All courts ready for Round ${nextRound}!`;
}

/** What cancelling this match throws away, for the confirmation dialog. */
export function cancelMatchWarning(match: Pick<MatchScoreEntry, "status" | "team1Score" | "team2Score">): string {
  if (match.status === "completed" && match.team1Score !== null && match.team2Score !== null) {
    return `This removes the ${match.team1Score}–${match.team2Score} result and the rating changes from it. It can't be undone.`;
  }
  return "Nobody on this court gets a result this round. It can't be undone.";
}

/** Why Save & Start is unavailable, in words an organizer can act on; null when it isn't blocked. */
export function isTiedScore(scores: { team1: string; team2: string }): boolean {
  if (scores.team1.trim() === "" || scores.team2.trim() === "") return false;
  return Number(scores.team1) === Number(scores.team2);
}

export function saveAndStartBlocker(
  matches: readonly MatchScoreEntry[],
  getScores: (match: MatchScoreEntry) => { team1: string; team2: string },
  hasScoreErrors: boolean,
): string | null {
  if (hasScoreErrors) return "Fix the score errors above to continue.";
  const needing = matches
    .filter((m) => {
      if (m.status === "cancelled") return false;
      const s = getScores(m);
      const t1 = Number(s.team1);
      const t2 = Number(s.team2);
      return !s.team1 || !s.team2 || !Number.isSafeInteger(t1) || !Number.isSafeInteger(t2) || t1 === t2 || t1 < 0 || t2 < 0;
    })
    .map((m) => m.courtNumber);
  if (needing.length === 0) return null;
  const courts = needing.length === 1
    ? `Court ${needing[0]} needs a score`
    : `Courts ${needing.slice(0, -1).join(", ")} and ${needing.at(-1)} need scores`;
  return `${courts}. Enter ${needing.length === 1 ? "it" : "them"}, or cancel ${needing.length === 1 ? "that game" : "those games"}, to start the next round.`;
}

export type ViewerRoundState =
  | { kind: "playing"; match: MatchScoreEntry; team: 1 | 2; partners: readonly string[]; opponents: readonly string[] }
  | { kind: "sitting" }
  | null;

export function getViewerRoundState(
  matches: readonly MatchScoreEntry[],
  viewerPlayerId: string | null | undefined,
  sittingPlayerIds: readonly string[] = [],
): ViewerRoundState {
  if (!viewerPlayerId) return null;
  for (const match of matches) {
    const index1 = match.team1PlayerIds?.indexOf(viewerPlayerId) ?? -1;
    const index2 = match.team2PlayerIds?.indexOf(viewerPlayerId) ?? -1;
    if (index1 >= 0 || index2 >= 0) {
      const team: 1 | 2 = index1 >= 0 ? 1 : 2;
      const ownNames = team === 1 ? match.team1Names : match.team2Names;
      const ownIndex = team === 1 ? index1 : index2;
      return {
        kind: "playing",
        match,
        team,
        partners: ownNames.filter((_, i) => i !== ownIndex),
        opponents: team === 1 ? match.team2Names : match.team1Names,
      };
    }
  }
  return sittingPlayerIds.includes(viewerPlayerId) ? { kind: "sitting" } : null;
}

export function calculateWinnerSelection(
  team: 1 | 2,
  currentScores: { team1: string; team2: string }
): { team1: string; team2: string } {
  if (team === 1) {
    const curT2 = parseInt(currentScores.team2, 10);
    return {
      team1: "11",
      team2: curT2 >= 11 ? "" : currentScores.team2,
    };
  } else {
    const curT1 = parseInt(currentScores.team1, 10);
    return {
      team1: curT1 >= 11 ? "" : currentScores.team1,
      team2: "11",
    };
  }
}

export function getMatchWinnerState(scores: { team1: string; team2: string }): {
  isT1Winner: boolean;
  isT2Winner: boolean;
} {
  const parsedT1 = parseInt(scores.team1, 10);
  const parsedT2 = parseInt(scores.team2, 10);
  return {
    isT1Winner: !isNaN(parsedT1) && (isNaN(parsedT2) ? parsedT1 >= 11 : parsedT1 > parsedT2),
    isT2Winner: !isNaN(parsedT2) && (isNaN(parsedT1) ? parsedT2 >= 11 : parsedT2 > parsedT1),
  };
}

/** An 11-0 win, which earns Relly's celebration. */
export function isPickleScore(team1Score: number | null, team2Score: number | null): boolean {
  return (team1Score === 11 && team2Score === 0) || (team1Score === 0 && team2Score === 11);
}

export function endSessionWarning(sessionType: string | null | undefined, gamesInProgress: number): string {
  const irreversible = "A session can't be reopened after it ends.";
  if (sessionType === "open_play") return `Players won't be able to log more games. ${irreversible}`;
  if (gamesInProgress > 0) {
    const games = gamesInProgress === 1 ? "1 game is" : `${gamesInProgress} games are`;
    return `${games} still in progress and won't be recorded. ${irreversible}`;
  }
  return irreversible;
}
