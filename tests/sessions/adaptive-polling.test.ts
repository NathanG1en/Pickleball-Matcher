import { describe, expect, it } from "vitest";
import {
  ACTIVE_SESSION_POLL_INTERVAL_MS,
  BACKGROUND_SESSION_POLL_INTERVAL_MS,
  MAX_SESSION_POLL_BACKOFF_MS,
  getSessionPollDelay,
} from "@/lib/sessions/adaptive-polling";

describe("adaptive session polling", () => {
  it("uses a jittered two-second cadence in the foreground", () => {
    expect(getSessionPollDelay(false, () => 0)).toBe(1_800);
    expect(getSessionPollDelay(false, () => 0.5)).toBe(ACTIVE_SESSION_POLL_INTERVAL_MS);
    expect(getSessionPollDelay(false, () => 1)).toBe(2_200);
  });

  it("uses a jittered twenty-second cadence in a background tab", () => {
    expect(getSessionPollDelay(true, () => 0)).toBe(18_000);
    expect(getSessionPollDelay(true, () => 0.5)).toBe(BACKGROUND_SESSION_POLL_INTERVAL_MS);
    expect(getSessionPollDelay(true, () => 1)).toBe(22_000);
  });

  it("doubles the wait for each failure in a row, up to a minute (#292)", () => {
    const middle = () => 0.5;
    expect([0, 1, 2, 3, 4, 5, 6].map((failures) => getSessionPollDelay(false, middle, failures)))
      .toEqual([2_000, 4_000, 8_000, 16_000, 32_000, MAX_SESSION_POLL_BACKOFF_MS, MAX_SESSION_POLL_BACKOFF_MS]);
    expect(getSessionPollDelay(false, middle, 1_000)).toBe(MAX_SESSION_POLL_BACKOFF_MS);
  });

  it("backs a background tab off too, never below its normal wait", () => {
    const middle = () => 0.5;
    expect([0, 1, 2].map((failures) => getSessionPollDelay(true, middle, failures)))
      .toEqual([BACKGROUND_SESSION_POLL_INTERVAL_MS, 40_000, MAX_SESSION_POLL_BACKOFF_MS]);
  });
});
