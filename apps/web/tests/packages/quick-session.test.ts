import { describe, expect, it } from "vitest";

import {
  addPlayerToTemporaryState,
  commitQuickRound,
  courtSpots,
  defaultCourtSizes,
  draftWithNames,
  hasQuickScores,
  isQuickRoundScored,
  MAX_QUICK_PLAYERS,
  parsePlayerNames,
  proposeQuickRound,
  quickCourtFormat,
  quickCourtSummary,
  reshuffleQuickRound,
  startQuickSession,
  unlinkedNameMatches,
  withQuickScore,
} from "@relly/core/temporary/session";
import type { TemporaryGroupState } from "@relly/core/temporary/types";

const NAMES = ["Harry Potter", "Hermione Granger", "Ron Weasley", "Ginny Weasley", "Luna Lovegood"];
const started = (names = NAMES) => {
  let id = 0;
  return startQuickSession(draftWithNames(names.join("\n")), () => `p${(id += 1)}`)!;
};
const withRound = (state: TemporaryGroupState) => {
  const proposal = proposeQuickRound(state, state.rounds.length + 1, 1);
  if (!proposal.ok) throw new Error(proposal.error);
  return { ...state, currentRound: proposal.round };
};

describe("quick session rules", () => {
  it("reads names by line or comma and picks courts that fit them", () => {
    expect(parsePlayerNames(" Harry,\n\nRon , Luna")).toEqual(["Harry", "Ron", "Luna"]);
    expect(draftWithNames(NAMES.join(",")).courtCount).toBe(1);
    expect(draftWithNames([...NAMES, "Cho Chang", "Draco Malfoy"].join(",")).courtSizes).toEqual([4, 3]);
    expect(defaultCourtSizes(5, 2)).toEqual([3, 2]);
  });

  it("starts only when every court can be filled", () => {
    const ids = () => "p";
    expect(startQuickSession(draftWithNames("Harry"), ids)).toBeNull();
    expect(startQuickSession({ playerNames: "Harry\nRon", courtCount: 1, courtSizes: [4] }, ids)).toBeNull();
    const tooMany = Array.from({ length: MAX_QUICK_PLAYERS + 1 }, (_, index) => `Player ${index}`).join("\n");
    expect(startQuickSession(draftWithNames(tooMany), ids)).toBeNull();
    expect(started().players.map(({ name }) => name)).toEqual(NAMES);
  });

  it("gives the person who sat out a game in the next round", () => {
    let state: TemporaryGroupState = withRound(started());
    const [sitter] = state.currentRound!.sitting;
    state = withQuickScore(withQuickScore(state, 0, 1, "11"), 0, 2, "6");
    state = withRound(commitQuickRound(state));
    expect(state.currentRound!.roundNumber).toBe(2);
    expect(state.currentRound!.sitting).not.toContain(sitter);
  });

  it("completes a round only with a different whole score for both teams", () => {
    const state = withRound(started());
    expect(hasQuickScores(state.currentRound!)).toBe(false);
    const tied = withQuickScore(withQuickScore(state, 0, 1, "11"), 0, 2, "11");
    expect(isQuickRoundScored(tied.currentRound!)).toBe(false);
    expect(commitQuickRound(tied)).toBe(tied);
    expect(withQuickScore(tied, 0, 1, "1.5").currentRound!.courts[0]!.team1Score).toBeNull();
    const done = commitQuickRound(withQuickScore(tied, 0, 2, "8"));
    expect(done).toMatchObject({ currentRound: null, rounds: [{ roundNumber: 1 }] });
  });

  it("seats a late arrival on the bench until the next round", () => {
    const result = addPlayerToTemporaryState(withRound(started()), "  Cho Chang ", "late");
    if (!result.ok) throw new Error(result.error);
    expect(result.state.players.at(-1)).toMatchObject({ id: "late", name: "Cho Chang" });
    expect(result.state.currentRound!.sitting).toContain("late");
    expect(addPlayerToTemporaryState(started(), " ", "x")).toMatchObject({ ok: false });
  });

  it("reshuffles to another lineup, or says there isn't one", () => {
    let seed = 1;
    const state = withRound(started());
    const next = reshuffleQuickRound(state, () => (seed += 1));
    if (next.ok) expect(next.round.roundNumber).toBe(1);
    const duel = withRound(started(["Harry Potter", "Draco Malfoy"]));
    expect(reshuffleQuickRound(duel, () => (seed += 1))).toMatchObject({ ok: false });
  });

  it("describes courts in words", () => {
    const state = started();
    expect(courtSpots(state.courtPlayerCounts)).toBe(4);
    expect(quickCourtSummary(state)).toBe("1 court · 4 playing · 1 sitting out");
    expect(quickCourtFormat({ team1: ["a", "b"], team2: ["c"] })).toBe("2v1 · Unrated");
    expect(quickCourtFormat({ team1: ["a"], team2: ["c"] })).toBe("Singles · Unrated");
  });

  it("finds session players with a member's name until they are linked", () => {
    const players = [{ id: "q1", name: "harry potter " }, { id: "q2", name: "Dobby" }];
    const roster = [{ id: "m1", name: "Harry Potter" }];
    expect(unlinkedNameMatches(players, roster, {}).map(({ quickPlayer }) => quickPlayer.id)).toEqual(["q1"]);
    expect(unlinkedNameMatches(players, roster, { q1: "m1" })).toEqual([]);
  });
});
