import { beforeEach, describe, expect, it } from "vitest";

import type { GroupAccess } from "@/lib/auth/group-access";
import { SessionAdminService } from "@/lib/domain/session-admin-service";
import type { PlayerRecord, SessionRecord } from "@/lib/domain/types";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

const NOW = new Date("2026-06-10T12:00:00Z");
const ids = ["a", "b", "c", "d", "e"];

function session(id: string, extra: Partial<SessionRecord> = {}): SessionRecord {
  return { id, groupId: "g1", status: "active", courtCount: 2, currentRoundNumber: 0, version: 1, startedAt: NOW, endedAt: null, ...extra };
}

/** A GroupAccess stand-in: who is acting, and whether they organize the group. */
function access(acting: PlayerRecord | null, organizer = false): GroupAccess {
  return {
    groupId: "g1",
    accountId: acting?.accountId ?? null,
    actingPlayer: async () => acting,
    isOrganizer: async () => organizer,
    group: async () => ({ id: "g1", name: "Group", createdAt: NOW }),
  } as unknown as GroupAccess;
}

describe("SessionAdminService", () => {
  let repository: InMemoryRepositories;
  let service: SessionAdminService;
  let players: PlayerRecord[];

  beforeEach(() => {
    players = ids.map((id) => ({ id, groupId: "g1", name: id, initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true }));
    repository = new InMemoryRepositories({
      groups: [{ id: "g1", name: "Group", createdAt: NOW }],
      players,
      sessions: [session("live"), session("done", { status: "completed", endedAt: NOW, courtCount: 3 })],
      attendance: [
        ...["a", "b", "c", "d"].map((playerId) => ({ sessionId: "live", playerId, joinedRound: 1, leftRound: null })),
        ...["a", "b", "c"].map((playerId) => ({ sessionId: "done", playerId, joinedRound: 1, leftRound: null })),
      ],
    });
    let n = 0;
    service = new SessionAdminService(repository, {
      now: () => NOW,
      nextId: (kind) => `${kind}_${++n}`,
      nextSeed: () => 7,
      nextRecordId: (prefix) => `${prefix}_${++n}`,
    });
  });

  it("adds a guest and checks them in, but only to an active session", async () => {
    const guest = await service.addGuest(session("live"), { name: "Gus", gender: null, initialRating: 1100 });
    expect(guest).toMatchObject({ id: "p_1", rating: 1100 });
    expect((await repository.listAttendance("live")).some((a) => a.playerId === guest.id)).toBe(true);
    await expect(service.addGuest(session("done", { status: "completed" }), { name: "X", gender: null, initialRating: 1000 }))
      .rejects.toThrow("Cannot add guest to an inactive session.");
  });

  it("lets the acting player leave only when on the roster and checked in", async () => {
    expect((await service.setMyAttendance(access(players[0]!), "live", false)).leftRound).not.toBeNull();
    await expect(service.setMyAttendance(access(null), "live", false)).rejects.toThrow("You're not on this group's roster.");
    await expect(service.setMyAttendance(access(players[4]!), "live", false)).rejects.toThrow(
      "You're not checked in to this session. Ask the organizer to add you.",
    );
    await expect(service.setMyAttendance(access(players[0]!), "done", false)).rejects.toThrow("This session has ended.");
  });

  it("renames only when the trimmed name changes", async () => {
    expect(await service.rename("g1", "live", "  Tuesday  ")).toBe(true);
    expect((await repository.getSession("live"))?.name).toBe("Tuesday");
    expect(await service.rename("g1", "live", "Tuesday")).toBe(false);
    await expect(service.rename("other", "live", "X")).rejects.toThrow("Session not found.");
  });

  it("refuses to duplicate while a session is active, and shrinks courts to the players left", async () => {
    await expect(service.duplicate("g1", "done")).rejects.toThrow(
      "An active session is already in progress for this group. Please complete or delete it first.",
    );
    await service.delete("g1", "live");
    const copy = await service.duplicate("g1", "done");
    expect(copy).toMatchObject({ status: "active", courtCount: 1, courtPlayerCounts: [3] });
    expect((await repository.listAttendance(copy.id)).map((a) => a.playerId).sort()).toEqual(["a", "b", "c"]);
  });

  it("logs a pickup game on the next free court, only with checked-in players", async () => {
    const game = { team1PlayerIds: ["a", "b"], team2PlayerIds: ["c", "d"], team1Score: 11, team2Score: 7, rated: false };
    const { match } = await service.recordPickupGame(access(players[0]!, true), "live", game);
    expect(match).toMatchObject({ courtNumber: 3, status: "completed" });
    expect((await repository.getSession("live"))?.currentRoundNumber).toBe(1);
    await expect(service.recordPickupGame(access(players[0]!, true), "live", { ...game, team2PlayerIds: ["c", "e"] })).rejects.toThrow(
      "All players in a pickup game must be currently checked in to the session.",
    );
  });

  it("takes games in a live session only from organizers", async () => {
    const game = { team1PlayerIds: ["a"], team2PlayerIds: ["b"], team1Score: 11, team2Score: 9, rated: true };
    await expect(service.recordPickupGame(access(null), "live", game)).rejects.toThrow("Only organizers can add games to a session.");
    await expect(service.recordPickupGame(access(players[0]!), "live", game)).rejects.toThrow("Only organizers can add games to a session.");
  });

  it("refuses pickup games in an ended session from players who may not revise it", async () => {
    const game = { team1PlayerIds: ["a"], team2PlayerIds: ["b"], team1Score: 11, team2Score: 9, rated: false };
    await expect(service.recordPickupGame(access(players[0]!), "done", game)).rejects.toThrow(
      "Only organizers can add games to an ended session.",
    );
  });
});
