import { expect, it } from "vitest";

import { OpenPlaySession } from "@/lib/domain/open-play";
import { openPlayStore } from "@/lib/domain/open-play-store";
import type { DomainRepository } from "@/lib/domain/repositories";
import type { MatchPlayerRecord, PlayerRecord } from "@/lib/domain/types";

/**
 * What the open play store saves and loads (#230), on any repository. It seeds through the
 * repository API only, so the same suite runs against Postgres and the in-memory fake. Games
 * belong to the session with no round; sessions from before that keep their old round, which
 * the store still ends and moves with the session.
 *
 * `repository()` must return an empty repository.
 */
export function openPlayStoreContract(repository: () => DomainRepository | Promise<DomainRepository>) {
  const START = new Date("2026-12-20T18:00:00.000Z");
  const at = (minutes: number) => new Date(START.getTime() + minutes * 60_000);

  const player = (id: string): PlayerRecord => ({
    id, groupId: "g1", name: id, initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true, accountId: null,
  });
  const lineup = { team1PlayerIds: ["a", "b"], team2PlayerIds: ["c", "d"], team1Score: 11, team2Score: 6 };
  const roster = new Set(["a", "b", "c", "d"]);
  const members = (matchId: string): MatchPlayerRecord[] => [
    ...["a", "b"].map((playerId) => ({ matchId, playerId, team: 1 as const, ratingBefore: null, ratingAfter: null })),
    ...["c", "d"].map((playerId) => ({ matchId, playerId, team: 2 as const, ratingBefore: null, ratingAfter: null })),
  ];

  async function seed(): Promise<DomainRepository> {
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

  async function recordGame(repo: DomainRepository, id: string, now: Date) {
    const store = openPlayStore(repo);
    const loaded = (await store.load("s1"))!;
    const decision = loaded.recordGame({ ...lineup, id }, roster, now);
    if (!decision.ok) throw new Error(decision.error);
    return store.insertGame(loaded, decision.value);
  }

  async function createdWithGame(repo: DomainRepository) {
    await openPlayStore(repo).create(started());
    await recordGame(repo, "m1", at(20));
  }

  /** A session made before #230 step 2: no recorded time on the row, its game in a round. */
  async function legacySessionWithGame(repo: DomainRepository) {
    await repo.insertSession({ ...started().session, recordedAt: null }, started().attendance);
    await repo.insertStartedRound({
      round: {
        id: "r1", sessionId: "s1", roundNumber: 1, status: "started", seed: 1,
        scoreBreakdown: { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 },
        createdAt: at(3), startedAt: START, completedAt: null, version: 1,
      },
      matches: [{ id: "old", roundId: "r1", courtNumber: 1, status: "completed", team1Score: 11, team2Score: 9, completedAt: at(10), version: 1, rated: true }],
      matchPlayers: members("old"),
      sits: [],
    });
  }

  it("loads a created session as it started, with no games and no round", async () => {
    const repo = await seed();
    await openPlayStore(repo).create(started());

    const loaded = await openPlayStore(repo).load("s1");
    expect(loaded?.session).toMatchObject({ id: "s1", groupId: "g1", name: "Friday", status: "active", type: "open_play", version: 1 });
    expect(loaded?.session.startedAt).toEqual(START);
    expect(loaded?.attendance.map((a) => a.playerId).sort()).toEqual(["a", "b", "c", "d"]);
    expect(loaded?.games).toEqual([]);
    expect(loaded?.recordedAt).toEqual(at(2));
    expect((await repo.getSession("s1"))?.recordedAt).toEqual(at(2));
    expect(await repo.listStartedRounds("s1")).toEqual([]);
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

  it("stores games against the session and loads them with their players", async () => {
    const repo = await seed();
    await createdWithGame(repo);

    const loaded = (await openPlayStore(repo).load("s1"))!;
    expect(loaded.games).toHaveLength(1);
    expect(loaded.games[0]).toMatchObject({
      match: { id: "m1", sessionId: "s1", courtNumber: 1, status: "completed", team1Score: 11, team2Score: 6, rated: true, version: 1 },
      team1PlayerIds: ["a", "b"],
      team2PlayerIds: ["c", "d"],
    });
    expect(loaded.games[0].match.completedAt).toEqual(at(20));
    expect(await repo.listStartedRounds("s1")).toEqual([]);
    expect((await repo.listSessionGames("s1")).map((g) => g.game.id)).toEqual(["m1"]);
  });

  it("revises and deletes a game", async () => {
    const repo = await seed();
    await createdWithGame(repo);
    const store = openPlayStore(repo);
    const loaded = (await store.load("s1"))!;
    const revised = loaded.reviseGame("m1", { team1PlayerIds: ["a"], team2PlayerIds: ["c"], team1Score: 3, team2Score: 11 }, roster, at(40));
    if (!revised.ok) throw new Error(revised.error);
    const match = await store.updateGame(revised.value, loaded.games[0].match.version);
    expect(match).toMatchObject({ id: "m1", sessionId: "s1", team1Score: 3, team2Score: 11, rated: false, version: 2 });
    expect((await openPlayStore(repo).load("s1"))!.games[0]).toMatchObject({ team1PlayerIds: ["a"], team2PlayerIds: ["c"] });

    await store.deleteGame("m1");
    expect((await openPlayStore(repo).load("s1"))!.games).toEqual([]);
  });

  it("ends the session", async () => {
    const repo = await seed();
    await createdWithGame(repo);
    const store = openPlayStore(repo);
    const ended = await store.saveEnded((await store.load("s1"))!, at(90));
    expect(ended).toMatchObject({ status: "completed", version: 2 });
    expect(ended.endedAt).toEqual(at(90));
  });

  it("moves an ended session with its games", async () => {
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
  });

  it("sets a moved live session up on the clock at the move", async () => {
    const repo = await seed();
    await createdWithGame(repo);
    const store = openPlayStore(repo);
    const before = (await store.load("s1"))!;
    await store.saveMoved(before, before.movedTo(at(-60), at(45)));
    expect((await openPlayStore(repo).load("s1"))!.recordedAt).toEqual(at(45));
  });

  it("reads a session from before #230 through its old round, and adds new games beside it", async () => {
    const repo = await seed();
    await legacySessionWithGame(repo);

    const loaded = (await openPlayStore(repo).load("s1"))!;
    expect(loaded.recordedAt).toEqual(at(3));
    expect(loaded.games.map((g) => ({ id: g.match.id, sessionId: g.match.sessionId }))).toEqual([{ id: "old", sessionId: "s1" }]);

    const added = await recordGame(repo, "new", at(30));
    expect(added.courtNumber).toBe(2);
    expect((await openPlayStore(repo).load("s1"))!.games.map((g) => g.match.id)).toEqual(["old", "new"]);
    const [round] = await repo.listStartedRounds("s1");
    expect(round.matches.map((m) => m.id)).toEqual(["old"]);
  });

  it("ends and moves a session from before #230 with its old round", async () => {
    const repo = await seed();
    await legacySessionWithGame(repo);
    const store = openPlayStore(repo);
    await store.saveEnded((await store.load("s1"))!, at(90));
    let [round] = await repo.listStartedRounds("s1");
    expect(round.round.status).toBe("completed");
    expect(round.round.completedAt).toEqual(at(90));

    const before = (await store.load("s1"))!;
    await store.saveMoved(before, before.movedTo(at(-60), at(5_000)));
    [round] = await repo.listStartedRounds("s1");
    expect(round.round.startedAt).toEqual(at(-60));
    expect(round.round.createdAt).toEqual(at(-57));
    expect(round.round.completedAt).toEqual(at(30));
    expect((await repo.getSession("s1"))?.recordedAt).toEqual(at(-57));
  });
}
