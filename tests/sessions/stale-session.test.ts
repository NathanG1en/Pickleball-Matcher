import { describe, expect, it } from "vitest";

import { isStaleSessionError } from "@/lib/sessions/stale-session";

describe("isStaleSessionError", () => {
  it("matches all server stale-session, round, match, lineup, and request errors", () => {
    expect(isStaleSessionError("The session changed. Refresh and try again.")).toBe(true);
    expect(isStaleSessionError("The session changed. Refresh the lineup before starting.")).toBe(true);
    expect(isStaleSessionError("The session changed. Refresh before continuing.")).toBe(true);
    expect(isStaleSessionError("The round changed. Refresh before continuing.")).toBe(true);
    expect(isStaleSessionError("A match changed. Refresh before saving.")).toBe(true);
    expect(isStaleSessionError("A match changed. Refresh the session before saving these scores.")).toBe(true);
    expect(isStaleSessionError("The lineup is out of date: Jordan left. Refresh the lineup before starting.")).toBe(true);
    expect(isStaleSessionError("This request is no longer pending. Refresh to see the decision.")).toBe(true);
  });

  it("does not match ordinary validation or permission errors", () => {
    expect(isStaleSessionError(null)).toBe(false);
    expect(isStaleSessionError(undefined)).toBe(false);
    expect(isStaleSessionError("")).toBe(false);
    expect(isStaleSessionError("Scores cannot be tied.")).toBe(false);
    expect(isStaleSessionError("You are not authorized to manage this session.")).toBe(false);
    expect(isStaleSessionError("Failed to save match results.")).toBe(false);
  });
});
