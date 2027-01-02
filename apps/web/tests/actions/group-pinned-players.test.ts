import { beforeEach, describe, expect, it, vi } from "vitest";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

const mockState = vi.hoisted(() => ({
  repository: null as unknown as InMemoryRepositories,
  accountId: null as string | null,
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/app/actions/action-context", async () => {
  const { GroupAdminService } = await import("@/lib/domain/group-admin-service");
  return {
    getActionRepository: () => mockState.repository,
    getGroupAdminService: () => new GroupAdminService(mockState.repository),
    getActivePlayerAccountId: async () => mockState.accountId,
    getActiveOrganizerSession: async () => null,
    requirePlayer: async () => {
      if (!mockState.accountId) throw new Error("Player account sign-in required.");
      return mockState.accountId;
    },
    requireOrganizer: async (groupId: string) => {
      const group = await mockState.repository.getGroup(groupId);
      if (!group) throw new Error("Group not found.");
      const isHost = Boolean(mockState.accountId && group.ownerAccountId === mockState.accountId);
      const isOrg = Boolean(mockState.accountId && (await mockState.repository.isGroupOrganizer(groupId, mockState.accountId)));
      if (!isHost && !isOrg) throw new Error("Organizer access required.");
      return { group, organizerSession: null };
    },
    requireGroupPermission: async () => {
      throw new Error("Not mocked");
    },
  };
});

import { setPlayerPinnedAction } from "@/app/actions/group-organizers";

describe("setPlayerPinnedAction", () => {
  beforeEach(async () => {
    const repo = new InMemoryRepositories();
    await repo.createPlayerAccount({
      id: "acc-host",
      username: "hostuser",
      name: "Host User",
      skillLevel: "intermediate",
      initialRating: 1200,
      rating: 1200,
      ratedGamesPlayed: 0,
      isPublic: true,
      createdAt: new Date("2026-01-01T00:00:00Z"),
    });
    await repo.createPlayerAccount({
      id: "acc-member",
      username: "memberuser",
      name: "Member User",
      skillLevel: "intermediate",
      initialRating: 1200,
      rating: 1200,
      ratedGamesPlayed: 0,
      isPublic: true,
      createdAt: new Date("2026-01-01T00:00:00Z"),
    });
    await repo.insertGroup({
      id: "g-1",
      name: "Test Group",
      ownerAccountId: "acc-host",
      isPublic: false,
      createdAt: new Date("2026-01-01T00:00:00Z"),
    });
    await repo.createPlayer({
      id: "p-1",
      groupId: "g-1",
      name: "Host User",
      active: true,
      accountId: "acc-host",
    }, { initialRating: 1200 });
    await repo.createPlayer({
      id: "p-2",
      groupId: "g-1",
      name: "Member User",
      active: true,
      accountId: "acc-member",
    }, { initialRating: 1200 });
    mockState.repository = repo;
    mockState.accountId = "acc-host";
  });

  it("persists pinned state on the group player for organizers", async () => {
    const pinRes = await setPlayerPinnedAction({
      groupId: "g-1",
      playerId: "p-2",
      pinned: true,
    });
    expect(pinRes).toEqual({ ok: true, pinned: true });

    let players = await mockState.repository.listPlayers("g-1");
    expect(players.find((p) => p.id === "p-2")?.pinned).toBe(true);

    const unpinRes = await setPlayerPinnedAction({
      groupId: "g-1",
      playerId: "p-2",
      pinned: false,
    });
    expect(unpinRes).toEqual({ ok: true, pinned: false });

    players = await mockState.repository.listPlayers("g-1");
    expect(players.find((p) => p.id === "p-2")?.pinned).toBe(false);
  });

  it("rejects non-organizers from pinning players", async () => {
    mockState.accountId = "acc-member";
    const res = await setPlayerPinnedAction({
      groupId: "g-1",
      playerId: "p-2",
      pinned: true,
    });
    expect(res.ok).toBe(false);

    const players = await mockState.repository.listPlayers("g-1");
    expect(players.find((p) => p.id === "p-2")?.pinned).toBeUndefined();
  });

  it("returns an error when the player does not exist in the group", async () => {
    const res = await setPlayerPinnedAction({
      groupId: "g-1",
      playerId: "p-missing",
      pinned: true,
    });
    expect(res).toEqual({ ok: false, error: "Player not found." });
  });
});
