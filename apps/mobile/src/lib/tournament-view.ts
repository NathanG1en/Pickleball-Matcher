import type {
  TournamentBracket,
  TournamentMatch,
  TournamentParticipant,
} from "@relly/core/domain/tournament-types";

/** What the bracket screen shows, worked out from the saved bracket. No React here, so it is unit tested. */

export interface ScoreDraft {
  readonly s1: string;
  readonly s2: string;
}
export type ScoreDrafts = Readonly<Record<string, ScoreDraft>>;

export interface BracketRound {
  readonly number: number;
  readonly name: string;
  readonly isFinals: boolean;
  readonly matches: readonly TournamentMatch[];
}

export function bracketRounds(bracket: TournamentBracket | undefined): readonly BracketRound[] {
  const matches = bracket?.matches ?? [];
  const numbers = [...new Set(matches.map((match) => match.round))].sort((a, b) => a - b);
  return numbers.map((number) => ({
    number,
    name: bracket?.roundNames[number - 1] ?? `Round ${number}`,
    isFinals: number === numbers.length,
    matches: matches.filter((match) => match.round === number),
  }));
}

/** The winner of the final, once it has a result and the winner is still one of its two sides. */
export function bracketChampion(bracket: TournamentBracket | undefined): TournamentParticipant | null {
  const rounds = bracketRounds(bracket);
  const final = rounds.at(-1)?.matches.find((match) => match.matchNumber === 1);
  if (!bracket || !final?.winnerId) return null;
  const decided =
    final.status === "bye" || (final.status === "completed" && final.participant1Id && final.participant2Id);
  if (!decided || ![final.participant1Id, final.participant2Id].includes(final.winnerId)) return null;
  return bracket.participants.find((participant) => participant.id === final.winnerId) ?? null;
}

export type MatchState = "Skipped" | "Done" | "In Play" | "Waiting";

export function matchState(match: TournamentMatch): MatchState {
  if (match.status === "bye") return "Skipped";
  if (match.status === "completed") return "Done";
  return match.participant1Id && match.participant2Id ? "In Play" : "Waiting";
}

export function savedScores(match: TournamentMatch): ScoreDraft {
  return { s1: match.score1 === null ? "" : String(match.score1), s2: match.score2 === null ? "" : String(match.score2) };
}

export type ParsedScores =
  | { readonly ok: true; readonly scores: readonly [number, number] | null }
  | { readonly ok: false; readonly error: string };

/** Reads two typed scores. Both blank is `null` scores, which only the edit dialog accepts. */
export function parseBracketScores({ s1, s2 }: ScoreDraft): ParsedScores {
  const typed = [s1.trim(), s2.trim()];
  if (typed.every((score) => score === "")) return { ok: true, scores: null };
  if (typed.includes("")) return { ok: false, error: "Please enter scores for both participants." };
  if (!typed.every((score) => /^\d{1,2}$/.test(score))) {
    return { ok: false, error: "Scores must be valid numbers between 0 and 99." };
  }
  const [first, second] = [Number(typed[0]), Number(typed[1])];
  if (first === second) return { ok: false, error: "Scores cannot be tied. One participant must win." };
  return { ok: true, scores: [first, second] };
}

/**
 * Drops typed scores for matches a save changed, such as a final whose players are no longer
 * known, and keeps the ones still being typed elsewhere.
 */
export function keepUnchangedDrafts(
  drafts: ScoreDrafts,
  before: TournamentBracket | undefined,
  after: TournamentBracket | undefined,
): ScoreDrafts {
  const previous = new Map(before?.matches.map((match) => [match.id, match]));
  const fields = ["participant1Id", "participant2Id", "winnerId", "status", "score1", "score2"] as const;
  const changed = new Set(
    (after?.matches ?? [])
      .filter((match) => {
        const old = previous.get(match.id);
        return !old || fields.some((field) => old[field] !== match[field]);
      })
      .map((match) => match.id),
  );
  return Object.fromEntries(Object.entries(drafts).filter(([id]) => !changed.has(id)));
}
