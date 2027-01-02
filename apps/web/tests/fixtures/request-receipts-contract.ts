import { beforeEach, expect, it } from "vitest";

import { actorOf, GroupAccess } from "@/lib/auth/group-access";
import { OpenPlayService } from "@/lib/domain/open-play-service";
import { QuickSessionService, type QuickSessionInput } from "@/lib/domain/quick-session-service";
import type { DomainRepository } from "@/lib/domain/repositories";
import { SessionService } from "@/lib/domain/session-service";

const NOW = new Date("2027-01-02T18:00:00.000Z");
const PLAYERS = ["harry", "hermione", "ron", "ginny"];
export const GAME_INPUT = {
  groupId: "g1", sessionId: "open",
  team1PlayerIds: ["harry", "hermione"], team2PlayerIds: ["ron", "ginny"], team1Score: 11, team2Score: 6,
};
export const HARRY = (key: string) => ({ accountId: "acc_harry", key });

export const QUICK_SESSION: QuickSessionInput = {
  name: "Great Hall Pickup", isPublic: false, courtPlayerCounts: [2],
  players: [{ id: "q1", name: "Luna Lovegood", rating: 1000 }, { id: "q2", name: "Neville Longbottom", rating: 1000 }],
  rounds: [{ roundNumber: 1, seed: 1, sitting: [], courts: [{ courtNumber: 1, team1: ["q1"], team2: ["q2"], team1Score: 11, team2Score: 4 }] }],
};

/** One open play session and one matchmaking session in its first round, run by Harry and Hermione. */
export async function seedReceipts(repository: DomainRepository) {
  let id = 0;
  const dependencies = { now: () => NOW, nextId: (kind: string) => `${kind}_${++id}`, nextSeed: () => 1 };
  for (const name of ["harry", "hermione"]) {
    await repository.createPlayerAccount({
      id: `acc_${name}`, username: name, name, passwordHash: null, skillLevel: "intermediate", initialRating: 1000, createdAt: NOW,
    });
  }
  await repository.insertGroup({ id: "g1", name: "Dumbledore's Army", createdAt: NOW, isPublic: false, ownerAccountId: "acc_harry" });
  for (const name of PLAYERS) {
    const accountId = ["harry", "hermione"].includes(name) ? `acc_${name}` : null;
    await repository.createPlayer({ id: name, groupId: "g1", name, active: true, accountId }, { initialRating: 1000 });
  }
  await repository.insertSession(
    { id: "open", groupId: "g1", courtCount: 1, status: "active", currentRoundNumber: 1, startedAt: NOW, endedAt: null, version: 1, type: "open_play" },
    PLAYERS.map((playerId) => ({ sessionId: "open", playerId, joinedRound: 1, leftRound: null, joinedAt: NOW, leftAt: null })),
  );
  const sessions = new SessionService(repository, dependencies);
  const session = await sessions.startSession({ groupId: "g1", courtCount: 1, playerIds: PLAYERS });
  const round = await sessions.startRound(session.id, await sessions.proposeRound(session.id, 1));
  const [{ matches }] = await repository.listStartedRounds(session.id);
  return {
    sessions,
    openPlay: new OpenPlayService(repository, dependencies),
    quick: new QuickSessionService(repository, { now: () => NOW, nextId: (prefix) => `${prefix}_${++id}` }),
    access: (accountId: string) => new GroupAccess(repository, "g1", actorOf(accountId)),
    sessionId: session.id,
    round,
    score: { matchId: matches[0].id, team1Score: 11, team2Score: 8, matchVersion: matches[0].version },
  };
}

/**
 * Sending a write again with its key answers with the first one and saves nothing (#354).
 * `repository()` must return an empty repository.
 */
