import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { setTestDependencies } from "@/lib/server/dependencies";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import { POST as signupPost } from "@/app/api/v1/auth/signup/route";
import { PATCH as profilePatch } from "@/app/api/v1/profile/route";
import { POST as groupsPost } from "@/app/api/v1/groups/route";
import { GET as playersGet, POST as playersPost } from "@/app/api/v1/groups/[groupId]/players/route";
import { GET as candidatesGet } from "@/app/api/v1/groups/[groupId]/players/candidates/route";
import { POST as importPost } from "@/app/api/v1/groups/[groupId]/players/import/route";
import { POST as openPlayStart } from "@/app/api/v1/groups/[groupId]/open-play/route";
import { PATCH as openPlayPatch } from "@/app/api/v1/groups/[groupId]/open-play/[sessionId]/route";
import { POST as joinPost } from "@/app/api/v1/groups/[groupId]/open-play/[sessionId]/join/route";
import { POST as checkInPost } from "@/app/api/v1/groups/[groupId]/open-play/[sessionId]/players/route";
import { DELETE as checkOutDelete } from "@/app/api/v1/groups/[groupId]/open-play/[sessionId]/players/[playerId]/route";
import { POST as guestsPost } from "@/app/api/v1/groups/[groupId]/open-play/[sessionId]/guests/route";
import { POST as openPlayGamesPost } from "@/app/api/v1/groups/[groupId]/open-play/[sessionId]/games/route";
import { POST as openPlayEnd } from "@/app/api/v1/groups/[groupId]/open-play/[sessionId]/end/route";
import { POST as sessionsPost } from "@/app/api/v1/groups/[groupId]/sessions/route";
import { DELETE as sessionDelete, GET as sessionGet, PATCH as sessionPatch } from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/route";
import { POST as sessionEnd } from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/end/route";
import { POST as duplicatePost } from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/duplicate/route";
import { DELETE as matchDelete, PATCH as matchPatch } from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/matches/[matchId]/route";
import { POST as proposePost } from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/rounds/propose/route";
import { POST as roundStartPost } from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/rounds/start/route";

/* eslint-disable @typescript-eslint/no-explicit-any -- response bodies are checked by the assertions */
type Handler = (request: Request, context: { params: Promise<any> }) => Promise<Response>;

