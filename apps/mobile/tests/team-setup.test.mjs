import assert from "node:assert/strict";
import test from "node:test";
import {
  addPairs, applyBalance, autoPairs, everyonePlaced, movePair, moveSolo, removePair, removePlayer,
} from "../src/lib/team-setup.ts";

const team = (name, pairs = [], soloPlayerIds = []) => ({ name, color: "red", pairs, soloPlayerIds });

test("auto-pairing matches the strongest players and leaves an odd one out", () => {
  const players = [["luna", 1100], ["harry", 1300], ["ron", 1000], ["ginny", 1200], ["neville", 900]];
  assert.deepEqual(autoPairs(players.map(([id, rating]) => ({ id, rating }))), [["harry", "ginny"], ["luna", "ron"]]);
});

test("locking a pair takes both off their teams until they are placed together", () => {
  const setup = addPairs({ pairs: [], teams: [team("Fire", [], ["harry"]), team("Ice", [], ["ron", "luna"])] }, [["harry", "ron"]]);
  assert.deepEqual(setup.teams.map((t) => t.soloPlayerIds), [[], ["luna"]]);
  assert.equal(everyonePlaced(setup, 3), false);
});

test("unlinking or deselecting leaves the other pairs on their own teams", () => {
  const setup = { pairs: [["a", "b"], ["c", "d"]], teams: [team("Fire", [["a", "b"]]), team("Ice", [["c", "d"]], ["e"])] };
  assert.deepEqual(removePair(setup, ["a", "b"]), { pairs: [["c", "d"]], teams: [team("Fire"), team("Ice", [["c", "d"]], ["e"])] });
  assert.deepEqual(removePlayer(setup, "b").teams[0].pairs, []);
  assert.deepEqual(removePlayer(setup, "e").teams[1], team("Ice", [["c", "d"]]));
});

test("pairs and solo players move between teams", () => {
  const setup = { pairs: [["a", "b"]], teams: [team("Fire", [["a", "b"]], ["c"]), team("Ice")] };
  assert.deepEqual(movePair(setup, ["a", "b"], 1).teams[1].pairs, [["a", "b"]]);
  assert.deepEqual(moveSolo(setup, "c", 1).teams.map((t) => t.soloPlayerIds), [[], ["c"]]);
});

test("balancing fills the teams and keeps typed names", () => {
  const setup = applyBalance({ pairs: [["a", "b"]], teams: [team("Gryffindor"), team("Slytherin")] }, {
    pairs: [{ id: "p1", player1Id: "a", player2Id: "b" }],
    teams: [{ id: "1", name: "x", color: "", pairIds: ["p1"], soloPlayerIds: [] }, { id: "2", name: "y", color: "", pairIds: [], soloPlayerIds: ["c", "d"] }],
  });
  assert.deepEqual(setup.teams, [team("Gryffindor", [["a", "b"]]), team("Slytherin", [], ["c", "d"])]);
  assert.equal(everyonePlaced(setup, 4), true);
});