export function requestReceiptsContract(newRepository: () => DomainRepository | Promise<DomainRepository>) {
  let repository: DomainRepository;
  let world: Awaited<ReturnType<typeof seedReceipts>>;
  const games = async () => (await repository.listSessionGames("open")).length;

  beforeEach(async () => {
    repository = await newRepository();
    world = await seedReceipts(repository);
  });

  it("logs an open play game once, even if the session ended before the repeat", async () => {
    const { openPlay, access } = world;
    const first = await openPlay.submitGame(access("acc_harry"), GAME_INPUT, HARRY("k1"));
    await openPlay.end(access("acc_harry"), GAME_INPUT);
    const again = await openPlay.submitGame(access("acc_harry"), GAME_INPUT, HARRY("k1"));
    expect(again.match.id).toBe(first.match.id);
    expect(again.session.status).toBe("completed");
    expect(await games()).toBe(1);
  });

  it("keeps one account's key apart from another's", async () => {
    const { openPlay, access } = world;
    await openPlay.submitGame(access("acc_harry"), GAME_INPUT, HARRY("k1"));
    await openPlay.submitGame(access("acc_hermione"), GAME_INPUT, { accountId: "acc_hermione", key: "k1" });
    expect(await games()).toBe(2);
  });

  it("forgets the key of a refused write, so it can be sent again", async () => {
    const { openPlay, access } = world;
    const withStranger = { ...GAME_INPUT, team1PlayerIds: ["draco", "hermione"] };
    await expect(openPlay.submitGame(access("acc_harry"), withStranger, HARRY("k1"))).rejects.toThrow();
    await openPlay.submitGame(access("acc_harry"), GAME_INPUT, HARRY("k1"));
    expect(await games()).toBe(1);
  });

  it("says so when the saved game was deleted, instead of logging it again", async () => {
    const { openPlay, access } = world;
    const { match } = await openPlay.submitGame(access("acc_harry"), GAME_INPUT, HARRY("k1"));
    await openPlay.deleteGame(access("acc_harry"), { ...GAME_INPUT, matchId: match.id });
    await expect(openPlay.submitGame(access("acc_harry"), GAME_INPUT, HARRY("k1"))).rejects.toThrow(/then deleted/);
    expect(await games()).toBe(0);
  });

  it("answers a repeated score instead of calling it out of date", async () => {
    const { sessions, score } = world;
    const first = await sessions.recordResult(score, { groupId: "g1" }, HARRY("k1"));
    expect(await sessions.recordResult(score, { groupId: "g1" }, HARRY("k1"))).toEqual(first);
    // The same score under a new key is a different write, and is out of date.
    await expect(sessions.recordResult(score, { groupId: "g1" }, HARRY("k2"))).rejects.toThrow(/changed/);
  });

  it("finishes a round once", async () => {
    const { sessions, round, score } = world;
    const first = await sessions.completeRound(round.id, round.version, [score], HARRY("k1"));
    expect(await sessions.completeRound(round.id, round.version, [score], HARRY("k1"))).toEqual(first);
    await expect(sessions.completeRound(round.id, round.version, [score], HARRY("k2"))).rejects.toThrow(/already finished/);
  });

  it("finishes a round and starts the next one once", async () => {
    const { sessions, round, score, sessionId } = world;
    const input = { sessionId, roundId: round.id, results: [score], request: HARRY("k1") };
    const first = await sessions.saveAndStartNextRound(input);
    const again = await sessions.saveAndStartNextRound(input);
    expect(again.startedRound.round.id).toBe(first.startedRound.round.id);
    expect(await repository.listStartedRounds(sessionId)).toHaveLength(2);
  });

  it("saves a quick session into one new group", async () => {
    const first = await world.quick.save("acc_harry", null, QUICK_SESSION, HARRY("k1"));
    expect(await world.quick.save("acc_harry", null, QUICK_SESSION, HARRY("k1"))).toBe(first);
    expect(await repository.getGroupsByName(QUICK_SESSION.name)).toHaveLength(1);
    expect(await repository.listSessions(first)).toHaveLength(1);
  });

  it("refuses a key already used for something else", async () => {
    const { openPlay, sessions, access, score } = world;
    await openPlay.submitGame(access("acc_harry"), GAME_INPUT, HARRY("k1"));
    await expect(sessions.recordResult(score, { groupId: "g1" }, HARRY("k1"))).rejects.toThrow(/already used/);
  });
}
