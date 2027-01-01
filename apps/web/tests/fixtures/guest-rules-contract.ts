import { writeFileSync } from "node:fs";
import { expect, it } from "vitest";

import type { DomainRepository } from "@/lib/domain/repositories";
import type { NewRosterEntry, PlayerAccountRecord, PlayerRecord } from "@/lib/domain/types";
import { GUEST_RULES_EXPECTED } from "./guest-rules-expected";
import { GuestIdentityService } from "@/lib/domain/guest-identity-service";

/**
 * What linking, claiming and merging guests does today (#224), pinned before the rules
 * move out of SQL. Every scenario seeds through the repository API only, so the same
 * suite runs against Postgres and the in-memory fake, and compares a normalized view of
 * players, ratings, attendance, line-ups, sit-outs and guest profiles.
 *
 * `repository()` must return an empty repository. Set RECORD_GUEST_RULES to a file path to
 * write the views instead of asserting them (used once, against Postgres, to record).
 */
export function guestRulesContract(repository: () => DomainRepository | Promise<DomainRepository>) {
  const at = new Date("2026-10-06T12:00:00.000Z");
  const record = process.env.RECORD_GUEST_RULES;
  const recorded: Record<string, unknown> = {};

  const account = (id: string, name: string, gender: "male" | "female", initialRating: number): PlayerAccountRecord => ({
    id, username: id.replace("acc_", ""), name, gender, skillLevel: "intermediate", initialRating,
    rating: initialRating, ratedGamesPlayed: 0, createdAt: at,
  });
  const player = (id: string, groupId: string, name: string, extra: Partial<NewRosterEntry> = {}): NewRosterEntry => ({
    id, groupId, name, active: true, accountId: null, ...extra,
  });

  /**
   * g1: Riley (account) and guests Gus, Hal and fillers f1-f4. One session with two
   * completed games: m1 Gus+f1 beat f2+f3 while f4 and Riley sit; m2 Riley+f1 lose to
   * f2+f3 while Gus and f4 sit. g2 is empty. Sam has an account but no roster entry.
   */
  async function seed(): Promise<DomainRepository> {
    const repo = await repository();
    await repo.createPlayerAccount(account("acc_riley", "Riley", "female", 1200));
    await repo.createPlayerAccount(account("acc_sam", "Sam", "male", 1000));
    for (const [id, name] of [["g1", "Tuesday"], ["g2", "Saturday"]]) {
      await repo.insertGroup({ id, name, createdAt: at, isPublic: false, ownerAccountId: null });
    }
    await repo.createPlayer(player("riley_g1", "g1", "Riley", { accountId: "acc_riley", gender: "female" }));
    await repo.createPlayer(player("gus", "g1", "Gus"), { initialRating: 900 });
    await repo.createPlayer(player("hal", "g1", "Hal", { gender: "male" }), { initialRating: 1100 });
    for (const id of ["f1", "f2", "f3", "f4"]) await repo.createPlayer(player(id, "g1", id.toUpperCase()), { initialRating: 1000 });

    await repo.insertSession(
      { id: "s1", groupId: "g1", courtCount: 1, status: "active", currentRoundNumber: 2, startedAt: at, endedAt: null, version: 1 },
      [
        { sessionId: "s1", playerId: "riley_g1", joinedRound: 2, leftRound: null },
        { sessionId: "s1", playerId: "gus", joinedRound: 1, leftRound: 2 },
        ...["f1", "f2", "f3", "f4"].map((playerId) => ({ sessionId: "s1", playerId, joinedRound: 1, leftRound: null })),
      ],
    );
    const breakdown = { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 };
    const game = (round: number, team1: [string, string], team2: [string, string], score: [number, number], sits: string[]) => ({
      round: { id: `r${round}`, sessionId: "s1", roundNumber: round, status: "completed" as const, seed: round, scoreBreakdown: breakdown, createdAt: at, startedAt: at, completedAt: at, version: 1 },
      matches: [{
        id: `m${round}`, roundId: `r${round}`, courtNumber: 1, status: "completed" as const,
        team1Score: score[0], team2Score: score[1], completedAt: new Date(at.getTime() + round * 60_000), version: 1,
      }],
      matchPlayers: [
        ...team1.map((playerId) => ({ matchId: `m${round}`, playerId, team: 1 as const, ratingBefore: null, ratingAfter: null })),
        ...team2.map((playerId) => ({ matchId: `m${round}`, playerId, team: 2 as const, ratingBefore: null, ratingAfter: null })),
      ],
      sits: sits.map((playerId) => ({ roundId: `r${round}`, playerId })),
    });
    await repo.insertStartedRound(game(1, ["gus", "f1"], ["f2", "f3"], [11, 7], ["f4", "riley_g1"]));
    await repo.insertStartedRound(game(2, ["riley_g1", "f1"], ["f2", "f3"], [9, 11], ["gus", "f4"]));
    return repo;
  }

  const round = (value: number) => Math.round(value * 1000) / 1000;

  async function view(repo: DomainRepository) {
    const players = [];
    for (const groupId of ["g1", "g2"]) {
      for (const p of await repo.listPlayers(groupId, { includeInactive: true })) {
        players.push({
          id: p.id.startsWith("ply_") ? `new:${p.groupId}:${p.accountId ?? p.guestAccountId}` : p.id,
          groupId: p.groupId, name: p.name, gender: p.gender ?? null, accountId: p.accountId ?? null,
          guestAccountId: p.guestAccountId ?? null, initialRating: p.initialRating, rating: round(p.rating),
          ratedGamesPlayed: p.ratedGamesPlayed, active: p.active, initialRatingEdited: p.initialRatingEdited ?? false,
        });
      }
    }
    players.sort((a, b) => a.id.localeCompare(b.id));
    const attendance = (await repo.listAttendance("s1"))
      .map((a) => ({ playerId: a.playerId, joinedRound: a.joinedRound, leftRound: a.leftRound }))
      .sort((a, b) => a.playerId.localeCompare(b.playerId));
    const rounds = (await repo.listStartedRounds("s1")).map((r) => ({
      round: r.round.id,
      team1: r.matchPlayers.filter((m) => m.team === 1).map((m) => m.playerId).sort(),
      team2: r.matchPlayers.filter((m) => m.team === 2).map((m) => m.playerId).sort(),
      sits: r.sits.map((s) => s.playerId).sort(),
    }));
    const guests = [];
    for (const id of ["guest_gus", "guest_hal", "guest_f1", "guest_kim"]) {
      const guest = await repo.getGuestAccount(id);
      guests.push(guest ? { id, name: guest.name, initialRating: guest.initialRating, rating: round(guest.rating), ratedGamesPlayed: guest.ratedGamesPlayed } : { id, gone: true });
    }
    const accounts = [];
    for (const id of ["acc_riley", "acc_sam"]) {
      const a = await repo.getPlayerAccount(id);
      accounts.push({ id, rating: round(a?.rating ?? 0), ratedGamesPlayed: a?.ratedGamesPlayed ?? 0 });
    }
    return { players, attendance, rounds, guests, accounts };
  }

  async function check(name: string, value: unknown) {
    if (record) {
      recorded[name] = value;
      writeFileSync(record, JSON.stringify(recorded, null, 2));
      return;
    }
    expect(value).toEqual(GUEST_RULES_EXPECTED[name as keyof typeof GUEST_RULES_EXPECTED]);
  }

  async function brief(result: PlayerRecord | null) {
    return result && {
      id: result.id.startsWith("ply_") ? "new" : result.id, name: result.name, accountId: result.accountId ?? null,
      guestAccountId: result.guestAccountId ?? null, username: result.username ?? null,
    };
  }

  it("links a guest to an account already on the roster by folding their history in", async () => {
    const repo = await seed();
    await check("linkIntoExisting.result", await brief(await new GuestIdentityService(repo).linkGuestPlayer("g1", "gus", "acc_riley")));
    await check("linkIntoExisting.view", await view(repo));
  });

  it("links a guest to an account not on the roster by converting the roster entry", async () => {
    const repo = await seed();
    await check("linkConvert.result", await brief(await new GuestIdentityService(repo).linkGuestPlayer("g1", "hal", "acc_sam")));
    await check("linkConvert.view", await view(repo));
  });

  it("refuses to link a guest who played in the same game as the account, changing nothing", async () => {
    const repo = await seed();
    const before = await view(repo);
    await expect(new GuestIdentityService(repo).linkGuestPlayer("g1", "f1", "acc_riley")).rejects.toThrow("Cannot link: these players played in the same match.");
    expect(await view(repo)).toEqual(before);
  });

  it("refuses to link an account player or an unknown account", async () => {
    const repo = await seed();
    await expect(new GuestIdentityService(repo).linkGuestPlayer("g1", "riley_g1", "acc_sam")).rejects.toThrow("Unable to link guest player to that account.");
    await expect(new GuestIdentityService(repo).linkGuestPlayer("g1", "hal", "acc_missing")).rejects.toThrow("Unable to link guest player to that account.");
  });

  it("claims a guest profile across groups, folding where the account plays and converting elsewhere", async () => {
    const repo = await seed();
    await repo.addGuestAccountToGroup("guest_gus", "g2");
    const result = await new GuestIdentityService(repo).claimGuestAccount("guest_gus", "acc_riley");
    await check("claim.result", result && { username: result.username, mergedGroupIds: [...result.mergedGroupIds].sort() });
    await check("claim.view", await view(repo));
  });

  it("refuses to claim a guest who played in the same game as the account", async () => {
    const repo = await seed();
    const before = await view(repo);
    await expect(new GuestIdentityService(repo).claimGuestAccount("guest_f1", "acc_riley")).rejects.toThrow("Cannot claim: this guest and your account played in the same match.");
    expect(await view(repo)).toEqual(before);
    await expect(new GuestIdentityService(repo).claimGuestAccount("guest_missing", "acc_riley")).rejects.toThrow("Unable to claim this guest profile.");
  });

  it("links a guest to another guest profile in the same group, keeping the source starting rating when asked", async () => {
    const repo = await seed();
    await check("guestLinkSource.result", await brief(await new GuestIdentityService(repo).linkGuestToGuestAccount("g1", "hal", "guest_gus", { startingRatingSource: "source" })));
    await check("guestLinkSource.view", await view(repo));
  });

  it("links a guest from another group to a guest profile, keeping the target starting rating by default", async () => {
    const repo = await seed();
    await repo.createPlayer(player("kim", "g2", "Kim", { gender: "female" }), { initialRating: 1300 });
    await check("guestLinkTarget.result", await brief(await new GuestIdentityService(repo).linkGuestToGuestAccount("g2", "kim", "guest_gus")));
    await check("guestLinkTarget.view", await view(repo));
  });

  it("refuses to link guest profiles that played together, and treats the same profile as a no-op", async () => {
    const repo = await seed();
    const before = await view(repo);
    await expect(new GuestIdentityService(repo).linkGuestToGuestAccount("g1", "f1", "guest_gus")).rejects.toThrow("Cannot link: these players played in the same match.");
    expect(await view(repo)).toEqual(before);
    expect((await new GuestIdentityService(repo).linkGuestToGuestAccount("g1", "gus", "guest_gus"))?.id).toBe("gus");
    expect(await view(repo)).toEqual(before);
    await expect(new GuestIdentityService(repo).linkGuestToGuestAccount("g1", "riley_g1", "guest_gus")).rejects.toThrow("Unable to link to that guest profile.");
  });

  it("merges guest duplicates into one roster entry under a trimmed name", async () => {
    const repo = await seed();
    await check("merge.result", await brief(await new GuestIdentityService(repo).mergeGuestPlayers("g1", "gus", ["hal", "gus"], "  Gus H  ")));
    await check("merge.view", await view(repo));
  });

  it("refuses to merge account players", async () => {
    const repo = await seed();
    await expect(new GuestIdentityService(repo).mergeGuestPlayers("g1", "riley_g1", ["hal"], "X")).rejects.toThrow("Target player is not a valid guest player in this group.");
    await expect(new GuestIdentityService(repo).mergeGuestPlayers("g1", "gus", ["riley_g1"], "X")).rejects.toThrow("One or more players to merge are not valid guest players in this group.");
  });
}
