import type { MatchScoreDraft } from "./score-drafts";

interface DraftMatch {
  readonly id: string;
  readonly status: string;
  readonly team1Score: number | null;
  readonly team2Score: number | null;
}

/**
 * The typed scores the server doesn't have yet. Drops those it has saved, and those of rounds that
 * are over. Returns the same object when nothing changes.
 */
export function unsavedDrafts(
  drafts: Record<string, MatchScoreDraft>,
  startedRounds: readonly { readonly matches: readonly DraftMatch[] }[],
): Record<string, MatchScoreDraft> {
  const current = new Map((startedRounds.at(-1)?.matches ?? []).map((match) => [match.id, match]));
  const kept = Object.entries(drafts).filter(([matchId, draft]) => {
    const match = current.get(matchId);
    if (!match) return false;
    const isSaved =
      match.status === "completed" && draft.team1 === String(match.team1Score) && draft.team2 === String(match.team2Score);
    return !isSaved;
  });
  return kept.length === Object.keys(drafts).length ? drafts : Object.fromEntries(kept);
}
