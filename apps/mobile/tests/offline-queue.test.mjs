import assert from "node:assert/strict";
import test from "node:test";
import { unsavedDrafts } from "../src/lib/live-drafts.ts";
import {
  createOfflineQueue,
  isConnectionFailure,
  ROUND_HELD_MESSAGE,
  sendEntry,
} from "../src/lib/offline-queue.ts";

function memory() {
  const values = new Map();
  return {
    values,
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => void values.set(key, value),
    removeItem: async (key) => void values.delete(key),
  };
}

function phone(storage = memory()) {
  let next = 0;
  const queue = createOfflineQueue({ storage, now: () => new Date("2027-01-02T12:00:00Z"), newId: () => `key-${(next += 1)}` });
  return { queue, storage };
}

const draft = (write, scores = []) => ({
  groupId: "hogwarts", sessionId: "yule-ball", title: "Made up", sessionName: "Yule Ball", scores, write,
});
const score = (matchId, team1Score, matchVersion = 1) =>
  draft({ kind: "match", roundId: "r1", matchId, score: { team1Score, team2Score: 4, matchVersion } });
const round = (roundId = "r1") =>
  draft({ kind: "round", roundId, roundNumber: 1, roundVersion: 1, sessionVersion: 1, results: [], nextLineup: null, reviewNext: false });
const game = (team1Score) =>
  draft({ kind: "game", team1PlayerIds: ["harry"], team2PlayerIds: ["draco"], team1Score, team2Score: 2 });

const sent = (matchVersion) => ({ status: "sent", matchVersion });
const unreachable = { status: "unreachable" };
const refused = (message) => ({ status: "refused", message });
const noop = () => {};
const apiError = (status, message = "No") => Object.assign(new Error(message), { name: "ApiClientError", status });

test("waiting scores are sent once each, in the order they were entered", async () => {
  const { queue, storage } = phone();
  await queue.open("harry");
  await queue.add("harry", score("m1", 11));
  await queue.add("harry", round());
  await queue.add("harry", game(11));
  const kinds = [];
  const done = [];
  await queue.flush("harry", async (entry) => { kinds.push(entry.write.kind); return sent(2); }, (entry) => done.push(entry.id));
  assert.deepEqual(kinds, ["match", "round", "game"]);
  assert.deepEqual(done, ["key-1", "key-2", "key-3"]);
  assert.deepEqual(queue.getEntries(), []);
  assert.equal(storage.values.size, 0);
});

test("two senders at once don't send the same score twice", async () => {
  const { queue } = phone();
  await queue.open("harry");
  await queue.add("harry", game(11));
  let calls = 0;
  const send = async () => { calls += 1; await new Promise((resolve) => setTimeout(resolve, 5)); return sent(); };
  await Promise.all([queue.flush("harry", send, noop), queue.flush("harry", send, noop)]);
  assert.equal(calls, 1);
});

test("a lost connection keeps everything, and the retry uses the same key", async () => {
  const { queue } = phone();
  await queue.open("harry");
  await queue.add("harry", game(11));
  await queue.add("harry", game(15));
  const keys = [];
  await queue.flush("harry", async (entry) => { keys.push(entry.id); return unreachable; }, noop);
  assert.equal(queue.getEntries().length, 2);
  await queue.flush("harry", async (entry) => { keys.push(entry.id); return sent(); }, noop);
  assert.deepEqual(keys, ["key-1", "key-1", "key-2"]);
});

test("waiting scores survive closing the app", async () => {
  const storage = memory();
  const first = phone(storage).queue;
  await first.open("harry");
  await first.add("harry", game(11));
  const second = phone(storage).queue;
  await second.open("harry");
  assert.equal(second.getEntries()[0].write.team1Score, 11);
});

test("another account never sees or sends the first one's scores", async () => {
  const { queue } = phone();
  await queue.open("harry");
  await queue.add("harry", game(11));
  await queue.open("draco");
  assert.deepEqual(queue.getEntries(), []);
  const calls = [];
  const send = async (entry) => { calls.push(entry.id); return sent(); };
  await queue.flush("draco", send, noop);
  // A flush left over from before the switch sends nothing either.
  await queue.flush("harry", send, noop);
  assert.deepEqual(calls, []);
  await queue.open("harry");
  assert.equal(queue.getEntries().length, 1);
});

