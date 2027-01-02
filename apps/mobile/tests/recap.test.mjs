import assert from "node:assert/strict";
import test from "node:test";
import { balanceHeadline } from "../src/lib/recap/balance-text.ts";
import { shouldShowRecapInvitation } from "../src/lib/recap/invitation-rule.ts";
import { rallyBall, rallySwing } from "../src/lib/recap/rally-motion.ts";

test("poster headlines break where the PWA breaks them", () => {
  const lines = {
    "You lived on the court in 2026": "YOU LIVED ON THE\nCOURT IN 2026",
    "Do you do anything besides play pickleball?": "DO YOU DO\nANYTHING BESIDES\nPLAY PICKLEBALL?",
    "Your partner in crime": "YOUR PARTNER IN CRIME",
    "You two need to work things out.": "YOU TWO NEED TO\nWORK THINGS OUT.",
    "You know practically everyone.": "YOU KNOW\nPRACTICALLY\nEVERYONE.",
    "The ratings committee would like a word.": "THE RATINGS\nCOMMITTEE WOULD\nLIKE A WORD.",
  };
  for (const [text, expected] of Object.entries(lines)) {
    assert.equal(balanceHeadline(text, 273 / 33.44), expected);
  }
});

test("the recap invitation shows only until the account or the phone has seen it", () => {
  assert.equal(shouldShowRecapInvitation({ seen: false }, false), true);
  assert.equal(shouldShowRecapInvitation({ seen: true }, false), false);
  assert.equal(shouldShowRecapInvitation({ seen: false }, true), false);
  assert.equal(shouldShowRecapInvitation({ seen: false }, null), false);
  assert.equal(shouldShowRecapInvitation(null, false), false);
});

test("the rally starts and ends with a ball at each paddle", () => {
  assert.deepEqual(rallyBall("deep", 0), { x: 24, y: 45 });
  assert.deepEqual(rallyBall("deep", 1), { x: 24, y: 45 });
  assert.deepEqual(rallyBall("dink", 0.5), { x: 276, y: 45 });
  assert.deepEqual(rallyBall("dink", 1.5), { x: 276, y: 45 });
  assert.ok(Math.abs(rallyBall("deep", 0.3).y - 73) < 0.001);
  assert.equal(rallySwing(0), 16);
});
