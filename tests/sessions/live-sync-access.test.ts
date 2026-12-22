import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import * as actionContext from "@/app/actions/action-context";
import { GET as liveStampGET } from "@/app/api/groups/[groupId]/sessions/[sessionId]/live-stamp/route";
import { GET as openPlaySyncGET } from "@/app/api/groups/[groupId]/sessions/[sessionId]/open-play-sync/route";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import { setTestDependencies } from "@/lib/server/dependencies";

vi.mock("@/app/actions/action-context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/action-context")>();
  return {
    ...actual,
    getActivePlayerAccountId: vi.fn(),
    getActiveGuestPlayerId: vi.fn(),
  };
});

const player = (id: string, accountId: string | null, active = true) => ({
  id, groupId: "grp_1", name: id, initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active, accountId,
});

function repository() {
  const repo = new InMemoryRepositories({
    groups: [{ id: "grp_1", name: "Live Sync Group", createdAt: new Date(), ownerAccountId: "acc_host" }],
    players: [player("ply_member", "acc_member"), player("ply_guest", null), player("ply_left", "acc_left", false)],
  });
  repo.state.sessions.push({
    id: "ses_1", groupId: "grp_1", courtCount: 1, status: "active", currentRoundNumber: 0,
    startedAt: new Date(), endedAt: null, version: 1, type: "open_play",
  } as (typeof repo.state.sessions)[number]);
  return repo;
}

const params = { params: Promise.resolve({ groupId: "grp_1", sessionId: "ses_1" }) };
const request = (path: string) => new NextRequest(`http://localhost/api/groups/grp_1/sessions/ses_1/${path}`);

function signIn(accountId: string | null, guestPlayerId: string | null = null) {
  vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(accountId);
  vi.mocked(actionContext.getActiveGuestPlayerId).mockResolvedValue(guestPlayerId);
}

describe("live session poll endpoints only answer people who can open the session (#219)", () => {
  beforeEach(() => setTestDependencies({ repository: repository() }));
  afterEach(() => setTestDependencies(null));

  for (const [label, who] of [
    ["signed-out visitor", [null]],
    ["signed-in non-member", ["acc_stranger"]],
    ["former (inactive) member", ["acc_left"]],
    ["guest cookie for another player", [null, "ply_unknown"]],
  ] as const) {
    it(`returns 404 with no session data to a ${label}`, async () => {
      signIn(...(who as unknown as [string | null, (string | null)?]));
      const stamp = await liveStampGET(request("live-stamp"), params);
      expect(stamp.status).toBe(404);
      expect(await stamp.json()).toEqual({ ok: false, error: "Session not found." });

      const sync = await openPlaySyncGET(request("open-play-sync"), params);
      expect(sync.status).toBe(404);
      const body = await sync.json();
      expect(body).toEqual({ ok: false, error: "Open play session not found." });
    });
  }

  for (const [label, who] of [
    ["member", ["acc_member"]],
    ["guest member", [null, "ply_guest"]],
    ["host who is not on the roster", ["acc_host"]],
  ] as const) {
    it(`still answers a ${label}`, async () => {
      signIn(...(who as unknown as [string | null, (string | null)?]));
      const stamp = await liveStampGET(request("live-stamp"), params);
      expect(stamp.status).toBe(200);
      expect((await stamp.json()).data.stamp).toContain("active|0|1|");

      const sync = await openPlaySyncGET(request("open-play-sync"), params);
      expect(sync.status).toBe(200);
      const body = await sync.json();
      expect(body.ok).toBe(true);
      expect(body.data.session.id).toBe("ses_1");
    });
  }
});

describe("getSessionLiveStampAction applies the same rule (#219)", () => {
  beforeEach(() => setTestDependencies({ repository: repository() }));
  afterEach(() => setTestDependencies(null));

  it("refuses a non-member and answers a member", async () => {
    const { getSessionLiveStampAction } = await import("@/app/actions/sessions");
    signIn("acc_stranger");
    expect(await getSessionLiveStampAction({ groupId: "grp_1", sessionId: "ses_1" }))
      .toEqual({ ok: false, error: "Session not found." });
    signIn("acc_member");
    const result = await getSessionLiveStampAction({ groupId: "grp_1", sessionId: "ses_1" });
    expect(result.ok).toBe(true);
  });
});
