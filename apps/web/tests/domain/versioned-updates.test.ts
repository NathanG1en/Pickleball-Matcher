import { describe } from "vitest";

import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import { versionedUpdateContract } from "../fixtures/versioned-update-contract";

// Before #228 the in-memory repository overwrote sessions, rounds and matches without
// checking their version, so unit tests could not catch a stale or missing version.
describe("InMemoryRepositories versioned updates", () => {
  versionedUpdateContract(() => new InMemoryRepositories({
    groups: [{ id: "group-1", name: "Tuesday Pickleball", createdAt: new Date("2026-10-06T12:00:00.000Z") }],
    players: ["a", "b"].map((id) => ({ id, groupId: "group-1", name: id.toUpperCase(), initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true })),
  }));
});
