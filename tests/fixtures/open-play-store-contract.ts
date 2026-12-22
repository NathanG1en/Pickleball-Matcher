import { expect, it } from "vitest";

import { OpenPlaySession } from "@/lib/domain/open-play";
import { openPlayStore } from "@/lib/domain/open-play-store";
import type { DomainRepository } from "@/lib/domain/repositories";
import type { PlayerRecord } from "@/lib/domain/types";

/**
 * What the open play store saves and loads (#230), on any repository. It seeds through the
 * repository API only, so the same suite runs against Postgres and the in-memory fake. It
 * also pins the storage shape pages still read: one round per session holding its games.
 *
 * `repository()` must return an empty repository.
 */
export function openPlayStoreContract(repository: () => DomainRepository | Promise<DomainRepository>) {
  const START = new Date("2026-12-20T18:00:00.000Z");
  const at = (minutes: number) => new Date(START.getTime() + minutes * 60_000);

  let counter = 0;
  const ids = {
    nextId: (kind: "session" | "round" | "match") => `${kind}_${++counter}`,
    nextSeed: () => 7,
  };

  const player = (id: string): PlayerRecord => ({
    id, groupId: "g1", name: id, initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true, accountId: null,
  });
  const lineup = { team1PlayerIds: ["a", "b"], team2PlayerIds: ["c", "d"], team1Score: 11, team2Score: 6 };
  const roster = new Set(["a", "b", "c", "d"]);

  async function seed(): Promise<DomainRepository> {
    counter = 0;
    const repo = await repository();
    await repo.insertGroup({ id: "g1", name: "Open Club", createdAt: START, isPublic: false, ownerAccountId: null });
    for (const id of ["a", "b", "c", "d"]) await repo.createPlayer(player(id));
    return repo;
  }

  function started(): OpenPlaySession {
    return OpenPlaySession.start({
      id: "s1", groupId: "g1", name: "Friday", startedAt: START, recordedAt: at(2),
      checkedIn: ["a", "b", "c", "d"].map((playerId) => ({
        sessionId: "s1", playerId, joinedRound: 1, leftRound: null, joinedAt: START, leftAt: null,
      })),
    });
  }

  async function createdWithGame(repo: DomainRepository) {
    const store = openPlayStore(repo, ids);
    await store.create(started());
    const loaded = (await store.load("s1"))!;
    const decision = loaded.recordGame({ ...lineup, id: "m1" }, roster, at(20));
    if (!decision.ok) throw new Error(decision.error);
    await store.insertGame(loaded, decision.value.game, decision.value.recordedAt);
  }

  it("loads a created session as it started, with no games", async () => {
    const repo = await seed();
    await openPlayStore(repo, ids).create(started());

    const loaded = await openPlayStore(repo).load("s1");
    expect(loaded?.session).toMatchObject({ id: "s1", groupId: "g1", name: "Friday", status: "active", type: "open_play", version: 1 });
    expect(loaded?.session.startedAt).toEqual(START);
    expect(loaded?.attendance.map((a) => a.playerId).sort()).toEqual(["a", "b", "c", "d"]);
    expect(loaded?.games).toEqual([]);
    expect(loaded?.recordedAt).toEqual(at(2));

    // Pages still read the session through one round.
    const rounds = await repo.listStartedRounds("s1");
    expect(rounds.map((sr) => ({ number: sr.round.roundNumber, status: sr.round.status, createdAt: sr.round.createdAt, startedAt: sr.round.startedAt })))
      .toEqual([{ number: 1, status: "started", createdAt: at(2), startedAt: START }]);
  });

  it("loads nothing for a session that isn't open play", async () => {
    const repo = await seed();
    await repo.insertSession(
      { id: "regular", groupId: "g1", courtCount: 1, status: "active", currentRoundNumber: 1, startedAt: START, endedAt: null, version: 1 },
      [],
    );
    expect(await openPlayStore(repo).load("regular")).toBeNull();
    expect(await openPlayStore(repo).load("missing")).toBeNull();
  });

  it("files games in the session's round and loads them with their players", async () => {
    const repo = await seed();
    await createdWithGame(repo);

    const loaded = (await openPlayStore(repo).load("s1"))!;
    expect(loaded.games).toHaveLength(1);
    expect(loaded.games[0]).toMatchObject({
      match: { id: "m1", courtNumber: 1, status: "completed", team1Score: 11, team2Score: 6, rated: true, version: 1 },
      team1PlayerIds: ["a", "b"],
      team2PlayerIds: ["c", "d"],
    });
    expect(loaded.games[0].match.completedAt).toEqual(at(20));
    const rounds = await repo.listStartedRounds("s1");
    expect(rounds).toHaveLength(1);
    expect(rounds[0].matches.map((m) => m.id)).toEqual(["m1"]);
  });

  it("makes the round with the first game when a session has none", async () => {
    const repo = await seed();
    await repo.insertSession({ ...started().session }, started().attendance);
    const store = openPlayStore(repo, ids);
    const loaded = (await store.load("s1"))!;
    expect(loaded.recordedAt).toBeNull();
    const decision = loaded.recordGame({ ...lineup, id: "m1" }, roster, at(30));
    if (!decision.ok) throw new Error(decision.error);
    await store.insertGame(loaded, decision.value.game, decision.value.recordedAt);

    const rounds = await repo.listStartedRounds("s1");
    expect(rounds.map((sr) => ({ createdAt: sr.round.createdAt, startedAt: sr.round.startedAt, games: sr.matches.length })))
      .toEqual([{ createdAt: at(30), startedAt: at(30), games: 1 }]);
    expect((await openPlayStore(repo).load("s1"))!.recordedAt).toEqual(at(30));
  });

  it("revises and deletes a game", async () => {
    const repo = await seed();
    await createdWithGame(repo);
    const store = openPlayStore(repo);
    const loaded = (await store.load("s1"))!;
    const revised = loaded.reviseGame("m1", { team1PlayerIds: ["a"], team2PlayerIds: ["c"], team1Score: 3, team2Score: 11 }, roster, at(40));
    if (!revised.ok) throw new Error(revised.error);
    const match = await store.updateGame(revised.value, loaded.games[0].match.version);
    expect(match).toMatchObject({ id: "m1", team1Score: 3, team2Score: 11, rated: false, version: 2 });
    expect((await openPlayStore(repo).load("s1"))!.games[0]).toMatchObject({ team1PlayerIds: ["a"], team2PlayerIds: ["c"] });

    await store.deleteGame("m1");
    expect((await openPlayStore(repo).load("s1"))!.games).toEqual([]);
  });

  it("ends the session and its round together", async () => {
    const repo = await seed();
    await createdWithGame(repo);
    const store = openPlayStore(repo);
    const ended = await store.saveEnded((await store.load("s1"))!, at(90));
    expect(ended).toMatchObject({ status: "completed", version: 2 });
    expect(ended.endedAt).toEqual(at(90));
    const [round] = await repo.listStartedRounds("s1");
    expect(round.round.status).toBe("completed");
    expect(round.round.completedAt).toEqual(at(90));
  });

  it("moves an ended session with its round and games", async () => {
    const repo = await seed();
    await createdWithGame(repo);
    await openPlayStore(repo).saveEnded((await openPlayStore(repo).load("s1"))!, at(90));
    const store = openPlayStore(repo);
    const before = (await store.load("s1"))!;
    const moved = await store.saveMoved(before, before.movedTo(at(-60), at(5_000)));
    expect(moved.startedAt).toEqual(at(-60));
    expect(moved.endedAt).toEqual(at(30));

    const after = (await openPlayStore(repo).load("s1"))!;
    expect(after.games[0].match.completedAt).toEqual(at(-40));
    expect(after.recordedAt).toEqual(at(-58));
    const [round] = await repo.listStartedRounds("s1");
    expect(round.round.startedAt).toEqual(at(-60));
    expect(round.round.completedAt).toEqual(at(30));
  });

  it("times a moved live session's round at the move", async () => {
    const repo = await seed();
    await createdWithGame(repo);
    const store = openPlayStore(repo);
    const before = (await store.load("s1"))!;
    await store.saveMoved(before, before.movedTo(at(-60), at(45)));
    const [round] = await repo.listStartedRounds("s1");
    expect(round.round.createdAt).toEqual(at(45));
    expect(round.round.startedAt).toEqual(at(-60));
    expect((await openPlayStore(repo).load("s1"))!.recordedAt).toEqual(at(45));
  });
}
