import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  getImportableGroupPlayersAction,
  importPlayersAction,
  listImportableGroupsAction,
  resolveImportUsernamesAction,
} from "@/app/actions/players";
import * as actionContext from "@/app/actions/action-context";
import { setActionRepository } from "@/app/actions/action-context";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/app/actions/action-context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/action-context")>();
  const mockGetActivePlayerAccountId = vi.fn();
  return {
    ...actual,
    getActivePlayerAccountId: mockGetActivePlayerAccountId,
    requireOrganizer: vi.fn(async (groupId: string) => {
      const accountId = await mockGetActivePlayerAccountId();
      if (accountId && (await actual.getActionRepository().isGroupOrganizer(groupId, accountId))) {
        return null;
      }
      throw new Error("Not authorized");
    }),
  };
});

describe("player import server actions", () => {
  let repository: InMemoryRepositories;

  beforeEach(() => {
    repository = new InMemoryRepositories({
      groups: [
        {
          id: "grp_target",
          name: "Thursday 4.0+",
          organizerPinHash: "pin",
          createdAt: new Date(),
          isPublic: true,
          ownerAccountId: "acc_host",
        },
        {
          id: "grp_source",
          name: "Main Club",
          organizerPinHash: "pin",
          createdAt: new Date(),
          isPublic: false,
          ownerAccountId: "acc_host",
        },
        {
          id: "grp_stranger",
          name: "Secret Club",
          organizerPinHash: "pin",
          createdAt: new Date(),
          isPublic: false,
          ownerAccountId: "acc_other",
        },
      ],
      playerAccounts: [
        {
          id: "acc_host",
          username: "host_user",
          name: "Host User",
          isPublic: true,
          passwordHash: "h",
          skillLevel: "advanced",
          initialRating: 1200,
          createdAt: new Date(),
        },
        {
          id: "acc_alice",
          username: "alice_pb",
          name: "Alice Public",
          gender: "female",
          isPublic: true,
          passwordHash: "h",
          skillLevel: "advanced",
          initialRating: 1200,
          createdAt: new Date(),
        },
        {
          id: "acc_bob",
          username: "bob_priv",
          name: "Bob Private",
          gender: "male",
          isPublic: false,
          passwordHash: "h",
          skillLevel: "intermediate",
          initialRating: 1000,
          createdAt: new Date(),
        },
        {
          id: "acc_other",
          username: "other_owner",
          name: "Other Owner",
          isPublic: true,
          passwordHash: "h",
          skillLevel: "intermediate",
          initialRating: 1000,
          createdAt: new Date(),
        },
      ],
      players: [
        // Target group already has Host and guest "Alex Chen"
        {
          id: "p_target_host",
          groupId: "grp_target",
          name: "Host User",
          initialRating: 1200,
          rating: 1200,
          ratedGamesPlayed: 0,
          active: true,
          accountId: "acc_host",
        },
        {
          id: "p_target_guest",
          groupId: "grp_target",
          name: "Alex Chen",
          gender: "male",
          initialRating: 1000,
          rating: 1000,
          ratedGamesPlayed: 0,
          active: true,
        },
        // Source group has Host, Alice, guest "Alex Chen" (dup), and guest "Maya Patel"
        {
          id: "p_src_host",
          groupId: "grp_source",
          name: "Host User",
          initialRating: 1200,
          rating: 1200,
          ratedGamesPlayed: 0,
          active: true,
          accountId: "acc_host",
        },
        {
          id: "p_src_alice",
          groupId: "grp_source",
          name: "Alice Public",
          gender: "female",
          initialRating: 1200,
          rating: 1200,
          ratedGamesPlayed: 0,
          active: true,
          accountId: "acc_alice",
        },
        {
          id: "p_src_alex",
          groupId: "grp_source",
          name: "alex   chen",
          gender: "male",
          initialRating: 1100,
          rating: 1100,
          ratedGamesPlayed: 0,
          active: true,
        },
        {
          id: "p_src_maya",
          groupId: "grp_source",
          name: "Maya Patel",
          gender: "female",
          initialRating: 1200,
          rating: 1200,
          ratedGamesPlayed: 0,
          active: true,
        },
      ],
    });
    setActionRepository(repository);
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("acc_host");
  });

  afterEach(() => {
    setActionRepository(null);
    vi.clearAllMocks();
  });

  it("resolves usernames and respects group membership and privacy", async () => {
    const res = await resolveImportUsernamesAction({
      groupId: "grp_target",
      usernames: ["@host_user", "alice_pb", "bob_priv", "nobody_here"],
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.host_user).toMatchObject({
      accountId: "acc_host",
      alreadyInGroup: true,
    });
    expect(res.data.alice_pb).toMatchObject({
      accountId: "acc_alice",
      alreadyInGroup: false,
      isRestricted: false,
    });
    expect(res.data.bob_priv).toMatchObject({
      accountId: "acc_bob",
      alreadyInGroup: false,
      isRestricted: true,
      rating: undefined,
    });
    expect(res.data.nobody_here).toBeNull();
  });

  it("lists other groups the organizer belongs to, excluding target group", async () => {
    const res = await listImportableGroupsAction("grp_target");
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.map((g) => g.id)).toEqual(["grp_source"]);
  });

  it("loads importable players from a group the caller belongs to and flags duplicates", async () => {
    const res = await getImportableGroupPlayersAction({
      targetGroupId: "grp_target",
      sourceGroupId: "grp_source",
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const byName = new Map(res.data.map((p) => [p.name, p]));
    expect(byName.get("Host User")?.alreadyInGroup).toBe(true);
    expect(byName.get("Alice Public")?.alreadyInGroup).toBe(false);
    expect(byName.get("Alice Public")?.accountId).toBe("acc_alice");
    expect(byName.get("alex   chen")?.alreadyInGroup).toBe(true);
    expect(byName.get("Maya Patel")?.alreadyInGroup).toBe(false);
  });

  it("blocks loading players from a group the caller does not belong to", async () => {
    const res = await getImportableGroupPlayersAction({
      targetGroupId: "grp_target",
      sourceGroupId: "grp_stranger",
    });

    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error).toContain("groups you belong to");
  });

  it("imports accounts and guests while skipping duplicates", async () => {
    const res = await importPlayersAction({
      groupId: "grp_target",
      entries: [
        { kind: "account", accountId: "acc_host" }, // already in group -> skipped
        { kind: "account", accountId: "acc_alice" }, // added
        { kind: "guest", name: "  alex chen ", initialRating: 3.5, gender: "male" }, // duplicate guest -> skipped
        { kind: "guest", name: "Maya Patel", initialRating: 4.0, gender: "female" }, // added
        { kind: "guest", name: "Maya Patel", initialRating: 4.0, gender: "female" }, // duplicate in same batch -> skipped
      ],
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.addedCount).toBe(2);
    expect(res.data.skippedCount).toBe(3);
    expect(res.data.errors).toEqual([]);

    const roster = await repository.listPlayers("grp_target");
    expect(roster.some((p) => p.accountId === "acc_alice")).toBe(true);
    expect(roster.some((p) => !p.accountId && p.name === "Maya Patel")).toBe(true);
  });

  it("rejects importPlayersAction for non-organizers", async () => {
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("acc_alice");

    const res = await importPlayersAction({
      groupId: "grp_target",
      entries: [{ kind: "guest", name: "Unauthorized Guest", initialRating: 3.5 }],
    });

    expect(res.ok).toBe(false);
  });

  it("imports players into a session, checking in existing group guests without duplicating them", async () => {
    await repository.insertSession(
      {
        id: "sess_open_1",
        groupId: "grp_target",
        type: "open_play",
        courtCount: 2,
        status: "active",
        startedAt: new Date("2026-12-16T18:00:00Z"),
        endedAt: null,
        currentRoundNumber: 1,
        version: 1,
      },
      [
        {
          sessionId: "sess_open_1",
          playerId: "p_target_host",
          joinedRound: 1,
          leftRound: null,
        },
      ],
    );

    const res = await importPlayersAction({
      groupId: "grp_target",
      sessionId: "sess_open_1",
      entries: [
        { kind: "account", accountId: "acc_host" }, // already checked into session -> skipped
        { kind: "account", accountId: "acc_alice" }, // added to group + checked into session
        { kind: "guest", name: "Alex Chen", initialRating: 3.5, gender: "male" }, // existing group guest -> checked in, not duplicated
        { kind: "guest", name: "Maya Patel", initialRating: 4.0, gender: "female" }, // new guest -> created + checked in
      ],
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.addedCount).toBe(3);
    expect(res.data.skippedCount).toBe(1);
    expect(res.data.errors).toEqual([]);

    const roster = await repository.listPlayers("grp_target");
    // Alex Chen was NOT duplicated in the group roster
    expect(roster.filter((p) => !p.accountId && p.name.toLowerCase() === "alex chen")).toHaveLength(1);
    expect(roster.some((p) => !p.accountId && p.name === "Maya Patel")).toBe(true);

    const attendance = await repository.listAttendance("sess_open_1");
    const checkedInIds = new Set(attendance.filter((a) => a.leftRound === null).map((a) => a.playerId));
    expect(checkedInIds.has("p_target_guest")).toBe(true);
    expect(checkedInIds.size).toBe(4);
  });
});
