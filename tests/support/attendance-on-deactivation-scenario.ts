import { randomUUID } from "node:crypto";
import { expect } from "vitest";
import type { DomainRepository } from "@/lib/domain/repositories";
import type { SessionRecord } from "@/lib/domain/types";

/**
 * #231: deactivating a group player ends their open attendance in the group's active
 * sessions at the next round, and leaves completed sessions alone. Shared by the
 * in-memory and Postgres tests so both repositories keep the same rule.
 */
export async function expectDeactivationClosesAttendance(repository: DomainRepository) {
  const suffix = randomUUID().slice(0, 8);
  const groupId = `grp_deact_${suffix}`;
  await repository.insertGroup({
    id: groupId,
    name: `Deactivation ${suffix}`,
    organizerPinHash: "not-a-real-hash",
    createdAt: new Date("2026-12-20T12:00:00Z"),
  });
  const playerIds = [`ply_deact_a_${suffix}`, `ply_deact_b_${suffix}`];
  for (const [index, id] of playerIds.entries()) {
    await repository.createPlayer({
      id, groupId, name: `Player ${index} ${suffix}`, initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true,
    });
  }
  const session = (id: string, status: SessionRecord["status"]): SessionRecord => ({
    id,
    groupId,
    courtCount: 1,
    courtPlayerCounts: [2],
    status,
    currentRoundNumber: 2,
    startedAt: new Date("2026-12-20T12:00:00Z"),
    endedAt: status === "completed" ? new Date("2026-12-20T13:00:00Z") : null,
    version: 1,
    type: "regular",
  });
  const activeId = `ses_deact_active_${suffix}`;
  const completedId = `ses_deact_done_${suffix}`;
  for (const id of [activeId, completedId]) {
    await repository.insertSession(
      session(id, id === activeId ? "active" : "completed"),
      playerIds.map(playerId => ({ sessionId: id, playerId, joinedRound: 1, leftRound: null })),
    );
  }

  await repository.updatePlayer({ id: playerIds[0], groupId, active: false });

  const leftRound = async (sessionId: string) =>
    Object.fromEntries((await repository.listAttendance(sessionId)).map(a => [a.playerId, a.leftRound]));
  expect(await leftRound(activeId)).toEqual({ [playerIds[0]]: 3, [playerIds[1]]: null });
  expect(await leftRound(completedId)).toEqual({ [playerIds[0]]: null, [playerIds[1]]: null });
}
