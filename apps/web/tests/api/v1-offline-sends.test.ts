import { randomUUID } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createRellyApiClient, type RellyApiClient, type SessionSnapshotResponse } from "@relly/api-client";
import { POST as signup } from "@/app/api/v1/auth/signup/route";
import { POST as groupsPost } from "@/app/api/v1/groups/route";
import { POST as playersPost, GET as playersGet } from "@/app/api/v1/groups/[groupId]/players/route";
import * as openPlayGames from "@/app/api/v1/groups/[groupId]/open-play/[sessionId]/games/route";
import { POST as openPlayPost } from "@/app/api/v1/groups/[groupId]/open-play/route";
import { POST as openPlayPlayers } from "@/app/api/v1/groups/[groupId]/open-play/[sessionId]/players/route";
import { POST as sessionsPost } from "@/app/api/v1/groups/[groupId]/sessions/route";
import * as session from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/route";
import * as match from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/matches/[matchId]/route";
import * as advance from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/rounds/advance/route";
import * as complete from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/rounds/complete/route";
import * as propose from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/rounds/propose/route";
import * as start from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/rounds/start/route";
import * as quickSessions from "@/app/api/v1/quick-sessions/route";
import { setTestDependencies } from "@/lib/server/dependencies";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

type Handler = (request: Request, context: { params: Promise<never> }) => Promise<Response>;

const SESSION = "/groups/:groupId/sessions/:sessionId";
const ROUTES: [string, Partial<Record<string, unknown>>][] = [
  ["/auth/signup", { POST: signup }],
  ["/groups", { POST: groupsPost }],
  ["/groups/:groupId/players", { GET: playersGet, POST: playersPost }],
  ["/groups/:groupId/open-play", { POST: openPlayPost }],
  ["/groups/:groupId/open-play/:sessionId/players", { POST: openPlayPlayers }],
  ["/groups/:groupId/open-play/:sessionId/games", openPlayGames],
  ["/groups/:groupId/sessions", { POST: sessionsPost }],
  [SESSION, session],
  [`${SESSION}/matches/:matchId`, match],
  [`${SESSION}/rounds/advance`, advance],
  [`${SESSION}/rounds/complete`, complete],
  [`${SESSION}/rounds/propose`, propose],
  [`${SESSION}/rounds/start`, start],
  ["/quick-sessions", quickSessions],
];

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

const QUICK = {
  name: "Great Hall Pickup",
  isPublic: false,
  courtPlayerCounts: [2] as const,
  players: [{ id: "q1", name: "Luna Lovegood", rating: 1000 }, { id: "q2", name: "Neville Longbottom", rating: 1000 }],
  rounds: [{ roundNumber: 1, seed: 1, sitting: [], courts: [{ courtNumber: 1, team1: ["q1"], team2: ["q2"], team1Score: 11, team2Score: 4 }] }],
  currentRound: null,
};

