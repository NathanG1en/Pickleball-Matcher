import { z } from "zod";

/** Ids as the app makes them; no trimming or coercion, so odd input is refused rather than fixed. */
const id = (what: string) =>
  z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/, "Invalid id").describe(what);

export const groupId = id("The group's id, from list_my_groups.");
export const sessionId = id("The session's id, from list_sessions.");
export const playerId = id("A player's id, from get_group_roster.");
export const roundId = id("The current round's id, from get_session.");
export const matchId = id("The game's id, from get_session.");

export const courtCount = z.number().int().min(1).max(32).describe("How many courts are in use.");
export const playersPerCourt = z.array(z.number().int().min(2).max(4)).min(1).max(32)
  .describe("Players on each court, in court order: 4 for doubles, 3 for two against one, 2 for singles. Leave out to let the app decide.");

export const score = z.number().int().min(0).max(99);
export const team = z.array(playerId).min(1).max(2);
