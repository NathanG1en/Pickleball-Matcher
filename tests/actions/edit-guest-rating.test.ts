import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { updatePlayerAction } from "@/app/actions/players";
import * as actionContext from "@/app/actions/action-context";
import { setActionRepository } from "@/app/actions/action-context";
import { duprToElo } from "@/lib/domain/rating-display";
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

describe("one-time guest starting rating edit in updatePlayerAction", () => {
  let repository: InMemoryRepositories;

  beforeEach(() => {
    repository = new InMemoryRepositories({
      groups: [
        {
          id: "grp_1",
          name: "Pickle Club",
          organizerPinHash: "pin",
          createdAt: new Date(),
          isPublic: true,
          ownerAccountId: "acc_host",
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
      ],
      players: [
        {
          id: "p_host",
          groupId: "grp_1",
          name: "Host User",
          initialRating: 1200,
          rating: 1200,
          ratedGamesPlayed: 0,
          active: true,
          accountId: "acc_host",
        },
        {
          id: "p_guest",
          groupId: "grp_1",
          name: "Guest Sam",
          gender: "male",
          initialRating: duprToElo(3.5),
          rating: duprToElo(3.5),
          ratedGamesPlayed: 0,
          active: true,
          initialRatingEdited: false,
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

  it("updates a guest starting rating once when confirmed twice and replays ratings", async () => {
    const res = await updatePlayerAction({
      groupId: "grp_1",
      playerId: "p_guest",
      initialRating: 4.0,
      confirmInitialRating: 4.0,
      idempotencyKey: "edit_rating_1",
    });

    expect(res.ok).toBe(true);

    const players = await repository.listPlayers("grp_1");
    const guest = players.find((p) => p.id === "p_guest");
    expect(guest?.initialRating).toBe(duprToElo(4.0));
    expect(guest?.rating).toBe(duprToElo(4.0));
    expect(guest?.initialRatingEdited).toBe(true);
  });

  it("rejects a second starting rating edit once already edited", async () => {
    const first = await updatePlayerAction({
      groupId: "grp_1",
      playerId: "p_guest",
      initialRating: 4.0,
      confirmInitialRating: 4.0,
      idempotencyKey: "edit_rating_first",
    });
    expect(first.ok).toBe(true);

    const second = await updatePlayerAction({
      groupId: "grp_1",
      playerId: "p_guest",
      initialRating: 4.5,
      confirmInitialRating: 4.5,
      idempotencyKey: "edit_rating_second",
    });
    expect(second.ok).toBe(false);
    if (second.ok) return;
    expect(second.error).toContain("already been edited once");

    // Name and gender edits remain allowed afterward
    const rename = await updatePlayerAction({
      groupId: "grp_1",
      playerId: "p_guest",
      name: "Sam Updated",
      idempotencyKey: "edit_name_after",
    });
    expect(rename.ok).toBe(true);
  });

  it("rejects mismatched or missing confirmation rating", async () => {
    const mismatch = await updatePlayerAction({
      groupId: "grp_1",
      playerId: "p_guest",
      initialRating: 4.0,
      confirmInitialRating: 3.75,
      idempotencyKey: "edit_mismatch",
    });
    expect(mismatch.ok).toBe(false);

    const missing = await updatePlayerAction({
      groupId: "grp_1",
      playerId: "p_guest",
      initialRating: 4.0,
      idempotencyKey: "edit_missing",
    });
    expect(missing.ok).toBe(false);
  });

  it("rejects editing starting rating for a registered player account", async () => {
    const res = await updatePlayerAction({
      groupId: "grp_1",
      playerId: "p_host",
      initialRating: 4.5,
      confirmInitialRating: 4.5,
      idempotencyKey: "edit_account_rating",
    });

    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error).toContain("registered player account");
  });
});
