import { describe, expect, it } from "vitest";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import { replayRatings } from "@/lib/domain/rating-replay";
import { calculateSynergyReplay } from "@/lib/domain/synergy-replay";
import type { GroupRecord, PlayerAccountRecord, PlayerRecord } from "@/lib/domain/types";
import { GuestIdentityService } from "@/lib/domain/guest-identity-service";

function makeGroup(id: string, name: string, ownerAccountId: string): GroupRecord {
  return {
    id,
    name,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    isPublic: false,
    ownerAccountId,
  };
}

function makeAccount(id: string, username: string, name: string): PlayerAccountRecord {
  return {
    id,
    username,
    name,
    gender: "male",
    isPublic: true,
    skillLevel: "intermediate",
    initialRating: 1000,
    rating: 1000,
    ratedGamesPlayed: 0,
    createdAt: new Date("2026-01-01T00:00:00Z"),
  };
}

describe("Scoped Guest Accounts", () => {
  it("automatically backs created guests with a guest account and share token", async () => {
    const repo = new InMemoryRepositories({
      groups: [makeGroup("g1", "Tuesday Night", "acc_host")],
    });

    await repo.createPlayer({
      id: "p_guest_1",
      groupId: "g1",
      name: "Jordan Guest",
      gender: "male",
      initialRating: 1000,
      rating: 1000,
      ratedGamesPlayed: 0,
      active: true,
      accountId: null,
    });

    const players = await repo.listPlayers("g1");
    expect(players).toHaveLength(1);
    expect(players[0].accountId).toBeNull();
    expect(players[0].guestAccountId).toBe("guest_p_guest_1");
    expect(players[0].guestShareToken).toBeTruthy();

    const fetchedByToken = await repo.getGuestAccountByShareToken(players[0].guestShareToken!);
    expect(fetchedByToken?.id).toBe("guest_p_guest_1");
    expect(fetchedByToken?.name).toBe("Jordan Guest");
  });

  it("shares one unified rating across groups for a linked guest account and excludes guests from synergy", async () => {
    const repo = new InMemoryRepositories({
      groups: [
        makeGroup("g1", "Tuesday Night", "acc_host"),
        makeGroup("g2", "Saturday Morning", "acc_host"),
      ],
      playerAccounts: [
        makeAccount("acc_host", "host", "Host"),
        makeAccount("acc_p2", "player2", "Player Two"),
        makeAccount("acc_p3", "player3", "Player Three"),
      ],
      players: [
        {
          id: "p_host_g1",
          groupId: "g1",
          name: "Host",
          initialRating: 1000,
          rating: 1000,
          ratedGamesPlayed: 0,
          active: true,
          accountId: "acc_host",
        },
        {
          id: "p_2_g1",
          groupId: "g1",
          name: "Player Two",
          initialRating: 1000,
          rating: 1000,
          ratedGamesPlayed: 0,
          active: true,
          accountId: "acc_p2",
        },
        {
          id: "p_3_g1",
          groupId: "g1",
          name: "Player Three",
          initialRating: 1000,
          rating: 1000,
          ratedGamesPlayed: 0,
          active: true,
          accountId: "acc_p3",
        },
      ],
    });

    // Create guest in g1 and add the same guest account to g2
    await repo.createPlayer({
      id: "p_guest_g1",
      groupId: "g1",
      name: "Shared Guest",
      initialRating: 1000,
      rating: 1000,
      ratedGamesPlayed: 0,
      active: true,
      accountId: null,
    });
    const g1Guest = (await repo.listPlayers("g1")).find((p) => p.id === "p_guest_g1")!;
    const g2Guest = await repo.addGuestAccountToGroup(g1Guest.guestAccountId!, "g2");
    expect(g2Guest?.guestAccountId).toBe(g1Guest.guestAccountId);

    // Record a completed match in g1 where Shared Guest + Host win
    repo.state.replayMatches.push({
      id: "m_1",
      groupId: "g1",
      status: "completed",
      completedAt: new Date("2026-01-02T00:00:00Z"),
      team1: ["p_guest_g1", "p_host_g1"],
      team2: ["p_2_g1", "p_3_g1"],
      team1Score: 11,
      team2Score: 5,
      synergyEligible: true,
    });

    await replayRatings("g1", repo);

    // Both g1 and g2 rows for Shared Guest should reflect the updated unified rating
    const g1Players = await repo.listPlayers("g1");
    const g2Players = await repo.listPlayers("g2");
    const updatedG1Guest = g1Players.find((p) => p.id === "p_guest_g1")!;
    const updatedG2Guest = g2Players.find((p) => p.guestAccountId === g1Guest.guestAccountId)!;

    expect(updatedG1Guest.rating).toBeGreaterThan(1000);
    expect(updatedG1Guest.ratedGamesPlayed).toBe(1);
    expect(updatedG2Guest.rating).toBe(updatedG1Guest.rating);
    expect(updatedG2Guest.ratedGamesPlayed).toBe(1);

    // Synergy replay must NOT include guest pairings (only claimed account pairs: acc_p2 + acc_p3)
    const allPlayers = await repo.listPlayers(undefined, { includeInactive: true });
    const synergies = calculateSynergyReplay(allPlayers, repo.state.replayMatches, repo.state.ratingSnapshots);
    expect(synergies).toHaveLength(1);
    expect(synergies[0].accountId1).toBe("acc_p2");
    expect(synergies[0].accountId2).toBe("acc_p3");
  });

  it("scopes listSharedGroupGuests strictly to groups the user is a host or organizer of", async () => {
    const repo = new InMemoryRepositories({
      groups: [
        makeGroup("g1", "My Group 1", "acc_org"),
        makeGroup("g2", "My Group 2", "acc_org"),
        makeGroup("g_member_only", "Member Only Group", "acc_stranger"),
        makeGroup("g_stranger", "Stranger Group", "acc_stranger"),
      ],
      playerAccounts: [
        makeAccount("acc_org", "org", "Organizer"),
        makeAccount("acc_stranger", "stranger", "Stranger"),
      ],
      players: [
        {
          id: "p_org_member_only",
          groupId: "g_member_only",
          name: "Organizer",
          initialRating: 1000,
          rating: 1000,
          ratedGamesPlayed: 0,
          active: true,
          accountId: "acc_org",
        },
      ],
    });

    await repo.createPlayer({
      id: "p_known",
      groupId: "g2",
      name: "Known Guest",
      initialRating: 1050,
      rating: 1050,
      ratedGamesPlayed: 2,
      active: true,
      accountId: null,
    });
    await repo.createPlayer({
      id: "p_member_group_guest",
      groupId: "g_member_only",
      name: "Member Group Guest",
      initialRating: 1020,
      rating: 1020,
      ratedGamesPlayed: 1,
      active: true,
      accountId: null,
    });
    await repo.createPlayer({
      id: "p_unknown",
      groupId: "g_stranger",
      name: "Stranger Guest",
      initialRating: 1100,
      rating: 1100,
      ratedGamesPlayed: 4,
      active: true,
      accountId: null,
    });

    const shared = await repo.listSharedGroupGuests("acc_org", "g1");
    expect(shared.map((g) => g.name)).toEqual(["Known Guest"]);
    expect(shared[0].sourceGroupName).toBe("My Group 2");
  });

  it("merges same-group duplicate guests via linkGuestToGuestAccount and rejects same-match collisions", async () => {
    const repo = new InMemoryRepositories({
      groups: [makeGroup("g1", "Group 1", "acc_host")],
      playerAccounts: [makeAccount("acc_host", "host", "Host")],
    });

    const gA: PlayerRecord = {
      id: "p_ga",
      groupId: "g1",
      name: "Alex A",
      initialRating: 1000,
      rating: 1000,
      ratedGamesPlayed: 0,
      active: true,
      accountId: null,
    };
    const gB: PlayerRecord = {
      id: "p_gb",
      groupId: "g1",
      name: "Alex B",
      initialRating: 1000,
      rating: 1000,
      ratedGamesPlayed: 0,
      active: true,
      accountId: null,
    };
    await repo.createPlayer(gA);
    await repo.createPlayer(gB);

    // Put both guests in the exact same match -> linking must be rejected
    repo.state.matchPlayers.push(
      { matchId: "m_collision", playerId: "p_ga", team: 1, ratingBefore: 1000, ratingAfter: 1010 },
      { matchId: "m_collision", playerId: "p_gb", team: 2, ratingBefore: 1000, ratingAfter: 990 },
    );

    await expect(
      new GuestIdentityService(repo).linkGuestToGuestAccount("g1", "p_ga", "guest_p_gb"),
    ).rejects.toThrow("Cannot link: these players played in the same match.");

    // Clear the collision and merge cleanly
    repo.state.matchPlayers = [];
    const merged = await new GuestIdentityService(repo).linkGuestToGuestAccount("g1", "p_ga", "guest_p_gb");
    expect(merged?.id).toBe("p_gb");
    expect(merged?.guestAccountId).toBe("guest_p_gb");

    // Orphaned guest_p_ga account should be cleaned up
    expect(await repo.getGuestAccount("guest_p_ga")).toBeNull();
    expect(await repo.listPlayers("g1")).toHaveLength(1);
  });

  it("merges every group occurrence of a guest profile and removes it from later merge search", async () => {
    const repo = new InMemoryRepositories({
      groups: [
        makeGroup("g1", "Group 1", "acc_host"),
        makeGroup("g2", "Group 2", "acc_host"),
        makeGroup("g3", "Group 3", "acc_host"),
      ],
    });

    await repo.createPlayer({
      id: "p_source_g1",
      groupId: "g1",
      name: "Source Guest",
      initialRating: 1000,
      rating: 1000,
      ratedGamesPlayed: 0,
      active: true,
      accountId: null,
    });
    const sourceInG2 = await repo.addGuestAccountToGroup("guest_p_source_g1", "g2");
    for (const [id, name] of [
      ["p_partner", "Partner"],
      ["p_opponent_1", "Opponent One"],
      ["p_opponent_2", "Opponent Two"],
    ]) {
      await repo.createPlayer({
        id,
        groupId: "g2",
        name,
        initialRating: 1000,
        rating: 1000,
        ratedGamesPlayed: 0,
        active: true,
        accountId: null,
      });
    }
    await repo.createPlayer({
      id: "p_target_g3",
      groupId: "g3",
      name: "Target Guest",
      initialRating: 1200,
      rating: 1200,
      ratedGamesPlayed: 0,
      active: true,
      accountId: null,
    });
    repo.state.replayMatches.push({
      id: "m_source_g2",
      groupId: "g2",
      status: "completed",
      completedAt: new Date("2026-02-01T00:00:00Z"),
      team1: [sourceInG2!.id, "p_partner"],
      team2: ["p_opponent_1", "p_opponent_2"],
      team1Score: 11,
      team2Score: 5,
      synergyEligible: true,
    });

    const merged = await new GuestIdentityService(repo).linkGuestToGuestAccount("g1", "p_source_g1", "guest_p_target_g3", {
      startingRatingSource: "source",
    });

    expect(merged?.guestAccountId).toBe("guest_p_target_g3");
    expect(await repo.getGuestAccount("guest_p_source_g1")).toBeNull();
    const g1Merged = (await repo.listPlayers("g1")).find((player) => player.guestAccountId === "guest_p_target_g3");
    const g2Merged = (await repo.listPlayers("g2")).find((player) => player.guestAccountId === "guest_p_target_g3");
    const g3Merged = (await repo.listPlayers("g3")).find((player) => player.id === "p_target_g3");
    expect(g2Merged).toMatchObject({
      guestAccountId: "guest_p_target_g3",
      initialRating: 1000,
    });
    expect(g1Merged?.rating).toBeGreaterThan(1000);
    expect(g2Merged?.rating).toBe(g1Merged?.rating);
    expect(g3Merged?.rating).toBe(g1Merged?.rating);
    expect(g3Merged?.initialRating).toBe(1000);
    expect(await repo.listSharedGroupGuests("acc_host", "g2")).toEqual([]);
  });

  it("rejects linking a guest to a claimed account if they played in the same match", async () => {
    const repo = new InMemoryRepositories({
      groups: [makeGroup("g1", "Group 1", "acc_host")],
      playerAccounts: [makeAccount("acc_host", "host", "Host")],
      players: [
        {
          id: "p_host",
          groupId: "g1",
          name: "Host",
          initialRating: 1000,
          rating: 1000,
          ratedGamesPlayed: 0,
          active: true,
          accountId: "acc_host",
        },
      ],
    });

    await repo.createPlayer({
      id: "p_guest",
      groupId: "g1",
      name: "Guest",
      initialRating: 1000,
      rating: 1000,
      ratedGamesPlayed: 0,
      active: true,
      accountId: null,
    });

    repo.state.matchPlayers.push(
      { matchId: "m_same", playerId: "p_host", team: 1, ratingBefore: 1000, ratingAfter: 1010 },
      { matchId: "m_same", playerId: "p_guest", team: 2, ratingBefore: 1000, ratingAfter: 990 },
    );

    await expect(new GuestIdentityService(repo).linkGuestPlayer("g1", "p_guest", "acc_host")).rejects.toThrow(
      "Cannot link: these players played in the same match.",
    );
  });

  it("counts rated groups per guest account to guard cross-group starting rating edits", async () => {
    const repo = new InMemoryRepositories({
      groups: [
        makeGroup("g1", "Group 1", "acc_host"),
        makeGroup("g2", "Group 2", "acc_host"),
      ],
    });

    await repo.createPlayer({
      id: "p_guest_g1",
      groupId: "g1",
      name: "Traveler",
      initialRating: 1000,
      rating: 1000,
      ratedGamesPlayed: 0,
      active: true,
      accountId: null,
    });
    const g2Guest = await repo.addGuestAccountToGroup("guest_p_guest_g1", "g2");

    repo.state.matches.push(
      {
        id: "m1",
        roundId: "r1",
        courtNumber: 1,
        status: "completed",
        team1Score: 11,
        team2Score: 7,
        completedAt: new Date("2026-01-02T00:00:00Z"),
        version: 1,
      },
      {
        id: "m2",
        roundId: "r2",
        courtNumber: 1,
        status: "completed",
        team1Score: 11,
        team2Score: 8,
        completedAt: new Date("2026-01-03T00:00:00Z"),
        version: 1,
      },
    );
    repo.state.matchPlayers.push(
      { matchId: "m1", playerId: "p_guest_g1", team: 1, ratingBefore: 1000, ratingAfter: 1010 },
      { matchId: "m2", playerId: g2Guest!.id, team: 1, ratingBefore: 1010, ratingAfter: 1020 },
    );

    expect(await repo.countGuestAccountRatedGroups("guest_p_guest_g1")).toBe(2);
  });

  it("computes cross-group sessions, wins, and losses via getGuestAccountStats", async () => {
    const repo = new InMemoryRepositories({
      groups: [
        makeGroup("g1", "Group 1", "acc_host"),
        makeGroup("g2", "Group 2", "acc_host"),
      ],
    });

    await repo.createPlayer({
      id: "p_guest_g1",
      groupId: "g1",
      name: "Stat Guest",
      initialRating: 1000,
      rating: 1000,
      ratedGamesPlayed: 0,
      active: true,
      accountId: null,
    });
    const g2Guest = await repo.addGuestAccountToGroup("guest_p_guest_g1", "g2");

    const emptyBreakdown = {
      playingTime: 0,
      consecutiveSit: 0,
      partnerRepeat: 0,
      skillBalance: 0,
      opponentRepeat: 0,
      tieBreak: 0,
      total: 0,
    };

    repo.state.rounds.push(
      {
        id: "r1",
        sessionId: "s1",
        roundNumber: 1,
        status: "completed",
        seed: 1,
        scoreBreakdown: emptyBreakdown,
        createdAt: new Date("2026-01-02T00:00:00Z"),
        startedAt: new Date("2026-01-02T00:00:00Z"),
        completedAt: new Date("2026-01-02T01:00:00Z"),
        version: 1,
      },
      {
        id: "r2",
        sessionId: "s2",
        roundNumber: 1,
        status: "completed",
        seed: 2,
        scoreBreakdown: emptyBreakdown,
        createdAt: new Date("2026-01-03T00:00:00Z"),
        startedAt: new Date("2026-01-03T00:00:00Z"),
        completedAt: new Date("2026-01-03T01:00:00Z"),
        version: 1,
      },
    );
    repo.state.matches.push(
      {
        id: "m_win",
        roundId: "r1",
        courtNumber: 1,
        status: "completed",
        team1Score: 11,
        team2Score: 6,
        completedAt: new Date("2026-01-02T01:00:00Z"),
        version: 1,
      },
      {
        id: "m_loss",
        roundId: "r2",
        courtNumber: 1,
        status: "completed",
        team1Score: 11,
        team2Score: 9,
        completedAt: new Date("2026-01-03T01:00:00Z"),
        version: 1,
      },
    );
    repo.state.matchPlayers.push(
      { matchId: "m_win", playerId: "p_guest_g1", team: 1, ratingBefore: 1000, ratingAfter: 1010 },
      { matchId: "m_loss", playerId: g2Guest!.id, team: 2, ratingBefore: 1010, ratingAfter: 1002 },
    );

    const stats = await repo.getGuestAccountStats("guest_p_guest_g1");
    expect(stats).toEqual({ sessions: 2, wins: 1, losses: 1 });
  });

  it("claims a guest account across multiple groups into a registered account and invalidates the guest account", async () => {
    const repo = new InMemoryRepositories({
      groups: [
        makeGroup("g1", "Tuesday Night", "acc_host"),
        makeGroup("g2", "Saturday Morning", "acc_host"),
      ],
      playerAccounts: [
        makeAccount("acc_host", "host", "Host"),
        makeAccount("acc_claimer", "jordan_real", "Jordan Real"),
      ],
    });

    await repo.createPlayer({
      id: "p_guest_g1",
      groupId: "g1",
      name: "Jordan Guest",
      initialRating: 1000,
      rating: 1000,
      ratedGamesPlayed: 0,
      active: true,
      accountId: null,
    });
    await repo.addGuestAccountToGroup("guest_p_guest_g1", "g2");

    const claimed = await new GuestIdentityService(repo).claimGuestAccount("guest_p_guest_g1", "acc_claimer");
    expect(claimed?.username).toBe("jordan_real");
    expect(claimed?.mergedGroupIds).toEqual(["g1", "g2"]);

    // Guest account is retired so the share link cannot be claimed twice
    expect(await repo.getGuestAccount("guest_p_guest_g1")).toBeNull();

    // Both groups now point to acc_claimer
    const g1Players = await repo.listPlayers("g1");
    const g2Players = await repo.listPlayers("g2");
    expect(g1Players[0].accountId).toBe("acc_claimer");
    expect(g2Players[0].accountId).toBe("acc_claimer");
  });

  it("rejects claiming a guest account if the guest and claimer played in the same match", async () => {
    const repo = new InMemoryRepositories({
      groups: [makeGroup("g1", "Group 1", "acc_host")],
      playerAccounts: [
        makeAccount("acc_host", "host", "Host"),
        makeAccount("acc_claimer", "claimer", "Claimer"),
      ],
      players: [
        {
          id: "p_claimer",
          groupId: "g1",
          name: "Claimer",
          initialRating: 1000,
          rating: 1000,
          ratedGamesPlayed: 0,
          active: true,
          accountId: "acc_claimer",
        },
      ],
    });

    await repo.createPlayer({
      id: "p_guest",
      groupId: "g1",
      name: "Guest",
      initialRating: 1000,
      rating: 1000,
      ratedGamesPlayed: 0,
      active: true,
      accountId: null,
    });

    repo.state.matchPlayers.push(
      { matchId: "m_same", playerId: "p_claimer", team: 1, ratingBefore: 1000, ratingAfter: 1010 },
      { matchId: "m_same", playerId: "p_guest", team: 2, ratingBefore: 1000, ratingAfter: 990 },
    );

    await expect(new GuestIdentityService(repo).claimGuestAccount("guest_p_guest", "acc_claimer")).rejects.toThrow(
      "Cannot claim: this guest and your account played in the same match.",
    );
  });

  it("lets organizers pick source vs target starting rating on guest merge and preserves initialRatingEdited", async () => {
    const repo = new InMemoryRepositories({
      groups: [makeGroup("g1", "Group 1", "acc_host")],
      playerAccounts: [makeAccount("acc_host", "host", "Host")],
    });

    await repo.createPlayer({
      id: "p_source",
      groupId: "g1",
      name: "Alex Source",
      initialRating: 1000, // 3.5 DUPR
      rating: 1000,
      ratedGamesPlayed: 0,
      active: true,
      accountId: null,
      initialRatingEdited: true,
    });
    await repo.createPlayer({
      id: "p_target",
      groupId: "g1",
      name: "Alex Target",
      initialRating: 1200, // 4.0 DUPR
      rating: 1200,
      ratedGamesPlayed: 0,
      active: true,
      accountId: null,
      initialRatingEdited: false,
    });

    const merged = await new GuestIdentityService(repo).linkGuestToGuestAccount("g1", "p_source", "guest_p_target", {
      startingRatingSource: "source",
    });

    expect(merged?.initialRating).toBe(1000);
    expect(merged?.initialRatingEdited).toBe(true);
    const guestAccount = await repo.getGuestAccount("guest_p_target");
    expect(guestAccount?.initialRating).toBe(1000);
  });
});
