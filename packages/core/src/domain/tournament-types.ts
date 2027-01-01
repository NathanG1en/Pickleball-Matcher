/** Domain types (#290, re-exported from types.ts): Tournaments and their brackets */

export type TournamentDivision =
  | "mens_singles"
  | "womens_singles"
  | "mens_doubles"
  | "womens_doubles"
  | "mixed_doubles";

export const TOURNAMENT_DIVISIONS: readonly TournamentDivision[] = [
  "mens_singles",
  "womens_singles",
  "mens_doubles",
  "womens_doubles",
  "mixed_doubles",
] as const;

export const TOURNAMENT_DIVISION_LABELS: Record<TournamentDivision, string> = {
  mens_singles: "Men's Singles",
  womens_singles: "Women's Singles",
  mens_doubles: "Men's Doubles",
  womens_doubles: "Women's Doubles",
  mixed_doubles: "Mixed Doubles",
};

export const TOURNAMENT_DIVISION_DESCRIPTIONS: Record<TournamentDivision, string> = {
  mens_singles: "1v1 · Male players",
  womens_singles: "1v1 · Female players",
  mens_doubles: "2v2 · Male teams",
  womens_doubles: "2v2 · Female teams",
  mixed_doubles: "2v2 · 1 Male & 1 Female per team",
};

export interface TournamentParticipant {
  readonly id: string;
  name: string;
  playerIds: readonly string[];
  seed?: number;
}

export interface TournamentMatch {
  readonly id: string;
  readonly round: number;
  readonly matchNumber: number;
  participant1Id: string | null;
  participant2Id: string | null;
  score1: number | null;
  score2: number | null;
  winnerId: string | null;
  status: "pending" | "in_progress" | "completed" | "bye";
  nextMatchId?: string | null;
  nextMatchSlot?: 1 | 2 | null;
}

export interface TournamentBracket {
  readonly division: TournamentDivision;
  participants: readonly TournamentParticipant[];
  matches: readonly TournamentMatch[];
  roundNames: readonly string[];
}

export type TournamentFormat = "bracket" | "team_dual";

export interface TeamTournamentPair {
  readonly id: string;
  readonly player1Id: string;
  readonly player2Id: string;
}

export interface TeamTournamentTeam {
  readonly id: string;
  name: string;
  color: string;
  pairIds: readonly string[];
  soloPlayerIds: readonly string[];
}

export interface TeamTournamentLine {
  readonly id: string;
  readonly lineNumber: number;
  name: string;
  type: "doubles" | "singles";
  team1PlayerIds: readonly string[];
  team2PlayerIds: readonly string[];
  team1Score: number | null;
  team2Score: number | null;
  status: "pending" | "in_progress" | "completed";
}

export interface TeamTournamentData {
  pairs: readonly TeamTournamentPair[];
  teams: readonly TeamTournamentTeam[];
  lines: readonly TeamTournamentLine[];
  format: "dual_meet";
  scoringType: "games_won" | "points_diff";
}

export type TournamentStatus = "draft" | "active" | "completed";

export interface TournamentRecord {
  readonly id: string;
  readonly groupId: string;
  name: string;
  status: TournamentStatus;
  divisions: readonly TournamentDivision[];
  brackets: Record<string, TournamentBracket>;
  readonly createdAt: Date;
  updatedAt: Date;
  format?: TournamentFormat;
  teamData?: TeamTournamentData | null;
}
