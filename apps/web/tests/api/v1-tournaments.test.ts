import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createRellyApiClient, type ApiClientError, type ApiTournament } from "@relly/api-client";
import { POST as signupPost } from "@/app/api/v1/auth/signup/route";
import { GET as tournamentsGet, POST as tournamentsPost } from "@/app/api/v1/groups/[groupId]/tournaments/route";
import {
  DELETE as tournamentDelete,
  GET as tournamentGet,
  PATCH as tournamentPatch,
} from "@/app/api/v1/groups/[groupId]/tournaments/[tournamentId]/route";
import { POST as reshufflePost } from "@/app/api/v1/groups/[groupId]/tournaments/[tournamentId]/divisions/[division]/reshuffle/route";
import { POST as linesPost } from "@/app/api/v1/groups/[groupId]/tournaments/[tournamentId]/lines/route";
import { PATCH as linePatch } from "@/app/api/v1/groups/[groupId]/tournaments/[tournamentId]/lines/[lineId]/route";
import { PATCH as matchPatch } from "@/app/api/v1/groups/[groupId]/tournaments/[tournamentId]/matches/[matchId]/route";
import { PATCH as slotPatch } from "@/app/api/v1/groups/[groupId]/tournaments/[tournamentId]/matches/[matchId]/slot/route";
import { POST as swapPost } from "@/app/api/v1/groups/[groupId]/tournaments/[tournamentId]/matches/swap/route";
import { POST as playersPost } from "@/app/api/v1/groups/[groupId]/players/route";
import { POST as groupsPost } from "@/app/api/v1/groups/route";
import { setTestDependencies } from "@/lib/server/dependencies";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

type Handler = (request: Request, context: { params: Promise<never> }) => Promise<Response>;

/** The routes under test, so the typed client's own paths and methods are what gets checked. */
const ROUTES: readonly (readonly [string, string, unknown])[] = [
  ["POST", "/auth/signup", signupPost],
  ["POST", "/groups", groupsPost],
  ["POST", "/groups/:groupId/players", playersPost],
  ["GET", "/groups/:groupId/tournaments", tournamentsGet],
  ["POST", "/groups/:groupId/tournaments", tournamentsPost],
  ["GET", "/groups/:groupId/tournaments/:tournamentId", tournamentGet],
  ["PATCH", "/groups/:groupId/tournaments/:tournamentId", tournamentPatch],
  ["DELETE", "/groups/:groupId/tournaments/:tournamentId", tournamentDelete],
  ["POST", "/groups/:groupId/tournaments/:tournamentId/matches/swap", swapPost],
  ["PATCH", "/groups/:groupId/tournaments/:tournamentId/matches/:matchId", matchPatch],
  ["PATCH", "/groups/:groupId/tournaments/:tournamentId/matches/:matchId/slot", slotPatch],
  ["POST", "/groups/:groupId/tournaments/:tournamentId/divisions/:division/reshuffle", reshufflePost],
  ["POST", "/groups/:groupId/tournaments/:tournamentId/lines", linesPost],
  ["PATCH", "/groups/:groupId/tournaments/:tournamentId/lines/:lineId", linePatch],
];

const routeFetch = (async (input: string, init: RequestInit) => {
  const { pathname } = new URL(input);
  for (const [method, pattern, handler] of ROUTES) {
    const match = new RegExp(`^/api/v1${pattern.replace(/:(\w+)/g, "(?<$1>[^/]+)")}$`).exec(pathname);
    if (method !== init.method || !match) continue;
    return (handler as Handler)(new Request(input, init), { params: Promise.resolve({ ...match.groups } as never) });
  }
  throw new Error(`No route for ${init.method} ${pathname}`);
}) as unknown as typeof fetch;

const clientFor = (token: string | null) =>
  createRellyApiClient({ baseUrl: "https://example.test", getToken: () => token, fetch: routeFetch });

async function signUp(username: string) {
  const { token, account } = await clientFor(null).auth.signup({
    username, name: username, gender: "male", password: "test-password-1",
  });
  return { api: clientFor(token), accountId: account.id };
}

const refusal = async (attempt: Promise<unknown>) => {
  const error = (await attempt.then(() => null, (caught) => caught)) as ApiClientError | null;
  return error && { status: error.status, message: error.message };
};