/** What a phone that was offline sends, through the real client and route handlers (#354). */
describe("/api/v1 writes sent again", () => {
  let repository: InMemoryRepositories;
  let host: RellyApiClient;
  let member: RellyApiClient;
  let outsider: RellyApiClient;
  let groupId: string;
  let playerIds: string[];

  async function join(username: string) {
    const { token, account } = await clientFor(null).auth.signup({ username, name: username, gender: "female", password: randomUUID() });
    return { client: clientFor(token), accountId: account.id };
  }

  beforeEach(async () => {
    process.env.ORGANIZER_SESSION_SECRET = randomUUID();
    repository = new InMemoryRepositories();
    setTestDependencies({
      repository,
      passwords: { hash: async (value) => `hashed:${value}`, matches: async (value, hash) => hash === `hashed:${value}` },
    });
    const [harry, luna, draco] = [await join("harry"), await join("luna"), await join("draco")];
    host = harry.client;
    member = luna.client;
    outsider = draco.client;
    groupId = (await host.groups.create({ name: "Dumbledore's Army", isPublic: false })).group.id;
    await host.groups.addAccount(groupId, luna.accountId);
    for (const name of ["Ron Weasley", "Ginny Weasley"]) await host.groups.addPlayer(groupId, { name });
    playerIds = (await host.groups.listPlayers(groupId)).players.map((player) => player.id);
  });

  afterEach(() => setTestDependencies(null));

  async function startRound() {
    const started = (await host.sessions.start(groupId, { courtCount: 1, playerIds })) as { session: { id: string } };
    const sessionId = started.session.id;
    const { proposal } = await host.sessions.proposeRound(groupId, sessionId);
    await host.sessions.startRound(groupId, sessionId, { proposal });
    const read = () => host.sessions.get<SessionSnapshotResponse>(groupId, sessionId);
    const snapshot = await read();
    const { round, matches } = snapshot.startedRounds.at(-1)!;
    return { sessionId, read, round, match: matches[0]!, version: snapshot.session.version };
  }

  it("logs an open play game once", async () => {
    const { session: open } = (await host.openPlay.start(groupId, {})) as { session: { id: string } };
    const { players } = await host.groups.listPlayers(groupId);
    for (const { id, name } of players) {
      if (name !== "harry") await host.openPlay.addPlayer(groupId, open.id, { playerId: id });
    }
    const game = { team1PlayerIds: playerIds.slice(0, 2), team2PlayerIds: playerIds.slice(2, 4), team1Score: 11, team2Score: 6 };
    const first = await host.openPlay.submitGame(groupId, open.id, game, { idempotencyKey: "game-1" });
    const again = await host.openPlay.submitGame(groupId, open.id, game, { idempotencyKey: "game-1" });
    expect(again.match).toMatchObject({ id: (first.match as { id: string }).id });
    expect(await repository.listSessionGames(open.id)).toHaveLength(1);
    // Another phone may use the same key: it is that account's own.
    await member.openPlay.submitGame(groupId, open.id, game, { idempotencyKey: "game-1" });
    expect(await repository.listSessionGames(open.id)).toHaveLength(2);
  });

  it("answers a repeated score with the saved one, and still refuses a stale one", async () => {
    const { sessionId, match: { id, version } } = await startRound();
    const score = { team1Score: 11, team2Score: 7, matchVersion: version };
    const first = await host.sessions.recordResult(groupId, sessionId, id, score, { idempotencyKey: "score-1" });
    const again = await host.sessions.recordResult(groupId, sessionId, id, score, { idempotencyKey: "score-1" });
    expect(again.match.version).toBe(first.match.version);
    await expect(
      host.sessions.recordResult(groupId, sessionId, id, { ...score, team1Score: 15 }, { idempotencyKey: "score-2" }),
    ).rejects.toMatchObject({ message: "A match changed. Refresh before saving." });
  });

  it("finishes a round and starts the next one once", async () => {
    const { sessionId, read, round, match: { id, version }, version: sessionVersion } = await startRound();
    const input = {
      roundId: round.id, roundVersion: round.version, sessionVersion,
      results: [{ matchId: id, team1Score: 11, team2Score: 7, matchVersion: version }],
    };
    const first = await host.sessions.advanceRound(groupId, sessionId, input, { idempotencyKey: "round-1" });
    const again = await host.sessions.advanceRound(groupId, sessionId, input, { idempotencyKey: "round-1" });
    expect(again.startedRound.round.id).toBe(first.startedRound.round.id);
    expect((await read()).startedRounds).toHaveLength(2);
  });

  it("refuses an unusable key before saving anything", async () => {
    const { sessionId, match: { id } } = await startRound();
    await expect(
      host.sessions.recordResult(groupId, sessionId, id, { team1Score: 11, team2Score: 7 }, { idempotencyKey: "x".repeat(129) }),
    ).rejects.toMatchObject({ status: 422 });
    expect((await repository.getMatch(id))?.status).not.toBe("completed");
  });

  it("offers a quick session only the groups the player organizes", async () => {
    const { groups } = await host.quickSessions.listGroups();
    expect(groups.map(({ id, players }) => [id, players.length])).toEqual([[groupId, 4]]);
    expect(Object.keys(groups[0]!.players[0]!).sort()).toEqual(["id", "name"]);
    expect((await member.quickSessions.listGroups()).groups).toEqual([]);
    await expect(clientFor(null).quickSessions.listGroups()).rejects.toMatchObject({ status: 401 });
  });

  it("saves a quick session once, into a new group or one the player organizes", async () => {
    const created = await member.quickSessions.save(QUICK, { idempotencyKey: "quick-1" });
    expect(await member.quickSessions.save(QUICK, { idempotencyKey: "quick-1" })).toEqual(created);
    expect(await repository.listSessions(created.groupId)).toHaveLength(1);

    const attached = await host.quickSessions.save(
      { ...QUICK, targetGroupId: groupId, playerMappings: { q1: playerIds[1]! } },
      { idempotencyKey: "quick-1" },
    );
    expect(attached.groupId).toBe(groupId);
    // Luna was linked to a member, so only Neville is new.
    expect((await host.groups.listPlayers(groupId)).players).toHaveLength(5);
  });

  it("refuses a quick session from a member, an outsider or someone signed out", async () => {
    const input = { ...QUICK, targetGroupId: groupId };
    for (const client of [member, outsider]) await expect(client.quickSessions.save(input)).rejects.toMatchObject({ status: 403 });
    await expect(clientFor(null).quickSessions.save(QUICK)).rejects.toMatchObject({ status: 401 });
    expect(await repository.listSessions(groupId)).toEqual([]);
  });
});