test("signing out in the middle stops before the next score", async () => {
  const { queue } = phone();
  await queue.open("harry");
  await queue.add("harry", game(11));
  await queue.add("harry", game(15));
  const calls = [];
  await queue.flush("harry", async (entry) => { calls.push(entry.id); await queue.open("draco"); return sent(); }, noop);
  assert.deepEqual(calls, ["key-1"]);
  assert.deepEqual(queue.getEntries(), []);
  await queue.open("harry");
  assert.deepEqual(queue.getEntries().map(({ id }) => id), ["key-2"]);
});

test("a refused score stays with its reason while the others are sent", async () => {
  const { queue } = phone();
  await queue.open("harry");
  await queue.add("harry", game(11));
  await queue.add("harry", game(15));
  await queue.flush("harry", async (entry) => (entry.write.team1Score === 11 ? refused("The session has ended.") : sent()), noop);
  const [left] = queue.getEntries();
  assert.equal(queue.getEntries().length, 1);
  assert.equal(left.refusal, "The session has ended.");
  assert.equal(left.write.team1Score, 11);
  let calls = 0;
  await queue.flush("harry", async () => { calls += 1; return sent(); }, noop);
  assert.equal(calls, 0, "a refused score isn't sent again by itself");
});

test("trying again sends a refused score under a new key, over whatever is there now", async () => {
  const { queue } = phone();
  await queue.open("harry");
  await queue.add("harry", score("m1", 11));
  await queue.flush("harry", async () => refused("Changed"), noop);
  await queue.retry("harry", "key-1");
  const [entry] = queue.getEntries();
  assert.equal(entry.id, "key-2");
  assert.equal(entry.refusal, null);
  assert.equal(entry.write.score.matchVersion, undefined);
  assert.equal(entry.write.score.team1Score, 11);
});

test("only the person's own discard removes a refused score", async () => {
  const { queue } = phone();
  await queue.open("harry");
  await queue.add("harry", game(11));
  await queue.dismiss("harry", "key-1");
  assert.equal(queue.getEntries().length, 1, "a waiting score can't be discarded");
  await queue.flush("harry", async () => refused("No"), noop);
  await queue.dismiss("harry", "key-1");
  assert.deepEqual(queue.getEntries(), []);
});

test("a round isn't finished without a score that was refused, and follows it on a retry", async () => {
  const { queue } = phone();
  await queue.open("harry");
  await queue.add("harry", score("m1", 11));
  await queue.add("harry", round());
  const kinds = [];
  await queue.flush("harry", async (entry) => { kinds.push(entry.write.kind); return refused("Changed"); }, noop);
  assert.deepEqual(kinds, ["match"]);
  assert.equal(queue.getEntries()[1].refusal, ROUND_HELD_MESSAGE);
  await queue.retry("harry", "key-1");
  await queue.flush("harry", async (entry) => { kinds.push(entry.write.kind); return sent(2); }, noop);
  assert.deepEqual(kinds, ["match", "match", "round"]);
});

test("retyping a score before it is sent replaces it", async () => {
  const { queue } = phone();
  await queue.open("harry");
  await queue.add("harry", score("m1", 11));
  await queue.add("harry", score("m2", 9));
  await queue.add("harry", score("m1", 15));
  assert.deepEqual(queue.getEntries().map(({ write }) => [write.matchId, write.score.team1Score]), [["m1", 15], ["m2", 9]]);
});

test("a score that may have arrived is sent again first, and the retyped one follows its version", async () => {
  const { queue } = phone();
  await queue.open("harry");
  await queue.add("harry", score("m1", 11), { id: "direct", attempted: true });
  await queue.add("harry", score("m1", 15));
  const calls = [];
  await queue.flush("harry", async ({ id, write }) => { calls.push([id, write.score.matchVersion]); return sent(calls.length + 1); }, noop);
  assert.deepEqual(calls, [["direct", 1], ["key-1", 2]]);
});

