import assert from "node:assert/strict";
import test from "node:test";
import { addMonths, calendarWeeks, monthOf } from "../src/lib/calendar-month.ts";
import { fitChips } from "../src/lib/fit-chips.ts";
import { ratingAtPosition, snapRating } from "../src/lib/rating-steps.ts";

test("chips that fit in the allowed rows need no toggle", () => {
  assert.equal(fitChips([], 300, 8, 3, 80), null);
  assert.equal(fitChips([100, 100, 100, 100], 210, 8, 2, 80), null);
});

test("overflowing chips leave room for the toggle on the last row", () => {
  // Two per row, so three rows hold six; the toggle takes the sixth place.
  assert.equal(fitChips(Array(9).fill(100), 210, 8, 3, 80), 5);
  // A toggle too wide to sit beside a chip takes the whole last row.
  assert.equal(fitChips(Array(9).fill(100), 210, 8, 3, 150), 4);
});

test("at least one chip always shows", () => {
  assert.equal(fitChips([500, 500, 500], 300, 8, 1, 80), 1);
});

test("a calendar month starts on Sunday and fills whole weeks", () => {
  const weeks = calendarWeeks({ year: 2027, month: 1 });
  assert.equal(weeks[0][0], null);
  assert.deepEqual(weeks[0][1], { day: 1, value: "2027-02-01" });
  assert.ok(weeks.every((week) => week.length === 7));
  assert.equal(weeks.flat().filter(Boolean).length, 28);
});

test("months step across years", () => {
  assert.deepEqual(monthOf("2027-01-02"), { year: 2027, month: 0 });
  assert.deepEqual(addMonths({ year: 2027, month: 0 }, -1), { year: 2026, month: 11 });
  assert.deepEqual(addMonths({ year: 2026, month: 11 }, 1), { year: 2027, month: 0 });
});

test("the rating slider snaps to quarters inside its range", () => {
  assert.equal(snapRating(3.6), 3.5);
  assert.equal(snapRating(9), 6);
  assert.equal(ratingAtPosition(0, 300, 12), 2);
  assert.equal(ratingAtPosition(150, 300, 12), 4);
  assert.equal(ratingAtPosition(400, 300, 12), 6);
});
