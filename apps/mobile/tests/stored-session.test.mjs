import assert from "node:assert/strict";
import test from "node:test";
import { restoreSession } from "../src/lib/stored-session.ts";

const harry = { id: "harry", name: "Harry Potter" };
const open = (changes = {}) =>
  restoreSession({
    readToken: async () => "made-up",
    readAccount: async () => JSON.stringify(harry),
    fetchAccount: async () => ({ ...harry, name: "Harry J. Potter" }),
    ...changes,
  });
const fail = (error) => async () => { throw error; };

test("opening online uses the server's account", async () => {
  assert.deepEqual(await open(), { status: "open", token: "made-up", account: { id: "harry", name: "Harry J. Potter" } });
});

test("opening offline, on a slow connection or while the server is down keeps the person signed in", async () => {
  const expected = { status: "open", token: "made-up", account: harry };
  assert.deepEqual(await open({ fetchAccount: fail(new TypeError("Network request failed")) }), expected);
  assert.deepEqual(await open({ fetchAccount: fail(Object.assign(new Error("Down"), { status: 503 })) }), expected);
  assert.deepEqual(await open({ fetchAccount: () => new Promise(() => {}), timeoutMs: 5 }), expected);
});

test("only the server ending the sign-in signs them out", async () => {
  assert.deepEqual(await open({ fetchAccount: fail(Object.assign(new Error("Ended"), { status: 401 })) }), { status: "ended" });
  assert.deepEqual(await open({ readToken: async () => null }), { status: "none" });
});

test("a phone that never stored the account keeps the token for the next start", async () => {
  for (const readAccount of [async () => null, async () => "{broken", fail(new Error("locked"))]) {
    assert.deepEqual(await open({ readAccount, fetchAccount: fail(new Error("offline")) }), { status: "open", token: "made-up", account: null });
  }
});
