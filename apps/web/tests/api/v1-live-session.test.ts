import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createRellyApiClient, type ApiClientError, type RellyApiClient, type SessionSnapshotResponse } from "@relly/api-client";
import { POST as signup } from "@/app/api/v1/auth/signup/route";
import { POST as groupsPost } from "@/app/api/v1/groups/route";
import { GET as playersGet, POST as playersPost } from "@/app/api/v1/groups/[groupId]/players/route";
import { GET as candidatesGet } from "@/app/api/v1/groups/[groupId]/players/candidates/route";
import { POST as sessionsPost } from "@/app/api/v1/groups/[groupId]/sessions/route";
import * as session from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/route";
import * as attendance from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/attendance/route";
import * as myAttendance from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/attendance/me/route";
import * as courts from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/courts/route";
import * as duplicate from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/duplicate/route";
import * as end from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/end/route";
import * as guests from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/guests/route";
import * as match from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/matches/[matchId]/route";
import * as partnerRequests from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/partner-requests/route";
import * as partnerRequest from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/partner-requests/[requestId]/route";
import * as pickupGames from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/pickup-games/route";
import * as results from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/results/route";
import * as advance from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/rounds/advance/route";
import * as complete from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/rounds/complete/route";
import * as propose from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/rounds/propose/route";
import * as reshuffle from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/rounds/reshuffle/route";
import * as start from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/rounds/start/route";
import * as undo from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/rounds/undo/route";
import * as stayTogether from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/stay-together/route";
import { PATCH as uiPreferencesPatch } from "@/app/api/v1/profile/ui-preferences/route";
import { setTestDependencies } from "@/lib/server/dependencies";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

type Handler = (request: Request, context: { params: Promise<never> }) => Promise<Response>;
type Routes = Partial<Record<string, unknown>>;

const SESSION = "/groups/:groupId/sessions/:sessionId";
const ROUTES: [string, Routes][] = [
  ["/auth/signup", { POST: signup }],
  ["/profile/ui-preferences", { PATCH: uiPreferencesPatch }],
  ["/groups", { POST: groupsPost }],
  ["/groups/:groupId/players", { GET: playersGet, POST: playersPost }],
  ["/groups/:groupId/players/candidates", { GET: candidatesGet }],
  ["/groups/:groupId/sessions", { POST: sessionsPost }],
  [SESSION, session],
  [`${SESSION}/attendance`, attendance],
  [`${SESSION}/attendance/me`, myAttendance],
  [`${SESSION}/courts`, courts],
  [`${SESSION}/duplicate`, duplicate],
  [`${SESSION}/end`, end],
  [`${SESSION}/guests`, guests],
  [`${SESSION}/matches/:matchId`, match],
  [`${SESSION}/partner-requests`, partnerRequests],
  [`${SESSION}/partner-requests/:requestId`, partnerRequest],
  [`${SESSION}/pickup-games`, pickupGames],
  [`${SESSION}/results`, results],
  [`${SESSION}/rounds/advance`, advance],
  [`${SESSION}/rounds/complete`, complete],
  [`${SESSION}/rounds/propose`, propose],
  [`${SESSION}/rounds/reshuffle`, reshuffle],
  [`${SESSION}/rounds/start`, start],
  [`${SESSION}/rounds/undo`, undo],
  [`${SESSION}/stay-together`, stayTogether],
];

/** Sends the client's requests straight to the route handlers, so paths and bodies are checked too. */
const routeFetch: typeof fetch = async (input, init) => {
  const request = new Request(String(input), init);
  const parts = new URL(request.url).pathname.replace("/api/v1", "").split("/");
  for (const [pattern, routes] of ROUTES) {
    const names = pattern.split("/");
    if (names.length !== parts.length || !names.every((name, i) => name.startsWith(":") || name === parts[i])) continue;
    const params = Object.fromEntries(names.flatMap((name, i) => (name.startsWith(":") ? [[name.slice(1), parts[i]]] : [])));
    const handler = routes[request.method] as Handler | undefined;
    if (handler) return handler(request, { params: Promise.resolve(params as never) });
  }
  throw new Error(`No route for ${request.method} ${request.url}`);
};

