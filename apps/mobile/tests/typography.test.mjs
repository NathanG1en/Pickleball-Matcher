import assert from "node:assert/strict";
import test from "node:test";
import { getFontFamily } from "../src/lib/typography.ts";

test("mobile typography uses the app font families", () => {
  assert.equal(getFontFamily("body"), "PlusJakartaSans_600SemiBold");
  assert.equal(getFontFamily("display"), "BarlowCondensed_800ExtraBold");
  assert.equal(getFontFamily("mono"), "JetBrainsMono_700Bold");
  assert.equal(getFontFamily("wordmark"), "PlusJakartaSans_800ExtraBold");
});

test("explicit text styles retain their font family", () => {
  assert.equal(getFontFamily("body", "PlusJakartaSans_700Bold"), "PlusJakartaSans_700Bold");
});
