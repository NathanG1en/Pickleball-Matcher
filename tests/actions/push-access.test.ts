import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const pollRepo = vi.hoisted(() => ({
  getPoll: vi.fn(),
  isAccountInAudience: vi.fn(),
}));

vi.mock("@/lib/polls/context", () => ({
  getPollRepository: () => pollRepo,
}));

import { canAccessNotificationScope } from "@/app/actions/push-access";
import { setTestDependencies } from "@/lib/server/dependencies";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

describe("canAccessNotificationScope (#324)", () => {
  let repository: InMemoryRepositories;

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new InMemoryRepositories({
      groups: [
        { id: "grp_1", name: "Group One", createdAt: new Date(), isPublic: false, ownerAccountId: "acc_host" },
      ],
      playerAccounts: [
        { id: "acc_host", username: "host", name: "Host", isPublic: true, passwordHash: "h", skillLevel: "intermediate", initialRating: 1200, createdAt: new Date() },
        { id: "acc_member", username: "member", name: "Member", isPublic: true, passwordHash: "h", skillLevel: "intermediate", initialRating: 1200, createdAt: new Date() },
        { id: "acc_outsider", username: "outsider", name: "Outsider", isPublic: true, passwordHash: "h", skillLevel: "intermediate", initialRating: 1200, createdAt: new Date() },
      ],
      players: [
        { id: "p_host", groupId: "grp_1", name: "Host", initialRating: 1200, rating: 1200, ratedGamesPlayed: 0, active: true, accountId: "acc_host" },
        { id: "p_member", groupId: "grp_1", name: "Member", initialRating: 1200, rating: 1200, ratedGamesPlayed: 0, active: true, accountId: "acc_member" },
      ],
    });
    setTestDependencies({ repository });
  });

  afterEach(() => {
    setTestDependencies(null);
  });

  it("allows global scope with no groupId or pollId", async () => {
    expect(await canAccessNotificationScope("acc_outsider", {})).toBe(true);
  });

  it("allows members/organizers and denies outsiders for group scope", async () => {
    expect(await canAccessNotificationScope("acc_host", { groupId: "grp_1" })).toBe(true);
    expect(await canAccessNotificationScope("acc_member", { groupId: "grp_1" })).toBe(true);
    expect(await canAccessNotificationScope("acc_outsider", { groupId: "grp_1" })).toBe(false);
  });

  it("checks poll audience or poll group membership for poll scope", async () => {
    pollRepo.getPoll.mockResolvedValue({ id: "poll_1", groupId: "grp_1" });
    pollRepo.isAccountInAudience.mockResolvedValue(false);

    expect(await canAccessNotificationScope("acc_outsider", { pollId: "poll_1" })).toBe(false);
    expect(await canAccessNotificationScope("acc_member", { pollId: "poll_1" })).toBe(true);
    expect(await canAccessNotificationScope("acc_member", { groupId: "grp_other", pollId: "poll_1" })).toBe(false);

    pollRepo.isAccountInAudience.mockResolvedValue(true);
    expect(await canAccessNotificationScope("acc_outsider", { pollId: "poll_1" })).toBe(true);

    pollRepo.getPoll.mockResolvedValue(null);
    expect(await canAccessNotificationScope("acc_host", { pollId: "poll_missing" })).toBe(false);
  });
});
