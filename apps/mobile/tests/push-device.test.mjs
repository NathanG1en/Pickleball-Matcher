import assert from "node:assert/strict";
import test from "node:test";
import { alertPath, createPushDevice, PushNotSetUpError } from "../src/lib/push-device.ts";

/** A phone and a server that remembers which account each token alerts. */
function phone({ permission = "askable", answer = "granted", stored = null, setUp = true } = {}) {
  const world = { permission, stored, asked: 0, stopped: 0, online: true, sessionValid: true, server: new Map() };
  const device = createPushDevice({
    getPermission: async () => world.permission,
    requestPermission: async () => { world.asked += 1; return (world.permission = answer); },
    getToken: async () => "ExponentPushToken[made-up]",
    stopAlerts: async () => { world.stopped += 1; },
    readStored: async () => world.stored,
    writeStored: async (value) => { world.stored = value; },
    newDeviceId: () => "made-up-device-0001",
    deviceLabel: "iPhone app",
    checkSetUp: () => { if (!setUp) throw new PushNotSetUpError(); },
  });
  const api = (accountId) => {
    const call = (run) => async (...args) => {
      if (!world.online) throw new Error("offline");
      if (!world.sessionValid) throw new Error("401");
      return run(...args);
    };
    return { push: {
      registerToken: call((input) => { world.server.set(input.token, accountId); world.deviceId = input.deviceId; }),
      removeToken: call((token) => { if (world.server.get(token) === accountId) world.server.delete(token); }),
    } };
  };
  return { world, device, api, alerted: () => [...world.server.values()] };
}

test("opening the app never asks for permission or registers a player who didn't turn alerts on", async () => {
  for (const permission of ["askable", "granted", "blocked"]) {
    const { world, device, api, alerted } = phone({ permission });
    assert.deepEqual(await device.sync(api("harry"), "harry"), { enabled: false, permission });
    assert.equal(world.asked, 0);
    assert.deepEqual(alerted(), []);
  }
});

test("turning alerts on asks once, registers, and the next start registers again", async () => {
  const { world, device, api, alerted } = phone();
  assert.deepEqual(await device.enable(api("harry"), "harry"), { enabled: true, permission: "granted" });
  assert.equal(world.asked, 1);
  assert.equal(world.deviceId, "made-up-device-0001");
  world.server.clear();
  assert.equal((await device.sync(api("harry"), "harry")).enabled, true);
  assert.deepEqual(alerted(), ["harry"]);
  assert.equal(world.asked, 1);
});

test("a refusal registers nothing, and a blocked phone isn't asked again", async () => {
  const { world, device, api, alerted } = phone({ answer: "blocked" });
  assert.deepEqual(await device.enable(api("harry"), "harry"), { enabled: false, permission: "blocked" });
  assert.deepEqual(await device.enable(api("harry"), "harry"), { enabled: false, permission: "blocked" });
  assert.equal(world.asked, 1);
  assert.deepEqual(alerted(), []);
});

test("a build without an Expo project says so before asking for permission", async () => {
  const { world, device, api } = phone({ setUp: false });
  await assert.rejects(device.enable(api("harry"), "harry"), PushNotSetUpError);
  assert.equal(world.asked, 0);
});

test("signing out stops that account's alerts, and it keeps its choice for the next sign-in", async () => {
  const { world, device, api, alerted } = phone();
  await device.enable(api("harry"), "harry");
  await device.release(api("harry"));
  assert.deepEqual(alerted(), []);
  assert.equal(world.stopped, 0);
  assert.equal((await device.sync(api("luna"), "luna")).enabled, false);
  assert.equal((await device.sync(api("harry"), "harry")).enabled, true);
  assert.deepEqual(alerted(), ["harry"]);
});

test("a sign-out the server can't accept stops alerts on the phone", async () => {
  for (const change of [{ online: false }, { sessionValid: false }]) {
    const { world, device, api } = phone();
    await device.enable(api("harry"), "harry");
    Object.assign(world, change);
    await device.release(api("harry"));
    assert.equal(world.stopped, 1);
  }
  const { world, device, api } = phone();
  await device.enable(api("harry"), "harry");
  await device.release(null);
  assert.equal(world.stopped, 1);
  await device.release(null);
  assert.equal(world.stopped, 1);
});

test("a quick switch of account leaves the new one registered", async () => {
  const { device, api, alerted } = phone();
  await device.enable(api("harry"), "harry");
  await Promise.all([device.release(api("harry")), device.enable(api("luna"), "luna")]);
  assert.deepEqual(alerted(), ["luna"]);
});

test("turning alerts off lasts, and isn't reported when the server can't be reached", async () => {
  const { world, device, api, alerted } = phone();
  await device.enable(api("harry"), "harry");
  world.online = false;
  await assert.rejects(device.disable(api("harry"), "harry"));
  // Still on, and an offline start says so.
  assert.equal((await device.sync(api("harry"), "harry")).enabled, true);
  world.online = true;
  await device.disable(api("harry"), "harry");
  assert.deepEqual(alerted(), []);
  assert.equal((await device.sync(api("harry"), "harry")).enabled, false);
});

test("alerts turned off in the phone's Settings are removed from the server", async () => {
  const { world, device, api, alerted } = phone();
  await device.enable(api("harry"), "harry");
  world.permission = "blocked";
  assert.deepEqual(await device.sync(api("harry"), "harry"), { enabled: false, permission: "blocked" });
  assert.deepEqual(alerted(), []);
});

test("unreadable saved data starts again instead of failing", async () => {
  const { device, api } = phone({ stored: "{nope" });
  assert.equal((await device.enable(api("harry"), "harry")).enabled, true);
});

test("an alert opens its page, and anything unexpected opens Home", () => {
  assert.equal(alertPath({ url: "/g/grp_1/polls/poll_1" }), "/g/grp_1/polls/poll_1");
  assert.equal(alertPath({ url: "/g/grp_1" }), "/g/grp_1");
  for (const data of [null, undefined, {}, { url: 4 }, { url: "https://evil.example" }, { url: "//evil.example" }, { url: "/g/x/../../y" }]) {
    assert.equal(alertPath(data), "/");
  }
});
