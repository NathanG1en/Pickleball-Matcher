import assert from "node:assert/strict";
import test from "node:test";

import { passwordDraftState } from "../src/lib/password-settings.ts";
import { rallyBall, rallyPaddle, sampleScene, sceneValue } from "../src/lib/scene-motion.ts";

const draft = (next, confirm = next, current = "old-password") => ({ current, next, confirm });

test("a password can be saved once both new ones match and the current one is there", () => {
  assert.equal(passwordDraftState(draft("long-enough-1"), true).canSave, true);
  assert.equal(passwordDraftState(draft("long-enough-1", undefined, " "), true).canSave, false);
  assert.equal(passwordDraftState(draft("long-enough-1", undefined, ""), false).canSave, true);
  assert.equal(passwordDraftState(draft("short"), true).canSave, false);
  assert.equal(passwordDraftState(draft("long-enough-1", "long-enough-2"), true).canSave, false);
});

test("password problems show only when there is enough typed to be sure", () => {
  assert.equal(passwordDraftState(draft("", ""), true).nextError, null);
  assert.match(passwordDraftState(draft("short", ""), true).nextError, /at least 10/);
  assert.equal(passwordDraftState(draft("long-enough-1", "long"), true).confirmError, null);
  assert.match(passwordDraftState(draft("long-enough-1", "long-enough-2"), true).confirmError, /must match/);
});

test("a scene holds its ends and eases between its points", () => {
  const steps = [[0.2, 10, (t) => t ** 2], [0.6, 20]];
  assert.equal(sceneValue(steps, 0), 10);
  assert.equal(sceneValue(steps, 0.4), 12.5);
  assert.equal(sceneValue(steps, 1), 20);
  const { inputRange, outputRange } = sampleScene((time) => sceneValue(steps, time));
  assert.equal(inputRange.length, outputRange.length);
  assert.ok(inputRange.every((time, index) => index === 0 || time > inputRange[index - 1]));
});

test("the dink rally crosses the net and ends where it is drawn at rest", () => {
  assert.ok(rallyBall(700 / 4500 - 0.001).x > 75);
  assert.ok(rallyBall(350 / 4500).y < -35);
  assert.deepEqual(rallyBall(1), { x: 0, y: 0 });
  assert.equal(rallyPaddle("left", 1), 0);
  assert.equal(rallyPaddle("right", 1), 0);
});