test("a later score for the same match decides, so the earlier refusal isn't shown", async () => {
  const { queue } = phone();
  await queue.open("harry");
  await queue.add("harry", score("m1", 11), { id: "direct", attempted: true });
  await queue.add("harry", score("m1", 15));
  await queue.flush("harry", async ({ id }) => (id === "direct" ? refused("Changed") : sent(3)), noop);
  assert.deepEqual(queue.getEntries(), []);
});

test("saving a match directly clears an old refusal for it only", async () => {
  const { queue } = phone();
  await queue.open("harry");
  await queue.add("harry", score("m1", 11));
  await queue.add("harry", score("m2", 9));
  await queue.flush("harry", async () => refused("Changed"), noop);
  await queue.settle("harry", score("m1", 15).write);
  assert.deepEqual(queue.getEntries().map(({ write }) => write.matchId), ["m2"]);
});

test("a phone that can't store the score says so", async () => {
  const { queue } = phone({ ...memory(), setItem: async () => { throw new Error("disk full"); } });
  await queue.open("harry");
  await assert.rejects(queue.add("harry", game(11)), /disk full/);
});

test("only failures without an answer from Relly count as the connection", () => {
  for (const error of [new TypeError("Network request failed"), apiError(200), apiError(408), apiError(502), apiError(503), apiError(504)]) {
    assert.equal(isConnectionFailure(error), true, String(error.status));
  }
  for (const status of [400, 401, 403, 404, 409, 422, 429, 500]) assert.equal(isConnectionFailure(apiError(status)), false, String(status));
});

test("each kind of entry goes to its own endpoint with its key", async () => {
  const calls = [];
  const record = (name, answer) => async (...args) => { calls.push([name, args.at(-1).idempotencyKey]); return answer; };
  const api = {
    sessions: {
      recordResult: record("recordResult", { match: { version: 7 } }),
      completeRound: record("completeRound", {}),
      advanceRound: record("advanceRound", {}),
    },
    openPlay: { submitGame: record("submitGame", {}) },
  };
  const review = round();
  review.write.reviewNext = true;
  assert.deepEqual(await sendEntry(api, { ...score("m1", 11), id: "a" }), { status: "sent", matchVersion: 7 });
  await sendEntry(api, { ...round(), id: "b" });
  await sendEntry(api, { ...review, id: "c" });
  await sendEntry(api, { ...game(11), id: "d" });
  assert.deepEqual(calls, [["recordResult", "a"], ["advanceRound", "b"], ["completeRound", "c"], ["submitGame", "d"]]);
});

test("what the server answers decides between waiting and refused", async () => {
  const answer = (error) => sendEntry({ openPlay: { submitGame: async () => { throw error; } } }, { ...game(11), id: "a" });
  assert.deepEqual(await answer(new TypeError("offline")), { status: "unreachable" });
  assert.deepEqual(await answer(apiError(401)), { status: "unreachable" });
  assert.deepEqual(await answer(apiError(403, "Only members can log games.")), { status: "refused", message: "Only members can log games." });
  const stale = await sendEntry(
    { sessions: { recordResult: async () => { throw apiError(409, "A match changed. Refresh before saving."); } } },
    { ...score("m1", 11), id: "a" },
  );
  assert.match(stale.message, /Try Again replaces it with yours/);
});

test("typed scores go once the server has them or their round is over", () => {
  const match = (id, status, team1Score = null, team2Score = null) => ({ id, status, team1Score, team2Score });
  const drafts = { a: { team1: "11", team2: "4" }, b: { team1: "9", team2: "11" }, old: { team1: "1", team2: "2" } };
  const rounds = [{ matches: [match("old", "started")] }, { matches: [match("a", "completed", 11, 4), match("b", "completed", 11, 9)] }];
  assert.deepEqual(Object.keys(unsavedDrafts(drafts, rounds)), ["b"]);
  const unchanged = { b: drafts.b };
  assert.equal(unsavedDrafts(unchanged, rounds), unchanged);
});