const clientFor = (token: string | null): RellyApiClient =>
  createRellyApiClient({ baseUrl: "https://example.test", getToken: () => token, fetch: routeFetch });

describe("/api/v1 live session", () => {
  let host: RellyApiClient;
  let member: RellyApiClient;
  let outsider: RellyApiClient;
  let groupId: string;
  let sessionId: string;
  let memberPlayerId: string;
  let playerIds: string[];

  async function join(username: string) {
    const { token, account } = await clientFor(null).auth.signup({
      username, name: username, gender: "female", password: "test-password-1",
    });
    return { client: clientFor(token), accountId: account.id };
  }

  const snapshot = (client: RellyApiClient) => client.sessions.get<SessionSnapshotResponse>(groupId, sessionId);

  async function startRound() {
    const { proposal } = await host.sessions.proposeRound(groupId, sessionId);
    await host.sessions.startRound(groupId, sessionId, { proposal });
    return (await snapshot(host)).startedRounds.at(-1)!;
  }

  beforeEach(async () => {
    process.env.ORGANIZER_SESSION_SECRET = "test-session-secret-that-is-at-least-32-bytes";
    setTestDependencies({
      repository: new InMemoryRepositories(),
      passwords: { hash: async (value) => `hashed:${value}`, matches: async (value, hash) => hash === `hashed:${value}` },
    });
    const [harry, luna, draco] = [await join("harry"), await join("luna"), await join("draco")];
    host = harry.client;
    member = luna.client;
    outsider = draco.client;
    groupId = (await host.groups.create({ name: "Test Club", isPublic: false })).group.id;
    memberPlayerId = (await host.groups.addAccount(groupId, luna.accountId)).player.id;
    for (const name of ["Guest A", "Guest B", "Guest C"]) await host.groups.addPlayer(groupId, { name });
    playerIds = (await host.groups.listPlayers(groupId)).players.map((player) => player.id);
    const started = (await host.sessions.start(groupId, { courtCount: 1, playerIds })) as { session: { id: string } };
    sessionId = started.session.id;
  });

  afterEach(() => setTestDependencies(null));

  it("tells each viewer who they are and hides what a session screen doesn't show", async () => {
    await host.sessions.requestPartner(groupId, sessionId, memberPlayerId);
    const [organizer, player] = [await snapshot(host), await snapshot(member)];
    expect(organizer.groupName).toBe("Test Club");
    expect(organizer.viewer.canOrganize).toBe(true);
    expect(player.viewer).toMatchObject({ playerId: memberPlayerId, canOrganize: false, canReviseCompletedSession: false });
    expect(player.partnerRequests).toHaveLength(1);
    expect(player.players[0]).not.toHaveProperty("guestShareToken");
    expect(player.players[0]).not.toHaveProperty("visibilitySettings");
    await expect(snapshot(outsider)).rejects.toMatchObject({ status: 403 });
    await expect(snapshot(clientFor(null))).rejects.toMatchObject({ status: 401 });
  });

  it("refuses every organizer action to members and outsiders", async () => {
    const round = await startRound();
    const matchId = round.matches[0]!.id;
    const roundId = round.round.id;
    const proposal = { courts: [], sitting: [], seed: 1 };
    const attempts = (client: RellyApiClient): (() => Promise<unknown>)[] => [
      () => client.sessions.rename(groupId, sessionId, "Taken over"),
      () => client.sessions.delete(groupId, sessionId),
      () => client.sessions.duplicate(groupId, sessionId),
      () => client.sessions.end(groupId, sessionId),
      () => client.sessions.changeAttendance(groupId, sessionId, { playerId: memberPlayerId, present: false }),
      () => client.sessions.updateCourts(groupId, sessionId, [2]),
      () => client.sessions.updateStayTogether(groupId, sessionId, { sessionVersion: 1, pairs: [] }),
      () => client.sessions.addGuest(groupId, sessionId, { guestName: "Guest D", gender: "male", initialRating: 3.5 }),
      () => client.sessions.recordPickupGame(groupId, sessionId, { team1PlayerIds: [playerIds[0]!], team2PlayerIds: [playerIds[1]!], team1Score: 11, team2Score: 2, rated: true }),
      () => client.sessions.recordResults(groupId, sessionId, { results: [{ matchId, team1Score: 11, team2Score: 2 }] }),
      () => client.sessions.recordResult(groupId, sessionId, matchId, { team1Score: 11, team2Score: 2 }),
      () => client.sessions.cancelMatch(groupId, sessionId, matchId),
      () => client.sessions.proposeRound(groupId, sessionId),
      () => client.sessions.startRound(groupId, sessionId, { proposal }),
      () => client.sessions.reshuffleRound(groupId, sessionId, { roundId }),
      () => client.sessions.completeRound(groupId, sessionId, { roundId }),
      () => client.sessions.advanceRound(groupId, sessionId, { roundId, results: [] }),
      () => client.sessions.undoLatestRound(groupId, sessionId),
      () => client.sessions.decidePartnerRequest(groupId, sessionId, "request_1", "approved"),
      () => client.groups.playerCandidates(groupId),
    ];
    for (const attempt of [...attempts(member), ...attempts(outsider)]) {
      await expect(attempt(), attempt.toString()).rejects.toMatchObject({ status: 403 } satisfies Partial<ApiClientError>);
    }
    const after = await snapshot(host);
    expect(after.session.name ?? null).toBeNull();
    expect(after.startedRounds).toHaveLength(1);
    expect(after.startedRounds[0]!.matches[0]!.status).toBe("pending");
  });

  it("refuses a session or round that belongs to another group", async () => {
    const round = await startRound();
    const otherGroup = (await outsider.groups.create({ name: "Other Club" })).group.id;
    const matchId = round.matches[0]!.id;
    for (const attempt of [
      () => outsider.sessions.end(otherGroup, sessionId),
      () => outsider.sessions.rename(otherGroup, sessionId, "Taken over"),
      () => outsider.sessions.undoLatestRound(otherGroup, sessionId),
      () => outsider.sessions.completeRound(otherGroup, sessionId, { roundId: round.round.id }),
      () => outsider.sessions.changeAttendance(otherGroup, sessionId, { playerId: memberPlayerId, present: false }),
      () => outsider.sessions.cancelMatch(otherGroup, sessionId, matchId),
      () => outsider.sessions.partnerRequests(otherGroup, sessionId),
    ]) await expect(attempt(), attempt.toString()).rejects.toMatchObject({ status: 404 });
    expect((await snapshot(host)).session.status).toBe("active");
  });

  it("scores a round, starts the next one and takes it back", async () => {
    const first = await startRound();
    const matchId = first.matches[0]!.id;
    await host.sessions.recordResult(groupId, sessionId, matchId, { team1Score: 11, team2Score: 7, matchVersion: first.matches[0]!.version });
    const { startedRound } = await host.sessions.advanceRound(groupId, sessionId, { roundId: first.round.id, results: [] });
    expect(startedRound.round.roundNumber).toBe(2);

    await host.sessions.reshuffleRound(groupId, sessionId, { roundId: startedRound.round.id });
    expect((await snapshot(host)).startedRounds).toHaveLength(1);

    const second = await startRound();
    await host.sessions.cancelMatch(groupId, sessionId, second.matches[0]!.id);
    expect((await snapshot(host)).startedRounds[1]!.matches[0]!.status).toBe("cancelled");
    await host.sessions.recordPickupGame(groupId, sessionId, {
      team1PlayerIds: [playerIds[0]!], team2PlayerIds: [playerIds[1]!], team1Score: 11, team2Score: 2, rated: false,
    });
    expect((await snapshot(host)).startedRounds[1]!.matches).toHaveLength(2);
  });

  it("rejects a lineup that lists someone twice", async () => {
    const [a, b, c, d] = playerIds as [string, string, string, string];
    await expect(host.sessions.startRound(groupId, sessionId, {
      proposal: { courts: [{ courtNumber: 1, team1: [a, b], team2: [c, d] }], sitting: [a], seed: 1 },
    })).rejects.toMatchObject({ status: 422 });
  });

  it("changes the session's name, courts, pairs and players", async () => {
    await host.sessions.rename(groupId, sessionId, "  Friday Night  ");
    await host.sessions.updateCourts(groupId, sessionId, [2, 3]);
    await host.sessions.addGuest(groupId, sessionId, { guestName: "Guest D", gender: "male", initialRating: 3.5 });
    await host.sessions.changeAttendance(groupId, sessionId, { playerId: playerIds[1]!, present: false });
    const { session: current } = await snapshot(host);
    await host.sessions.updateStayTogether(groupId, sessionId, { sessionVersion: current.version, pairs: [[playerIds[2]!, playerIds[3]!]] });
    const after = await snapshot(host);
    expect(after.session).toMatchObject({ name: "Friday Night", courtCount: 2, courtPlayerCounts: [2, 3] });
    expect(after.session.stayTogetherPairs).toHaveLength(1);
    expect(after.players.map((player) => player.name)).toContain("Guest D");
    expect(after.attendance.find((row) => row.playerId === playerIds[1])!.leftRound).not.toBeNull();
    await expect(host.sessions.updateCourts(groupId, sessionId, [5 as 4])).rejects.toMatchObject({ status: 422 });
  });

  it("lets a player change only their own attendance and partner request", async () => {
    await startRound();
    expect((await member.sessions.setMyAttendance(groupId, sessionId, false)).leftRound).toBe(2);
    expect((await member.sessions.setMyAttendance(groupId, sessionId, true)).leftRound).toBeNull();
    const asked = await member.sessions.requestPartner(groupId, sessionId, playerIds.find((id) => id !== memberPlayerId)!);
    const requestId = asked.requests[0]!.id;
    await expect(host.sessions.cancelPartnerRequest(groupId, sessionId, requestId)).rejects.toMatchObject({ status: 400 });
    const decided = await host.sessions.decidePartnerRequest(groupId, sessionId, requestId, "approved");
    expect(decided.session.stayTogetherPairs).toHaveLength(1);
    await expect(outsider.sessions.setMyAttendance(groupId, sessionId, false)).rejects.toMatchObject({ status: 403 });
  });

  it("keeps an ended session's results for those who may correct them", async () => {
    const round = await startRound();
    const matchId = round.matches[0]!.id;
    await host.sessions.recordResult(groupId, sessionId, matchId, { team1Score: 11, team2Score: 7 });
    await host.sessions.end(groupId, sessionId);
    await expect(member.sessions.recordResult(groupId, sessionId, matchId, { team1Score: 7, team2Score: 11 })).rejects.toMatchObject({ status: 403 });
    await host.sessions.recordResult(groupId, sessionId, matchId, { team1Score: 11, team2Score: 9 });
    expect((await snapshot(host)).startedRounds[0]!.matches[0]!.team2Score).toBe(9);
    const copy = await host.sessions.duplicate(groupId, sessionId);
    expect(copy.session.status).toBe("active");
    await host.sessions.delete(groupId, sessionId);
    await expect(snapshot(host)).rejects.toMatchObject({ status: 404 });
  });

  it("finds people to add without showing a private rating", async () => {
    const { accounts } = await host.groups.playerCandidates(groupId, "draco");
    expect(accounts).toMatchObject([{ username: "draco", alreadyInGroup: false }]);
    await host.groups.addAccount(groupId, accounts[0]!.accountId);
    expect((await host.groups.playerCandidates(groupId, "draco")).accounts[0]!.alreadyInGroup).toBe(true);
  });

  it("saves screen preferences to the signed-in account", async () => {
    await host.profile.updateUiPreferences({ showFirstServer: false, dismissPrompt: "manual_edit" });
    expect((await snapshot(host)).viewer.uiPreferences).toMatchObject({ showFirstServer: false, dismissedPrompts: ["manual_edit"] });
    expect((await snapshot(member)).viewer.uiPreferences.showFirstServer).toBe(true);
    await expect(clientFor(null).profile.updateUiPreferences({ showFirstServer: false })).rejects.toMatchObject({ status: 401 });
  });
});
