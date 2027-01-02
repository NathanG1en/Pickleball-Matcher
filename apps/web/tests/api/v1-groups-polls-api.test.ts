import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { setTestDependencies } from "@/lib/server/dependencies";
import { InMemoryCourtPollRepository } from "@/test-support/in-memory-court-poll-repository";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import { POST as signup } from "@/app/api/v1/auth/signup/route";
import { POST as createGroup } from "@/app/api/v1/groups/route";
import { GET as discover } from "@/app/api/v1/groups/discover/route";
import { DELETE as deleteGroup, GET as dashboard, PATCH as updateGroup } from "@/app/api/v1/groups/[groupId]/route";
import { POST as transferHost } from "@/app/api/v1/groups/[groupId]/host/route";
import { GET as invite, POST as acceptInvite } from "@/app/api/v1/groups/[groupId]/invite/route";
import { POST as leave } from "@/app/api/v1/groups/[groupId]/leave/route";
import { PATCH as updateOrganizers } from "@/app/api/v1/groups/[groupId]/organizers/route";
import { POST as addPlayer } from "@/app/api/v1/groups/[groupId]/players/route";
import { DELETE as removePlayer, PATCH as updatePlayer } from "@/app/api/v1/groups/[groupId]/players/[playerId]/route";
import { POST as linkGuest } from "@/app/api/v1/groups/[groupId]/players/[playerId]/link/route";
import { POST as mergeGuests } from "@/app/api/v1/groups/[groupId]/players/[playerId]/merge/route";
import { POST as importPlayers } from "@/app/api/v1/groups/[groupId]/players/import/route";
import { GET as searchPlayers } from "@/app/api/v1/groups/[groupId]/players/search/route";
import { GET as sharedGuests } from "@/app/api/v1/groups/[groupId]/players/shared-guests/route";
import { POST as startOpenPlay } from "@/app/api/v1/groups/[groupId]/open-play/route";
import { POST as endOpenPlay } from "@/app/api/v1/groups/[groupId]/open-play/[sessionId]/end/route";
import { DELETE as deleteSession, PATCH as updateSession } from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/settings/route";
import { GET as planEditor } from "@/app/api/v1/groups/[groupId]/training-plan/route";
import { GET as guestProfile } from "@/app/api/v1/guests/[shareToken]/route";
import { POST as claimGuest } from "@/app/api/v1/guests/[shareToken]/claim/route";
import { GET as listPolls, POST as createPoll } from "@/app/api/v1/groups/[groupId]/polls/route";
import { GET as pollDefaults } from "@/app/api/v1/groups/[groupId]/polls/defaults/route";
import { DELETE as deletePoll, GET as getPoll } from "@/app/api/v1/groups/[groupId]/polls/[pollId]/route";
import { POST as confirmPoll } from "@/app/api/v1/groups/[groupId]/polls/[pollId]/confirm/route";
import { POST as vote } from "@/app/api/v1/groups/[groupId]/polls/[pollId]/vote/route";

/** The group, guest and poll routes the mobile app uses (#354): who may call each, and what it returns to them. */

type Params = Record<string, string>;
// Each route types its own params; the tests pass whichever it needs.
type Handler = (request: Request, context: { params: Promise<never> }) => Promise<Response>;

interface Caller {
  readonly token?: string;
  readonly accountId?: string;
}

const nobody: Caller = {};

