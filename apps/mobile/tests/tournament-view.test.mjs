import assert from "node:assert/strict";
import test from "node:test";
import {
  bracketChampion,
  bracketRounds,
  keepUnchangedDrafts,
  matchState,
  parseBracketScores,
} from "../src/lib/tournament-view.ts";

const match = (id, round, matchNumber, p1, p2, extra = {}) => ({
  id, round, matchNumber, participant1Id: p1, participant2Id: p2, score1: null, score2: null, winnerId: null, status: "pending", ...extra,
});
const participants = ["harry", "ron", "draco", "neville"].map((id) => ({ id, name: id, playerIds: [id] }));
const done = (winnerId) => ({ winnerId, status: "completed", score1: 11, score2: 5 });
const bracket = (...matches) => ({ division: "mens_singles", participants, matches, roundNames: ["Semifinals", "Finals"] });

test("rounds keep their names and mark the last as the final", () => {
  const rounds = bracketRounds(bracket(match("f", 2, 1, null, null), match("a", 1, 1, "harry", "ron"), match("b", 1, 2, "draco", "neville")));
  assert.deepEqual(rounds.map((r) => [r.name, r.matches.length, r.isFinals]), [["Semifinals", 2, false], ["Finals", 1, true]]);
  assert.deepEqual(bracketRounds(undefined), []);
});

test("a champion needs a decided final that the winner still plays in", () => {
  const semis = [match("a", 1, 1, "harry", "ron", done("harry")), match("b", 1, 2, "draco", "neville", done("draco"))];
  assert.equal(bracketChampion(bracket(...semis, match("f", 2, 1, "harry", "draco"))), null);
  assert.equal(bracketChampion(bracket(...semis, match("f", 2, 1, "harry", "draco", done("harry"))))?.id, "harry");
  assert.equal(bracketChampion(bracket(...semis, match("f", 2, 1, "ron", "draco", done("harry")))), null);
});

test("each match reads as skipped, done, in play or waiting", () => {
  assert.equal(matchState(match("a", 1, 1, "harry", null, { status: "bye" })), "Skipped");
  assert.equal(matchState(match("a", 1, 1, "harry", "ron", done("ron"))), "Done");
  assert.equal(matchState(match("a", 1, 1, "harry", "ron")), "In Play");
  assert.equal(matchState(match("a", 1, 1, "harry", null)), "Waiting");
});

test("scores must both be there, differ and be 0 to 99", () => {
  assert.deepEqual(parseBracketScores({ s1: "11", s2: " 7" }), { ok: true, scores: [11, 7] });
  assert.deepEqual(parseBracketScores({ s1: "", s2: " " }), { ok: true, scores: null });
  assert.match(parseBracketScores({ s1: "11", s2: "" }).error, /both participants/);
  assert.match(parseBracketScores({ s1: "9", s2: "9" }).error, /tied/);
  for (const s1 of ["100", "-1", "1.5", "x"]) assert.match(parseBracketScores({ s1, s2: "3" }).error, /0 and 99/);
});

test("saving a semifinal clears drafts only for the matches it changed", () => {
  const before = bracket(match("a", 1, 1, "harry", "ron", done("harry")), match("b", 1, 2, "draco", "neville"), match("f", 2, 1, "harry", null));
  const after = bracket(match("a", 1, 1, "harry", "ron", done("ron")), match("b", 1, 2, "draco", "neville"), match("f", 2, 1, "ron", null));
  const draft = { s1: "4", s2: "" };
  assert.deepEqual(keepUnchangedDrafts({ a: draft, b: draft, f: draft }, before, after), { b: draft });
});
