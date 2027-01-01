import { expect, it } from "vitest";

import { RepositoryConflictError } from "@/lib/db/postgres-repositories";
import type { DomainRepository } from "@/lib/domain/repositories";
import type { MatchRecord, PartnerRequestRecord, RoundRecord, SessionRecord } from "@/lib/domain/types";

/**
 * The optimistic concurrency contract every repository must keep (#228): an update names
 * the version the caller read, the repository writes only if the row still has it, stores
 * `expectedVersion + 1` whatever `version` the record carries, and returns the saved
 * record. A stale expected version throws RepositoryConflictError and changes nothing.
 *
 * `repository()` must return a repository holding group "group-1" with players "a" and "b".
 */
export function versionedUpdateContract(repository: () => DomainRepository) {
  const at = new Date("2026-10-06T12:00:00.000Z");
  const session: SessionRecord = {
    id: "vu-session", groupId: "group-1", courtCount: 1, status: "active", currentRoundNumber: 1,
    startedAt: at, endedAt: null, version: 1,
  };
  const round: RoundRecord = {
    id: "vu-round", sessionId: session.id, roundNumber: 1, status: "started", seed: 1,
    scoreBreakdown: { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 },
    createdAt: at, startedAt: at, completedAt: null, version: 1,
  };
  const match = (id: string, courtNumber: number): MatchRecord => ({
    id, roundId: round.id, courtNumber, status: "pending", team1Score: null, team2Score: null,
    completedAt: null, version: 1, rated: true,
  });
  const request: PartnerRequestRecord = {
    id: "vu-request", sessionId: session.id, requesterPlayerId: "a", partnerPlayerId: "b",
    status: "pending", createdAt: at, resolvedAt: null, version: 1,
  };

  async function seed(repo: DomainRepository) {
    await repo.insertSession(session, []);
    await repo.insertStartedRound({ round, matches: [match("vu-m1", 1), match("vu-m2", 2)], matchPlayers: [], sits: [] });
    await repo.insertPartnerRequest(request);
  }

  it("stores and returns expectedVersion + 1, ignoring the record's own version (#228)", async () => {
    const repo = repository();
    await seed(repo);

    const savedSession = await repo.updateSession({ ...session, currentRoundNumber: 2, version: 99 }, 1);
    const savedRound = await repo.updateRound({ ...round, status: "completed", completedAt: at, version: 99 }, 1);
    const savedMatch = await repo.updateMatch({ ...match("vu-m1", 1), status: "cancelled", version: 99 }, 1);
    const savedRequest = await repo.updatePartnerRequest({ ...request, status: "declined", resolvedAt: at, version: 99 }, 1);

    expect([savedSession.version, savedRound.version, savedMatch.version, savedRequest.version]).toEqual([2, 2, 2, 2]);
    expect(await repo.getSession(session.id)).toMatchObject({ currentRoundNumber: 2, version: 2 });
    expect(await repo.getMatch("vu-m1")).toMatchObject({ status: "cancelled", version: 2 });
    expect(await repo.getPartnerRequest(request.id)).toMatchObject({ status: "declined", version: 2 });
    expect((await repo.listStartedRounds(session.id))[0].round).toMatchObject({ status: "completed", version: 2 });
  });

  it("rejects a stale expected version and leaves the row unchanged (#228)", async () => {
    const repo = repository();
    await seed(repo);
    await repo.updateSession({ ...session, currentRoundNumber: 2 }, 1);
    await repo.updateRound({ ...round, seed: 2 }, 1);
    await repo.updateMatch({ ...match("vu-m1", 1), team1Score: 11, team2Score: 3, status: "completed", completedAt: at }, 1);
    await repo.updatePartnerRequest({ ...request, status: "declined", resolvedAt: at }, 1);

    await expect(repo.updateSession({ ...session, currentRoundNumber: 3 }, 1)).rejects.toBeInstanceOf(RepositoryConflictError);
    await expect(repo.updateRound({ ...round, status: "completed", completedAt: at }, 1)).rejects.toBeInstanceOf(RepositoryConflictError);
    await expect(repo.updateMatch({ ...match("vu-m1", 1), status: "cancelled" }, 1)).rejects.toBeInstanceOf(RepositoryConflictError);
    await expect(repo.updatePartnerRequest({ ...request, status: "approved", resolvedAt: at }, 1)).rejects.toBeInstanceOf(RepositoryConflictError);

    expect(await repo.getSession(session.id)).toMatchObject({ currentRoundNumber: 2, version: 2 });
    expect((await repo.listStartedRounds(session.id))[0].round).toMatchObject({ status: "started", version: 2 });
    expect(await repo.getMatch("vu-m1")).toMatchObject({ status: "completed", version: 2 });
    expect(await repo.getPartnerRequest(request.id)).toMatchObject({ status: "declined", version: 2 });
  });

  it("applies a batch of match updates all or nothing (#228)", async () => {
    const repo = repository();
    await seed(repo);
    const completed = (id: string, court: number) => ({ ...match(id, court), status: "completed" as const, team1Score: 11, team2Score: 5, completedAt: at });

    await expect(repo.transaction((tx) => tx.updateMatches([
      { record: completed("vu-m1", 1), expectedVersion: 1 },
      { record: completed("vu-m2", 2), expectedVersion: 2 },
    ]))).rejects.toBeInstanceOf(RepositoryConflictError);
    expect(await repo.getMatch("vu-m1")).toMatchObject({ status: "pending", version: 1 });

    const saved = await repo.updateMatches([
      { record: { ...completed("vu-m1", 1), version: 99 }, expectedVersion: 1 },
      { record: completed("vu-m2", 2), expectedVersion: 1 },
    ]);
    expect(saved.map((m) => m.version)).toEqual([2, 2]);
    expect(await repo.getMatch("vu-m2")).toMatchObject({ status: "completed", version: 2 });
  });
}