async function call(handler: unknown, caller: Caller, method: string, params: Params = {}, body?: unknown, query = "") {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (caller.token) headers.authorization = `Bearer ${caller.token}`;
  const response = await (handler as Handler)(
    new Request(`https://example.test/api/v1/test${query}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }),
    { params: Promise.resolve(params as never) },
  );
  const json = await response.json();
  return { status: response.status, data: json.data, error: json.error };
}

describe("/api/v1 groups, guests and polls", () => {
  let host: Required<Caller>;
  let member: Required<Caller>;
  let outsider: Required<Caller>;
  let groupId: string;

  async function join(username: string): Promise<Required<Caller>> {
    const { data } = await call(signup, nobody, "POST", {}, { username, name: `${username} Player`, gender: "female", password: "test-password-1" });
    return { token: data.token, accountId: data.account.id ?? data.account.accountId };
  }

  async function newGroup(caller: Caller, name: string, isPublic = false): Promise<string> {
    return (await call(createGroup, caller, "POST", {}, { name, isPublic })).data.group.id;
  }

  async function roster(caller: Caller = host, id = groupId) {
    return (await call(dashboard, caller, "GET", { groupId: id })).data.roster as {
      id: string;
      name: string;
      accountId: string | null;
      rating: number | null;
      gender: string | null;
      pinned: boolean;
      isOrganizer: boolean;
      isHost: boolean;
      guest: { shareToken: string } | null;
    }[];
  }

  async function playerOf(caller: Required<Caller>) {
    return (await roster()).find(({ accountId }) => accountId === caller.accountId)!;
  }

  async function addGuest(name: string, initialRating = 3.5): Promise<string> {
    return (await call(addPlayer, host, "POST", { groupId }, { name, gender: "male", initialRating })).data.player.id;
  }

  beforeEach(async () => {
    process.env.ORGANIZER_SESSION_SECRET = "test-session-secret-that-is-at-least-32-bytes";
    setTestDependencies({
      repository: new InMemoryRepositories(),
      pollRepository: () => polls,
      pushTransport: () => ({ isConfigured: () => false, send: async () => ({ ok: false }) }) as never,
      passwords: { hash: async (password) => `hashed:${password}`, matches: async (password, hash) => hash === `hashed:${password}` },
    });
    const polls = new InMemoryCourtPollRepository();
    host = await join("host_one");
    member = await join("member_one");
    outsider = await join("outsider_one");
    groupId = await newGroup(host, "Owlery Crew");
    await call(acceptInvite, member, "POST", { groupId });
  });

  afterEach(() => setTestDependencies(null));

  describe("the group screen", () => {
    it("shows a private group to members only, and a public one to anyone", async () => {
      expect((await call(dashboard, nobody, "GET", { groupId })).status).toBe(401);
      expect((await call(dashboard, outsider, "GET", { groupId })).status).toBe(403);
      expect((await call(dashboard, member, "GET", { groupId })).status).toBe(200);

      await call(updateGroup, host, "PATCH", { groupId }, { isPublic: true });
      const signedOut = await call(dashboard, nobody, "GET", { groupId });
      expect(signedOut.status).toBe(200);
      expect(signedOut.data.viewer).toEqual({ accountId: null, playerId: null, isPartOfGroup: false });
      expect(signedOut.data.settings).toBeNull();
    });

    it("gives guest links to organizers only", async () => {
      await addGuest("Guest One");
      const guestRow = async (caller: Caller) => (await roster(caller)).find(({ name }) => name === "Guest One")!;
      expect((await guestRow(host)).guest?.shareToken).toBeTruthy();
      expect((await guestRow(member)).guest).toBeNull();
    });

    it("lists public groups with what the player is to each", async () => {
      await call(updateGroup, host, "PATCH", { groupId }, { isPublic: true });
      const roleFor = async (caller: Caller) => (await call(discover, caller, "GET", {}, undefined, "?q=owl")).data.groups[0]?.role;
      expect(await roleFor(host)).toBe("host");
      expect(await roleFor(member)).toBe("member");
      expect(await roleFor(outsider)).toBeNull();
    });
  });

  describe("settings", () => {
    it("lets the host rename and delete, and refuses members and outsiders", async () => {
      for (const caller of [member, outsider]) {
        expect((await call(updateGroup, caller, "PATCH", { groupId }, { name: "Renamed" })).status).toBe(403);
        expect((await call(deleteGroup, caller, "DELETE", { groupId }, { confirmationName: "Owlery Crew" })).status).toBe(403);
      }
      expect((await call(updateGroup, nobody, "PATCH", { groupId }, { name: "Renamed" })).status).toBe(401);
      expect((await call(updateGroup, host, "PATCH", { groupId }, { name: "Renamed" })).status).toBe(200);
      expect((await call(dashboard, host, "GET", { groupId })).data.group.name).toBe("Renamed");
      expect((await call(deleteGroup, host, "DELETE", { groupId }, { confirmationName: "Owlery Crew" })).status).toBe(400);
      expect((await call(deleteGroup, host, "DELETE", { groupId }, { confirmationName: "Renamed" })).status).toBe(200);
    });

    it("lets only the host choose organizers and hand over the group", async () => {
      const change = { addAccountIds: [member.accountId], removeAccountIds: [] };
      expect((await call(updateOrganizers, member, "PATCH", { groupId }, change)).status).toBe(403);
      const target = { playerId: (await playerOf(member)).id, confirmationName: "Owlery Crew" };
      expect((await call(transferHost, host, "POST", { groupId }, target)).status).toBe(400);

      expect((await call(updateOrganizers, host, "PATCH", { groupId }, change)).status).toBe(200);
      expect((await playerOf(member)).isOrganizer).toBe(true);
      expect((await call(transferHost, member, "POST", { groupId }, target)).status).toBe(403);
      expect((await call(transferHost, host, "POST", { groupId }, target)).status).toBe(200);
      expect((await playerOf(member)).isHost).toBe(true);
    });
  });

  describe("joining and leaving", () => {
    it("shows an invitation to someone signed out, and adds them only once signed in", async () => {
      const shown = await call(invite, nobody, "GET", { groupId });
      expect(shown.data).toMatchObject({ group: { name: "Owlery Crew", playerCount: 2 }, account: null, role: null });
      expect((await call(acceptInvite, nobody, "POST", { groupId })).status).toBe(401);
      expect((await call(acceptInvite, outsider, "POST", { groupId })).status).toBe(200);
      expect((await call(invite, outsider, "GET", { groupId })).data.role).toBe("member");
    });

    it("lets a member leave, but not the host", async () => {
      expect((await call(leave, member, "POST", { groupId })).status).toBe(200);
      expect((await call(dashboard, member, "GET", { groupId })).status).toBe(403);
      expect((await call(leave, host, "POST", { groupId })).status).toBeGreaterThanOrEqual(400);
    });
  });

  describe("the roster", () => {
    it("lets organizers pin, edit and remove, and refuses members", async () => {
      const playerId = await addGuest("Guest One");
      const params = { groupId, playerId };
      expect((await call(updatePlayer, member, "PATCH", params, { pinned: true })).status).toBe(403);
      expect((await call(removePlayer, member, "DELETE", params)).status).toBe(403);
      expect((await call(searchPlayers, member, "GET", { groupId })).status).toBe(403);
      expect((await call(sharedGuests, member, "GET", { groupId })).status).toBe(403);
      expect((await call(updatePlayer, host, "PATCH", params, { pinned: true })).status).toBe(200);
      expect((await call(updatePlayer, host, "PATCH", params, { name: "Guest Two", gender: "female" })).status).toBe(200);
      expect((await roster()).find(({ id }) => id === playerId)).toMatchObject({ name: "Guest Two", pinned: true });
      expect((await call(removePlayer, host, "DELETE", params)).status).toBe(200);
      expect((await roster()).some(({ id }) => id === playerId)).toBe(false);
    });

    it("never removes the host", async () => {
      const params = { groupId, playerId: (await playerOf(host)).id };
      expect((await call(removePlayer, host, "DELETE", params)).status).toBe(400);
    });

    it("links a guest to an account, and merges guests, for organizers only", async () => {
      const linked = await addGuest("Guest One");
      const kept = await addGuest("Guest Two");
      const duplicate = await addGuest("Guest Too");
      const link = { targetAccountId: member.accountId };
      const merge = { sourcePlayerIds: [duplicate], mergedName: "Guest Two" };
      expect((await call(linkGuest, member, "POST", { groupId, playerId: linked }, link)).status).toBe(403);
      expect((await call(mergeGuests, member, "POST", { groupId, playerId: kept }, merge)).status).toBe(403);
      expect((await call(linkGuest, host, "POST", { groupId, playerId: linked }, link)).status).toBe(200);
      expect((await call(mergeGuests, host, "POST", { groupId, playerId: kept }, merge)).status).toBe(200);
      expect((await roster()).filter(({ accountId }) => !accountId).map(({ name }) => name)).toEqual(["Guest Two"]);
    });

    it("imports guests and accounts, skipping players already there", async () => {
      const entries = [
        { kind: "guest", name: "Guest One", gender: "male", initialRating: 3.5 },
        { kind: "account", accountId: outsider.accountId },
        { kind: "account", accountId: member.accountId },
      ];
      expect((await call(importPlayers, member, "POST", { groupId }, { entries })).status).toBe(403);
      const result = await call(importPlayers, host, "POST", { groupId }, { entries });
      expect(result.data).toMatchObject({ addedCount: 2, skippedCount: 1 });
      expect(await roster()).toHaveLength(4);
    });
  });

  describe("guest profiles", () => {
    it("opens for anyone with the link, and claiming needs an account", async () => {
      await addGuest("Guest One");
      const shareToken = (await roster()).find(({ name }) => name === "Guest One")!.guest!.shareToken;
      const shown = await call(guestProfile, nobody, "GET", { shareToken });
      expect(shown.data).toMatchObject({ guest: { name: "Guest One", groupCount: 1 }, viewerUsername: null, canShare: false, sharedGroups: [] });
      expect((await call(guestProfile, host, "GET", { shareToken })).data.canShare).toBe(true);
      expect((await call(claimGuest, nobody, "POST", { shareToken })).status).toBe(401);

      const claimed = await call(claimGuest, outsider, "POST", { shareToken });
      expect(claimed.data).toEqual({ username: "outsider_one", mergedGroupCount: 1 });
      expect((await roster()).some(({ accountId }) => accountId === outsider.accountId)).toBe(true);
      expect((await call(guestProfile, nobody, "GET", { shareToken })).status).toBe(404);
    });

    it("answers 404 for an unknown link", async () => {
      expect((await call(guestProfile, nobody, "GET", { shareToken: "unknown-link" })).status).toBe(404);
    });
  });

  describe("sessions and the weekly plan", () => {
    it("lets organizers rename and delete a past session, and refuses members", async () => {
      const sessionId = (await call(startOpenPlay, host, "POST", { groupId }, { name: "Friday" })).data.session.id;
      await call(endOpenPlay, host, "POST", { groupId, sessionId });
      const params = { groupId, sessionId };
      expect((await call(updateSession, member, "PATCH", params, { name: "Mine" })).status).toBe(403);
      expect((await call(deleteSession, member, "DELETE", params)).status).toBe(403);
      expect((await call(updateSession, host, "PATCH", params, { name: "Yule Ball" })).status).toBe(200);
      expect((await call(deleteSession, host, "DELETE", params)).status).toBe(200);
    });

    it("opens the plan editor for organizers only", async () => {
      expect((await call(planEditor, member, "GET", { groupId })).status).toBe(403);
      expect((await call(planEditor, host, "GET", { groupId })).status).toBe(200);
    });
  });

  describe("polls", () => {
    const soon = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
    const pollInput = (audience: readonly string[]) => ({
      pollType: "vote",
      title: "Saturday",
      playAt: soon(3),
      votingDeadline: soon(2),
      options: [{ courtName: "Court A" }, { courtName: "Court B" }],
      audienceAccountIds: audience,
      publishImmediately: true,
    });

    it("lets members post a signup but not a court vote", async () => {
      expect((await call(createPoll, member, "POST", { groupId }, pollInput([member.accountId]))).status).toBe(403);
      expect((await call(createPoll, outsider, "POST", { groupId }, pollInput([outsider.accountId]))).status).toBe(403);
      expect((await call(pollDefaults, member, "GET", { groupId })).data.canCreateVote).toBe(false);
      expect((await call(pollDefaults, host, "GET", { groupId })).data.canCreateVote).toBe(true);
      const openSignup = { pollType: "open_signup", options: [{ courtName: "Court A", playAt: soon(3) }], publishImmediately: true };
      expect((await call(createPoll, member, "POST", { groupId }, openSignup)).status).toBe(201);
    });

    it("takes a member's vote, and only an organizer picks the court", async () => {
      const created = await call(createPoll, host, "POST", { groupId }, pollInput([host.accountId, member.accountId]));
      expect(created.status).toBe(201);
      const poll = created.data.poll;
      const params = { groupId, pollId: poll.id };
      const voted = await call(vote, member, "POST", params, { cantMakeIt: false, selectedOptionIds: [poll.options[0].id] });
      expect(voted.data.poll).toMatchObject({ viewerHasResponded: true, totalResponded: 1 });

      const choice = { confirmedOptionId: poll.options[0].id, notify: false };
      expect((await call(getPoll, member, "GET", params)).data.poll).toMatchObject({ canConfirm: false, canDelete: false });
      expect((await call(confirmPoll, member, "POST", params, choice)).status).toBe(403);
      expect((await call(deletePoll, member, "DELETE", params)).status).toBe(403);
      expect((await call(confirmPoll, host, "POST", params, choice)).data.poll.status).toBe("confirmed");
    });

    it("keeps a poll from players it wasn't sent to", async () => {
      const { data } = await call(createPoll, host, "POST", { groupId }, pollInput([host.accountId]));
      const params = { groupId, pollId: data.poll.id };
      expect((await call(listPolls, member, "GET", { groupId })).data.polls).toEqual([]);
      expect((await call(listPolls, host, "GET", { groupId })).data.polls).toHaveLength(1);
      for (const caller of [member, outsider]) expect((await call(getPoll, caller, "GET", params)).status).toBeGreaterThanOrEqual(403);
    });

    it("won't open a poll through another group's address", async () => {
      const { data } = await call(createPoll, host, "POST", { groupId }, pollInput([host.accountId]));
      const other = await newGroup(host, "Potions Club");
      expect((await call(getPoll, host, "GET", { groupId: other, pollId: data.poll.id })).status).toBe(404);
    });
  });
});
