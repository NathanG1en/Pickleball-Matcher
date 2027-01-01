import { beforeEach, describe, expect, it } from "vitest";

import type { GroupAccess } from "@/lib/auth/group-access";
import { RosterService } from "@/lib/domain/roster-service";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

const NOW = new Date("2026-06-10T12:00:00Z");

function player(id: string, extra: Record<string, unknown> = {}) {
  return { id, groupId: "g1", name: id, initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true, ...extra };
}

/** A GroupAccess stand-in for the group checks the service makes. */
function access(organizer: boolean, groupId = "g1"): GroupAccess {
  return {
    groupId,
    accountId: "acc-host",
    group: async () => (groupId === "g1" ? { id: "g1", name: "Group", createdAt: NOW } : null),
    isOrganizer: async () => organizer,
    isHost: async () => organizer,
  } as unknown as GroupAccess;
}

describe("RosterService", () => {
  let repository: InMemoryRepositories;
  let service: RosterService;

  beforeEach(() => {
    repository = new InMemoryRepositories({
      groups: [
        { id: "g1", name: "Group", createdAt: NOW },
        { id: "g-home", name: "Cy's group", createdAt: NOW, ownerAccountId: "acc-host" },
      ],
      playerAccounts: [{ id: "acc-1", username: "ann", name: "Ann", skillLevel: "intermediate", initialRating: 1000, createdAt: NOW }],
      players: [
        player("member", { accountId: "acc-1", name: "Ann" }),
        player("guest-a", { name: "Bo Smith" }),
        player("guest-b", { name: "Bo  Smith" }),
        player("edited", { initialRatingEdited: true }),
        player("cy", { groupId: "g-home", name: "Cy", guestAccountId: "ga-1" }),
        player("home-member", { groupId: "g-home", name: "Ann", accountId: "acc-1" }),
      ],
      guestAccounts: [
        { id: "ga-1", name: "Cy", initialRating: 950, rating: 950, ratedGamesPlayed: 0, shareToken: "share-token-1", createdAt: NOW },
      ],
      sessions: [{ id: "s1", groupId: "g1", status: "active", courtCount: 1, currentRoundNumber: 0, version: 1, startedAt: NOW, endedAt: null }],
    });
    let id = 0;
    service = new RosterService(repository, { nextId: (prefix) => `${prefix}_${++id}` });
  });

  it("adds a guest with its starting rating and an id from its dependencies", async () => {
    const added = await service.createGuest("g1", { name: "Di", initialRating: 1200 });
    expect(added).toMatchObject({ id: "p_1", name: "Di", rating: 1200, ratedGamesPlayed: 0, gender: null });
  });

  it("keeps registered players' details theirs and a guest's starting rating to one confirmed edit", async () => {
    await expect(service.updatePlayer({ groupId: "g1", playerId: "missing", active: false })).rejects.toThrow("Player not found in group");
    await expect(service.updatePlayer({ groupId: "g1", playerId: "member", name: "X" })).rejects.toThrow(
      "Cannot edit the name of a registered player account",
    );
    await expect(service.updatePlayer({ groupId: "g1", playerId: "edited", initialRating: 900, confirmInitialRating: 900 })).rejects.toThrow(
      "This guest's starting rating has already been edited once and cannot be changed again.",
    );
    await expect(service.updatePlayer({ groupId: "g1", playerId: "guest-a", initialRating: 900, confirmInitialRating: 901 })).rejects.toThrow(
      "Type the new starting rating twice to confirm.",
    );
    await service.updatePlayer({ groupId: "g1", playerId: "guest-a", initialRating: 900, confirmInitialRating: 900 });
    const roster = await repository.listPlayers("g1", { includeInactive: true });
    expect(roster.find((p) => p.id === "guest-a")).toMatchObject({ initialRating: 900, initialRatingEdited: true });
  });

  it("imports into a session, checking in existing players and skipping ones already there or unnamed", async () => {
    const result = await service.importPlayers("g1", "s1", [
      { kind: "account", accountId: "acc-1" },
      { kind: "guest", name: "bo smith", initialRating: 1000 },
      { kind: "guest", name: "  New   Guest ", initialRating: 1100 },
      { kind: "guest", name: "new guest", initialRating: 1100 },
      { kind: "guest_account", guestAccountId: "ga-1" },
    ], "acc-host");

    expect(result.sessionId).toBe("s1");
    expect(result.addedPlayers.map((p) => p.name)).toEqual(["Ann", "Bo Smith", "New Guest", "Cy"]);
    expect(result).toMatchObject({ addedCount: 4, skippedCount: 1, errors: [] });
    expect((await repository.listAttendance("s1")).map((a) => a.playerId).sort()).toHaveLength(4);
  });

  it("refuses imports into another group's session", async () => {
    await expect(service.importPlayers("g2", "s1", [{ kind: "account", accountId: "acc-1" }], "acc-host")).rejects.toThrow("Session not found.");
  });

  it("checks the group and organizer before merging or linking guests", async () => {
    await expect(service.mergeGuests(access(false), "guest-a", ["guest-b"], "Bo")).rejects.toThrow(
      "Only the host or a group organizer can merge guest players.",
    );
    await expect(service.linkGuestToAccount(access(true, "nope"), "guest-a", "acc-1")).rejects.toThrow("Group not found.");
    await expect(service.mergeGuests(access(true), "member", ["guest-b"], "Bo")).rejects.toThrow(
      "Registered account players cannot be merged as guests.",
    );
    const merged = await service.mergeGuests(access(true), "guest-a", ["guest-b"], "Bo Smith");
    expect(merged.id).toBe("guest-a");
    expect((await repository.listPlayers("g1", { includeInactive: true })).some((p) => p.id === "guest-b")).toBe(false);
  });

  it("uses a guest profile only for its organizers or holders of its share link", async () => {
    const refusal = "Ask an organizer of this guest's group for their share link first.";
    // acc-1 is on a roster with the guest, which shows them the guest's id but isn't enough.
    await expect(service.addGuestProfile("g1", "ga-1", { accountId: "acc-1" })).rejects.toThrow(refusal);
    await expect(service.addGuestProfile("g1", "ga-1", { accountId: "acc-1", shareToken: "wrong" })).rejects.toThrow(refusal);
    await expect(service.linkGuestProfiles("g1", "guest-a", "ga-1", "acc-1")).rejects.toThrow(refusal);
    const imported = await service.importPlayers("g1", null, [{ kind: "guest_account", guestAccountId: "ga-1" }], "acc-1");
    expect(imported).toMatchObject({ addedCount: 0, errors: [refusal] });

    expect(await service.addGuestProfile("g1", "ga-1", { accountId: "acc-1", shareToken: "share-token-1" })).toMatchObject({ name: "Cy" });
    expect(await service.addGuestProfile("g1", "ga-1", { accountId: "acc-host" })).toMatchObject({ name: "Cy" });
  });

  it("offers a guest's shared profile for import only to the source group's organizers", async () => {
    const source = (organizer: boolean) => ({
      groupId: "g-home",
      accountId: organizer ? "acc-host" : "acc-1",
      group: async () => ({ id: "g-home", name: "Cy's group", createdAt: NOW }),
      isOrganizer: async () => organizer,
      accountPlayer: async () => player("home-member"),
    }) as unknown as GroupAccess;
    const cy = async (organizer: boolean) =>
      (await service.importableGroupPlayers(source(organizer), "g1")).find((p) => p.name === "Cy");
    expect((await cy(true))?.guestAccountId).toBe("ga-1");
    expect(await cy(false)).toMatchObject({ guestAccountId: null, rating: 950 });
  });

  it("resolves guest share links from a URL or bare token and refuses claims when signed out", async () => {
    expect(await service.resolveGuestShareLink("https://example.test/guests/share-token-1")).toMatchObject({ guestAccountId: "ga-1", name: "Cy" });
    await expect(service.resolveGuestShareLink("nothing")).rejects.toThrow("No guest profile found for that link.");
    await expect(service.claimGuestProfile(null, "share-token-1")).rejects.toThrow(
      "Sign in or create an account to claim this guest profile.",
    );
    await expect(service.claimGuestProfile("acc-1", "unknown")).rejects.toThrow(
      "This guest profile has already been claimed or no longer exists.",
    );
  });
});
