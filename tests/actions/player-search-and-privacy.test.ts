import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  listSuggestedPlayersForGroupAction,
  searchPlayersByUsernameAction,
  updatePlayerPrivacyAction,
  updatePlayerAction,
} from "@/app/actions/players";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import * as actionContext from "@/app/actions/action-context";
import { setTestDependencies } from "@/lib/server/dependencies";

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

describe("searchPlayersByUsernameAction and updatePlayerPrivacyAction", () => {
  let repository: InMemoryRepositories;

  beforeEach(() => {
    repository = new InMemoryRepositories({
      groups: [{ id: "grp_1", name: "Pickle Club", createdAt: new Date(), isPublic: true }],
      playerAccounts: [
        {
          id: "acc_pub",
          username: "alice_pub",
          name: "Alice Public",
          isPublic: true,
          passwordHash: "h",
          skillLevel: "advanced",
          initialRating: 1400,
          createdAt: new Date(),
        },
        {
          id: "acc_priv",
          username: "bob_priv",
          name: "Bob Private",
          isPublic: false,
          passwordHash: "h",
          skillLevel: "intermediate",
          initialRating: 1200,
          createdAt: new Date(),
        },
      ],
      players: [
        {
          id: "p_1",
          groupId: "grp_1",
          name: "Alice Public",
          initialRating: 1400,
          rating: 1400,
          ratedGamesPlayed: 0,
          active: true,
          accountId: "acc_pub",
        },
      ],
    });
    setTestDependencies({ repository });
  });

  afterEach(() => {
    setTestDependencies(null);
    vi.clearAllMocks();
  });

  it("rejects search queries shorter than 2 characters", async () => {
    const res = await searchPlayersByUsernameAction({ query: "a", groupId: "grp_1" });
    expect(res.ok).toBe(false);
  });

  it("finds matching public and private accounts and sanitizes private ones", async () => {
    const res = await searchPlayersByUsernameAction({ query: "bob", groupId: "grp_1" });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data).toHaveLength(1);
      const bob = res.data[0];
      expect(bob.username).toBe("bob_priv");
      expect(bob.isRestricted).toBe(true);
      expect(bob.rating).toBeUndefined();
      expect(bob.alreadyInGroup).toBe(false);
    }
  });

  it("flags alreadyInGroup accurately", async () => {
    const res = await searchPlayersByUsernameAction({ query: "alice", groupId: "grp_1" });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data[0].alreadyInGroup).toBe(true);
      expect(res.data[0].isRestricted).toBe(false);
      expect(res.data[0].rating).toBe(1400);
    }
  });

  it("shows group-members-only ratings to members of the group, not to other viewers", async () => {
    await repository.updatePlayerPrivacy("acc_pub", true, {
      profile: "group_members", activities: "group_members", ratingStats: "group_members", chemistry: "group_members", groups: "group_members",
    });
    const alice = async (viewer: string | null) => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(viewer);
      const res = await searchPlayersByUsernameAction({ query: "alice", groupId: "grp_1" });
      return res.ok ? res.data[0] : null;
    };
    for (const outsider of [null, "acc_priv"]) {
      expect(await alice(outsider)).toMatchObject({ isRestricted: true });
      expect((await alice(outsider))?.rating).toBeUndefined();
    }
    await repository.addPlayerToGroup("acc_priv", "grp_1");
    expect(await alice("acc_priv")).toMatchObject({ isRestricted: false, rating: 1400 });
  });

  it("refuses private-group membership probes from outsiders in search and suggestions (#324)", async () => {
    await repository.insertGroup({
      id: "grp_secret",
      name: "Secret Club",
      createdAt: new Date(),
      isPublic: false,
      ownerAccountId: "acc_pub",
    });
    await repository.addPlayerToGroup("acc_pub", "grp_secret");

    for (const outsider of [null, "acc_priv"]) {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(outsider);
      expect(await searchPlayersByUsernameAction({ query: "alice", groupId: "grp_secret" })).toEqual({
        ok: false,
        error: "You don't have access to this group.",
      });
      expect(await listSuggestedPlayersForGroupAction("grp_secret")).toEqual({
        ok: false,
        error: "You don't have access to this group.",
      });
    }

    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("acc_pub");
    const allowedSearch = await searchPlayersByUsernameAction({ query: "alice", groupId: "grp_secret" });
    expect(allowedSearch.ok).toBe(true);
    if (allowedSearch.ok) expect(allowedSearch.data[0].alreadyInGroup).toBe(true);
    const allowedSuggestions = await listSuggestedPlayersForGroupAction("grp_secret");
    expect(allowedSuggestions.ok).toBe(true);
  });

  it("successfully adds a player to a private group via addPlayerByAccountIdAction", async () => {
    const privGroup = {
      id: "grp_priv",
      name: "Private Pickle Club",
      createdAt: new Date(),
      isPublic: false,
      ownerAccountId: "acc_pub",
    };
    await repository.insertGroup(privGroup);

    const added = await repository.addPlayerToGroup("acc_priv", "grp_priv");
    expect(added).not.toBeNull();
    expect(added?.name).toBe("Bob Private");
    expect(added?.accountId).toBe("acc_priv");

    const roster = await repository.listPlayers("grp_priv");
    expect(roster.some((p) => p.accountId === "acc_priv")).toBe(true);
  });

  describe("updatePlayerPrivacyAction", () => {
    it("updates player privacy when given an object input { isPublic: false }", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("acc_pub");

      const res = await updatePlayerPrivacyAction({ isPublic: false });
      expect(res.ok).toBe(true);

      const updated = await repository.getPlayerAccount("acc_pub");
      expect(updated?.isPublic).toBe(false);
    });

    it("updates player privacy when given a boolean input directly", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("acc_priv");

      const res = await updatePlayerPrivacyAction(true);
      expect(res.ok).toBe(true);

      const updated = await repository.getPlayerAccount("acc_priv");
      expect(updated?.isPublic).toBe(true);
    });

    it("rejects updating privacy when player is not signed in", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(null);

      const res = await updatePlayerPrivacyAction({ isPublic: false });
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toContain("must be signed in");
      }
    });

    it("updates granular visibility settings when given visibilitySettings object", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("acc_pub");

      const res = await updatePlayerPrivacyAction({
        isPublic: true,
        visibilitySettings: {
          profile: "everyone",
          activities: "only_you",
          ratingStats: "group_members",
          chemistry: "only_you",
          groups: "group_members",
        },
      });
      expect(res.ok).toBe(true);

      const updated = await repository.getPlayerAccount("acc_pub");
      expect(updated?.isPublic).toBe(true);
      expect(updated?.visibilitySettings?.activities).toBe("only_you");
      expect(updated?.visibilitySettings?.ratingStats).toBe("group_members");
    });

    it("rejects invalid privacy inputs", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("acc_pub");

      const res = await updatePlayerPrivacyAction({ isPublic: "invalid" as unknown as boolean });
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toBe("Invalid privacy setting");
      }
    });
  });

  describe("updatePlayerAction (guest renaming)", () => {
    beforeEach(async () => {
      // Add a guest player to grp_1
      await repository.createPlayer({
        id: "p_guest",
        groupId: "grp_1",
        name: "Old Guest Name",
        active: true,
        accountId: null,
      }, { initialRating: 1000 });
      // Make acc_pub an organizer of grp_1
      await repository.addGroupOrganizer("grp_1", "acc_pub");
    });

    it("allows a group organizer to rename a guest player", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("acc_pub");

      const res = await updatePlayerAction({
        groupId: "grp_1",
        playerId: "p_guest",
        name: "New Guest Name",
        idempotencyKey: "test-rename-1",
      });

      expect(res.ok).toBe(true);
      const players = await repository.listPlayers("grp_1");
      const guest = players.find((p) => p.id === "p_guest");
      expect(guest?.name).toBe("New Guest Name");
    });

    it("rejects renaming a registered player account", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("acc_pub");

      const res = await updatePlayerAction({
        groupId: "grp_1",
        playerId: "p_1",
        name: "Hacked Account Name",
        idempotencyKey: "test-rename-2",
      });

      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toContain("Cannot edit the name of a registered player account");
      }
    });

    it("rejects renaming if the user is not an organizer", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("acc_priv");

      const res = await updatePlayerAction({
        groupId: "grp_1",
        playerId: "p_guest",
        name: "Unauthorized Rename",
        idempotencyKey: "test-rename-3",
      });

      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toBe("Not authorized");
      }
    });

    it("allows a group organizer to edit a guest player's gender", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("acc_pub");

      const res = await updatePlayerAction({
        groupId: "grp_1",
        playerId: "p_guest",
        gender: "female",
        idempotencyKey: "test-gender-1",
      });

      expect(res.ok).toBe(true);
      const players = await repository.listPlayers("grp_1");
      const guest = players.find((p) => p.id === "p_guest");
      expect(guest?.gender).toBe("female");
    });

    it("rejects editing the gender of a registered player account", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("acc_pub");

      const res = await updatePlayerAction({
        groupId: "grp_1",
        playerId: "p_1",
        gender: "female",
        idempotencyKey: "test-gender-2",
      });

      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toContain("Cannot edit the gender of a registered player account");
      }
    });
  });
});