describe("/api/v1 open play and session changes", () => {
  let groupId: string;
  const tokens: Record<string, string> = {};
  const accounts: Record<string, string> = {};
  let roster: Record<string, string>;

  async function call(handler: Handler, who: string | null, params: Record<string, string> = {}, body?: unknown, url = "https://example.test/api/v1") {
    const response = await handler(
      new Request(url, {
        method: "POST",
        headers: who ? { authorization: `Bearer ${tokens[who]}` } : {},
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      { params: Promise.resolve({ groupId, ...params }) },
    );
    const payload = await response.json();
    return { status: response.status, data: payload.data, error: payload.error as string | undefined };
  }

  beforeEach(async () => {
    process.env.ORGANIZER_SESSION_SECRET = "test-session-secret-that-is-at-least-32-bytes";
    setTestDependencies({
      repository: new InMemoryRepositories(),
      passwords: {
        hash: async (password) => `hashed:${password}`,
        matches: async (password, hash) => hash === `hashed:${password}`,
      },
    });
    for (const username of ["host", "member", "latecomer", "outsider"]) {
      const { data } = await call(signupPost as Handler, null, {}, {
        username: `${username}_player`, name: `${username} player`, gender: "female", password: "test-password-1",
      });
      tokens[username] = data.token;
      accounts[username] = data.account.id;
    }
    groupId = (await call(groupsPost as Handler, "host", {}, { name: "Court Crew", isPublic: true })).data.group.id;
    for (const username of ["member", "latecomer"]) {
      await call(playersPost, "host", {}, { accountId: accounts[username] });
    }
    for (const name of ["Guest A", "Guest B"]) await call(playersPost, "host", {}, { name });
    const { players } = (await call(playersGet, "host")).data;
    roster = Object.fromEntries(players.map((p: any) => [p.name, p.id]));
  });

  afterEach(() => setTestDependencies(null));

  async function startOpenPlay() {
    const sessionId = (await call(openPlayStart, "host", {}, { name: "Friday" })).data.session.id as string;
    for (const name of ["member player", "Guest A", "Guest B"]) {
      await call(checkInPost, "host", { sessionId }, { playerId: roster[name] });
    }
    return sessionId;
  }

  const present = async (sessionId: string) =>
    (await call(sessionGet, "host", { sessionId })).data.attendance
      .filter((a: any) => a.leftRound === null).map((a: any) => a.playerId);

  it("tells each viewer who they are, and hides private ratings from everyone else", async () => {
    const sessionId = await startOpenPlay();
    await call(profilePatch as Handler, "member", {}, { isPublic: false });

    const host = (await call(sessionGet, "host", { sessionId })).data;
    expect(host.groupName).toBe("Court Crew");
    expect(host.viewer).toMatchObject({ playerId: roster["host player"], isHost: true, isOrganizer: true, canRevise: true });
    expect(host.players.find((p: any) => p.id === roster["member player"]).rating).toBeNull();

    const member = (await call(sessionGet, "member", { sessionId })).data;
    expect(member.viewer).toMatchObject({ playerId: roster["member player"], isHost: false, isOrganizer: false, isMember: true, canRevise: false });
    expect(member.players.find((p: any) => p.id === roster["member player"]).rating).toEqual(expect.any(Number));
    expect((await call(sessionGet, "outsider", { sessionId })).status).toBe(403);
  });

  it("lets members join, leave and add a guest, but not outsiders", async () => {
    const sessionId = await startOpenPlay();
    expect((await call(joinPost, "latecomer", { sessionId })).status).toBe(200);
    expect(await present(sessionId)).toContain(roster["latecomer player"]);

    const leave = { sessionId, playerId: roster["latecomer player"] };
    expect((await call(checkOutDelete, "outsider", leave)).status).toBe(404);
    expect(await present(sessionId)).toContain(roster["latecomer player"]);
    expect((await call(checkOutDelete, "latecomer", leave)).status).toBe(200);
    expect(await present(sessionId)).not.toContain(roster["latecomer player"]);

    const guest = { name: "Walk In", gender: "male", initialRating: 4 };
    expect((await call(guestsPost, "outsider", { sessionId }, guest)).status).toBe(404);
    const added = await call(guestsPost, "member", { sessionId }, guest);
    expect(added.status).toBe(201);
    expect(await present(sessionId)).toContain(added.data.guest.id);
    expect((await call(guestsPost, "member", { sessionId }, { ...guest, name: " " })).status).toBe(422);
  });

  it("keeps renaming, moving, duplicating and deleting to organizers", async () => {
    const sessionId = await startOpenPlay();
    const yesterday = new Date(Date.now() - 86_400_000).toISOString();
    for (const [handler, body] of [
      [sessionPatch, { name: "Renamed" }],
      [openPlayPatch, { startedAt: yesterday }],
      [duplicatePost, undefined],
      [sessionDelete, undefined],
    ] as [Handler, unknown][]) {
      expect((await call(handler, "member", { sessionId }, body)).status).toBe(403);
    }

    expect((await call(sessionPatch, "host", { sessionId }, { name: " " })).status).toBe(422);
    expect((await call(sessionPatch, "host", { sessionId }, { name: "Renamed" })).data.renamed).toBe(true);
    const future = new Date(Date.now() + 86_400_000).toISOString();
    expect((await call(openPlayPatch, "host", { sessionId }, { startedAt: future })).error).toMatch(/future/);
    expect((await call(openPlayPatch, "host", { sessionId }, { startedAt: yesterday })).status).toBe(200);
    expect((await call(duplicatePost, "host", { sessionId })).error).toMatch(/already in progress/);

    await call(openPlayEnd, "host", { sessionId });
    const { session } = (await call(sessionGet, "host", { sessionId })).data;
    expect(session.name).toBe("Renamed");
    expect(session.startedAt).toBe(yesterday);

    const copy = await call(duplicatePost, "host", { sessionId });
    expect(copy.status).toBe(201);
    expect(await present(copy.data.session.id)).toHaveLength(4);
    expect((await call(sessionDelete, "host", { sessionId })).status).toBe(200);
    expect((await call(sessionGet, "host", { sessionId })).status).toBe(404);
  });

  it("lets only revisers add games and players after open play ends", async () => {
    const sessionId = await startOpenPlay();
    await call(openPlayEnd, "host", { sessionId });
    const game = {
      team1PlayerIds: [roster["host player"], roster["Guest A"]],
      team2PlayerIds: [roster["member player"], roster["Guest B"]],
      team1Score: 11, team2Score: 6,
    };
    expect((await call(openPlayGamesPost, "member", { sessionId }, game)).status).toBe(403);
    expect((await call(openPlayGamesPost, "host", { sessionId }, game)).status).toBe(201);
    const late = { playerId: roster["latecomer player"] };
    expect((await call(checkInPost, "member", { sessionId }, late)).status).toBe(403);
    expect((await call(checkInPost, "host", { sessionId }, late)).status).toBe(200);
  });

  it("changes one match of a finished session for organizers only", async () => {
    const sessionId = (await call(sessionsPost, "host", {}, {
      courtCount: 1, playerIds: ["host player", "member player", "Guest A", "Guest B"].map((name) => roster[name]),
    })).data.session.id as string;
    const { proposal } = (await call(proposePost, "host", { sessionId }, { seed: 1 })).data;
    await call(roundStartPost, "host", { sessionId }, { proposal });
    const match = async () => (await call(sessionGet, "host", { sessionId })).data.startedRounds[0].matches[0];
    const matchId = (await match()).id as string;
    expect((await call(matchPatch, "member", { sessionId, matchId }, { team1Score: 11, team2Score: 4 })).status).toBe(403);
    expect((await call(matchPatch, "host", { sessionId, matchId }, { team1Score: 11, team2Score: 4 })).status).toBe(200);
    await call(sessionEnd, "host", { sessionId });

    expect((await call(matchPatch, "member", { sessionId, matchId }, { team1Score: 11, team2Score: 8 })).status).toBe(403);
    expect((await call(matchPatch, "host", { sessionId, matchId }, { team1Score: 9, team2Score: 9 })).status).toBe(422);
    expect((await call(matchPatch, "host", { sessionId, matchId }, { team1Score: 11, team2Score: 8 })).status).toBe(200);
    expect(await match()).toMatchObject({ team1Score: 11, team2Score: 8 });
    expect((await call(matchPatch, "host", { sessionId: "other", matchId }, { team1Score: 11, team2Score: 2 })).status).toBe(404);

    expect((await call(matchDelete, "member", { sessionId, matchId })).status).toBe(403);
    expect((await call(matchDelete, "host", { sessionId, matchId })).status).toBe(200);
    expect((await match()).status).toBe("cancelled");
  });

  it("offers organizers accounts and their other groups' guests, and imports straight into a session", async () => {
    const first = groupId;
    const sessionId = await startOpenPlay();
    expect((await call(candidatesGet, "member")).status).toBe(403);
    const found = (await call(candidatesGet, "host", {}, undefined, "https://example.test/api/v1?q=outsider")).data;
    expect(found.accounts).toEqual([expect.objectContaining({ accountId: accounts.outsider, alreadyInGroup: false })]);

    const imported = await call(importPost, "host", {}, { sessionId, entries: [{ name: "Guest A" }, { name: "New Face" }] });
    expect(imported.data).toMatchObject({ addedCount: 1, skippedCount: 1, errors: [] });
    expect(await present(sessionId)).toHaveLength(5);

    groupId = (await call(groupsPost as Handler, "host", {}, { name: "Second Crew", isPublic: true })).data.group.id;
    const { guests } = (await call(candidatesGet, "host")).data;
    const guestA = guests.find((g: any) => g.name === "Guest A");
    expect(guestA.sourceGroupName).toBe("Court Crew");
    expect((await call(playersPost, "host", {}, { guestAccountId: guestA.guestAccountId })).status).toBe(201);
    groupId = first;
  });
});