describe("/api/v1 tournaments", () => {
  let organizer: Awaited<ReturnType<typeof signUp>>;
  let member: Awaited<ReturnType<typeof signUp>>;
  let stranger: Awaited<ReturnType<typeof signUp>>;
  let repository: InMemoryRepositories;
  const signedOut = clientFor(null);

  beforeEach(async () => {
    process.env.ORGANIZER_SESSION_SECRET = "test-session-secret-that-is-at-least-32-bytes";
    repository = new InMemoryRepositories();
    setTestDependencies({
      repository,
      passwords: { hash: async (p) => `hashed:${p}`, matches: async (p, h) => h === `hashed:${p}` },
    });
    [organizer, member, stranger] = [await signUp("harry"), await signUp("ron"), await signUp("draco")];
  });
  afterEach(() => setTestDependencies(null));

  /** A group with the organizer, a member and three guests, and a men's singles bracket of four. */
  async function setUp({ isPublic = true } = {}) {
    const { group } = await organizer.api.groups.create({ name: "Dumbledore's Army", isPublic });
    await organizer.api.groups.addAccount(group.id, member.accountId);
    for (const [name, gender] of [["Neville", "male"], ["Seamus", "male"], ["Luna", "female"]] as const) {
      await organizer.api.groups.addPlayer(group.id, { name, gender });
    }
    const { tournament } = await organizer.api.tournaments.create(group.id, {
      name: "Triwizard Tournament", divisions: ["mens_singles"],
      playerIds: await rosterIds(group.id),
    });
    return { groupId: group.id, tournament };
  }

  async function rosterIds(groupId: string) {
    return (await repository.listPlayers(groupId)).map((player) => player.id);
  }

  const bracket = (tournament: ApiTournament) => tournament.brackets.mens_singles!;
  const match = (tournament: ApiTournament, id: string) => bracket(tournament).matches.find((m) => m.id === id)!;

  async function setUpTeam() {
    const { groupId } = await setUp();
    const [a, b, c, d] = await rosterIds(groupId);
    const { tournament } = await organizer.api.tournaments.createTeam(groupId, {
      name: "House Cup",
      teams: [
        { name: "Gryffindor", color: "red", pairPlayerIds: [[a!, b!]], soloPlayerIds: [] },
        { name: "Slytherin", color: "green", pairPlayerIds: [[c!, d!]], soloPlayerIds: [] },
      ],
    });
    return { groupId, tournament };
  }

  it("creates a bracket and shows each role what it may do", async () => {
    const { groupId, tournament } = await setUp();
    expect(bracket(tournament).participants).toHaveLength(4);

    const asOrganizer = await organizer.api.tournaments.get(groupId, tournament.id);
    expect(asOrganizer.permissions.canOrganize).toBe(true);
    expect(asOrganizer.players).toHaveLength(5);
    expect(Object.keys(asOrganizer.players[0]!).sort()).toEqual(["id", "name"]);
    expect((await member.api.tournaments.get(groupId, tournament.id)).permissions.canOrganize).toBe(false);
    expect((await organizer.api.tournaments.list(groupId)).tournaments.map((t) => t.name)).toEqual(["Triwizard Tournament"]);
  });

  it("opens a public group's tournament to anyone, and a private group's only to its people", async () => {
    const open = await setUp();
    for (const api of [stranger.api, signedOut]) {
      expect((await api.tournaments.get(open.groupId, open.tournament.id)).permissions.canOrganize).toBe(false);
    }
    const closed = await setUp({ isPublic: false });
    expect((await member.api.tournaments.get(closed.groupId, closed.tournament.id)).tournament.id).toBe(closed.tournament.id);
    expect(await refusal(stranger.api.tournaments.get(closed.groupId, closed.tournament.id))).toMatchObject({ status: 403 });
    expect(await refusal(signedOut.tournaments.get(closed.groupId, closed.tournament.id))).toMatchObject({ status: 401 });
    // A tournament id from another group does not open through this one.
    expect(await refusal(organizer.api.tournaments.get(open.groupId, closed.tournament.id))).toMatchObject({ status: 404 });
  });

  it("lets only organizers change anything", async () => {
    const { groupId, tournament } = await setUp();
    const attempts = (api: typeof signedOut) => {
      const t = api.tournaments;
      const division = "mens_singles" as const;
      return [
        t.create(groupId, { name: "X", divisions: [division], playerIds: ["a", "b"] }),
        t.createTeam(groupId, { name: "X", teams: [] }),
        t.rename(groupId, tournament.id, "X"),
        t.setStatus(groupId, tournament.id, "completed"),
        t.recordMatch(groupId, tournament.id, "mens_singles_r1_m1", { division, winnerId: null }),
        t.editSlot(groupId, tournament.id, "mens_singles_r1_m1", { division, slot: 1, newParticipantId: null }),
        t.swapSlots(groupId, tournament.id, { division, match1Id: "a", slot1: 1, match2Id: "b", slot2: 2 }),
        t.reshuffleDivision(groupId, tournament.id, division),
        t.addLine(groupId, tournament.id, { name: "X", type: "singles", team1PlayerIds: [], team2PlayerIds: [] }),
        t.updateLine(groupId, tournament.id, "line", { team1Score: 1, team2Score: 2 }),
        t.delete(groupId, tournament.id),
      ];
    };
    for (const refused of await Promise.all(attempts(member.api).map(refusal))) expect(refused).toMatchObject({ status: 403 });
    for (const refused of await Promise.all(attempts(signedOut).map(refusal))) expect(refused).toMatchObject({ status: 401 });
    expect((await organizer.api.tournaments.get(groupId, tournament.id)).tournament.updatedAt).toBe(tournament.updatedAt);
  });

  it("plays a bracket through to a champion, corrects it, and finishes and deletes it", async () => {
    const { groupId, tournament } = await setUp();
    const api = organizer.api.tournaments;
    const division = "mens_singles" as const;
    let current = tournament;
    const win = async (id: string) => {
      const winnerId = match(current, id).participant1Id;
      current = (await api.recordMatch(groupId, tournament.id, id, { division, winnerId, score1: 11, score2: 6 })).tournament;
      return winnerId;
    };
    const finalist = await win("mens_singles_r1_m1");
    await win("mens_singles_r1_m2");
    expect(match(current, "mens_singles_r2_m1").participant1Id).toBe(finalist);
    await win("mens_singles_r2_m1");
    expect(match(current, "mens_singles_r2_m1").winnerId).toBe(finalist);

    // Clearing a semifinal clears the final that depended on it.
    current = (await api.recordMatch(groupId, tournament.id, "mens_singles_r1_m1", { division, winnerId: null, score1: null, score2: null })).tournament;
    expect(match(current, "mens_singles_r2_m1")).toMatchObject({ participant1Id: null, winnerId: null, score1: null });

    const moved = match(current, "mens_singles_r1_m2").participant1Id;
    current = (await api.editSlot(groupId, tournament.id, "mens_singles_r1_m1", { division, slot: 1, newParticipantId: moved })).tournament;
    expect(match(current, "mens_singles_r1_m1").participant1Id).toBe(moved);
    const before = match(current, "mens_singles_r1_m2").participant2Id;
    current = (await api.swapSlots(groupId, tournament.id, {
      division, match1Id: "mens_singles_r1_m1", slot1: 2, match2Id: "mens_singles_r1_m2", slot2: 2,
    })).tournament;
    expect(match(current, "mens_singles_r1_m1").participant2Id).toBe(before);
    current = (await api.reshuffleDivision(groupId, tournament.id, division)).tournament;
    expect(bracket(current).matches.every((m) => m.winnerId === null)).toBe(true);

    expect((await api.rename(groupId, tournament.id, "Yule Ball Open")).tournament.name).toBe("Yule Ball Open");
    expect((await api.setStatus(groupId, tournament.id, "completed")).tournament.status).toBe("completed");
    expect((await api.setStatus(groupId, tournament.id, "active")).tournament.status).toBe("active");
    await api.delete(groupId, tournament.id);
    expect(await refusal(api.get(groupId, tournament.id))).toMatchObject({ status: 404 });
  });

  it("explains refused and invalid input", async () => {
    const { groupId, tournament } = await setUp();
    const api = organizer.api.tournaments;
    const playerIds = await rosterIds(groupId);
    expect(await refusal(api.create(groupId, { name: " ", divisions: ["mens_singles"], playerIds })))
      .toEqual({ status: 422, message: "Tournament name is required" });
    expect(await refusal(api.create(groupId, { name: "X", divisions: [], playerIds })))
      .toEqual({ status: 422, message: "Select at least one division" });
    // Luna is the only woman, so the service refuses the division.
    expect(await refusal(api.create(groupId, { name: "X", divisions: ["womens_singles"], playerIds })))
      .toMatchObject({ status: 400, message: expect.stringContaining("Women's Singles needs at least 2") });
    expect(await refusal(api.recordMatch(groupId, tournament.id, "mens_singles_r1_m1", { division: "mens_singles", winnerId: null, score1: 120 })))
      .toMatchObject({ status: 422 });
    expect(await refusal(api.recordMatch(groupId, tournament.id, "mens_singles_r2_m1", { division: "mens_singles", winnerId: "someone" })))
      .toEqual({ status: 400, message: "Both participants must be known before recording a winner" });
    expect(await refusal(api.reshuffleDivision(groupId, tournament.id, "mixed_doubles")))
      .toEqual({ status: 404, message: "Division bracket not found" });
    expect(await refusal(api.rename(groupId, tournament.id, " "))).toMatchObject({ status: 422 });
    expect(await refusal(api.setStatus(groupId, "tr_missing", "completed"))).toEqual({ status: 404, message: "Tournament not found" });
  });

  it("scores a team tournament and adds a line before its players are known", async () => {
    const { groupId, tournament } = await setUpTeam();
    const api = organizer.api.tournaments;
    const [line] = tournament.teamData!.lines;
    const scored = await api.updateLine(groupId, tournament.id, line!.id, { team1Score: 11, team2Score: 8 });
    expect(scored.tournament.teamData!.lines[0]).toMatchObject({ status: "completed", team1Score: 11, team1PlayerIds: line!.team1PlayerIds });

    const added = await api.addLine(groupId, tournament.id, { name: "Dreambreaker", type: "singles", team1PlayerIds: [], team2PlayerIds: [] });
    expect(added.tournament.teamData!.lines[1]).toMatchObject({ name: "Dreambreaker", status: "pending" });
  });
});
