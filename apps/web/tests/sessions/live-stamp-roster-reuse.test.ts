import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const accountId = vi.hoisted(() => ({ current: "acc_member" as string | null }));

vi.mock("@/app/actions/action-context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/action-context")>();
  return {
    ...actual,
    getActivePlayerAccountId: vi.fn(async () => accountId.current),
  };
});

import { GET as liveStampGET } from "@/app/api/groups/[groupId]/sessions/[sessionId]/live-stamp/route";
import { setTestDependencies } from "@/lib/server/dependencies";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

describe("Query efficiency regressions (#331)", () => {
  let repository: InMemoryRepositories;

  beforeEach(() => {
    accountId.current = "acc_member";
    repository = new InMemoryRepositories({
      groups: [{ id: "grp_1", name: "Club", createdAt: new Date(), isPublic: false, ownerAccountId: "acc_host" }],
      players: [
        { id: "p_1", groupId: "grp_1", name: "Member", initialRating: 1200, rating: 1200, ratedGamesPlayed: 0, active: true, accountId: "acc_member" },
      ],
      sessions: [{
        id: "ses_1",
        groupId: "grp_1",
        courtCount: 1,
        status: "active",
        currentRoundNumber: 0,
        startedAt: new Date(),
        endedAt: null,
        version: 2,
        type: "regular",
        name: null,
      }],
    });
    setTestDependencies({ repository });
  });

  afterEach(() => {
    setTestDependencies(null);
    vi.restoreAllMocks();
  });

  it("loads the group roster only once when live-stamp returns a changed snapshot", async () => {
    const listPlayersSpy = vi.spyOn(repository, "listPlayers");
    const response = await liveStampGET(
      new NextRequest("http://localhost/api/groups/grp_1/sessions/ses_1/live-stamp?stamp=stale-digest"),
      { params: Promise.resolve({ groupId: "grp_1", sessionId: "ses_1" }) },
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.data.snapshot.players).toHaveLength(1);
    expect(listPlayersSpy).toHaveBeenCalledTimes(1);
  });
});
