import assert from "node:assert/strict";
import test from "node:test";
import { createQuickSessionStore, saveKeyFor } from "../src/lib/quick-session-store.ts";

function memory(initial = null) {
  const world = { value: initial, fails: false };
  return {
    world,
    getItem: async () => world.value,
    setItem: async (_key, value) => { if (world.fails) throw new Error("disk full"); world.value = value; },
  };
}
const EMPTY = { playerNames: "", courtCount: 1, courtSizes: [4] };
const session = { name: "Quick Session", isPublic: false, courtPlayerCounts: [2], players: [], rounds: [], currentRound: null };

test("a quick session is still there after closing the app", async () => {
  const storage = memory();
  const first = createQuickSessionStore(storage, EMPTY);
  await first.load();
  await first.update({ session });
  const second = createQuickSessionStore(storage, EMPTY);
  await second.load();
  assert.deepEqual(second.getState().session, session);
  assert.equal(second.getState().isLoaded, true);
});

test("an unreadable session starts with an empty form", async () => {
  const store = createQuickSessionStore(memory("{broken"), EMPTY);
  await store.load();
  assert.equal(store.getState().session, null);
  assert.equal(store.getState().draft.playerNames, "");
});

test("the screen says when the phone can't store a change, and recovers", async () => {
  const storage = memory();
  const store = createQuickSessionStore(storage, EMPTY);
  await store.load();
  storage.world.fails = true;
  await store.update({ session });
  assert.equal(store.getState().isStored, false);
  assert.deepEqual(store.getState().session, session);
  storage.world.fails = false;
  await store.update({ session });
  assert.equal(store.getState().isStored, true);
});

test("sending the same session again keeps its key, and a changed one gets its own", () => {
  const last = { key: "first", body: "a" };
  assert.equal(saveKeyFor(last, "a", () => "new"), "first");
  assert.equal(saveKeyFor(last, "b", () => "new"), "new");
  assert.equal(saveKeyFor(null, "a", () => "new"), "new");
});
