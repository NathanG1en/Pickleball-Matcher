import { describe, expect, it } from "vitest";
import {
  ACTIVE_SESSION_POLL_INTERVAL_MS,
  BACKGROUND_SESSION_POLL_INTERVAL_MS,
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
});
