import { describe, expect, it, vi } from "vitest";

import {
  actorOf,
  can,
  GroupAccess,
  type GroupAction,
  type GroupDecision,
  type OrganizerPermission,
} from "@/lib/auth/group-access";
import { isWithinRevisionWindow, parseGroupOrganizerPermissions } from "@/lib/auth/group-permissions";
import type { DomainRepository } from "@/lib/domain/repositories";
import type { GroupOrganizerPermissions, GroupRecord, PlayerRecord } from "@/lib/domain/types";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

/**
 * #226: every group rule now lives in `can`. These tests run it against the checks it
 * replaced, copied below from origin/development minus the retired PIN-session branch, over
 * every combination of who is asking and how the group is set up. Any decision that differs,
 * including the reason for a refused revision, fails the test.
 */

const GROUP = "grp_policy";
const NOW = new Date("2026-12-01T12:00:00.000Z");
const HOUR = 60 * 60 * 1000;

type Repo = Pick<DomainRepository, "getGroup" | "isGroupOrganizer" | "listPlayers">;

// ---- The checks #226 replaced, as they were (organizer PIN session removed) ----

const legacy = {
  async organize(repo: Repo, accountId: string | null) {
    return Boolean(accountId && (await repo.isGroupOrganizer(GROUP, accountId)));
  },

  /** requireGroupHost: requirePlayer() refuses a signed-out visitor. */
  async host(repo: Repo, accountId: string | null) {
    if (!accountId) return false;
    const group = await repo.getGroup(GROUP);
    return Boolean(group && group.ownerAccountId === accountId);
  },

  /** requireGroupPermission, once the group is known to exist. */
  async permission(repo: Repo, accountId: string | null, permission: OrganizerPermission) {
    const group = await repo.getGroup(GROUP);
    if (!group) return false;
    if (accountId && group.ownerAccountId === accountId) return true;
    if (!(accountId && (await repo.isGroupOrganizer(GROUP, accountId)))) return false;
    return parseGroupOrganizerPermissions(group.organizerPermissions)[permission];
  },

  /** canViewGroupSession. */
  async viewSession(repo: Repo, accountId: string | null, guestPlayerId: string | null) {
    if (!accountId && !guestPlayerId) return false;
    const players = await repo.listPlayers(GROUP, { includeInactive: true });
    if (accountId && players.some((p) => p.accountId === accountId && p.active)) return true;
    if (guestPlayerId && players.some((p) => p.id === guestPlayerId && p.active)) return true;
    return Boolean(accountId && (await repo.isGroupOrganizer(GROUP, accountId)));
  },

  /** canStartOpenPlaySession (open-play.ts). */
  async startOpenPlay(repo: Repo, accountId: string | null) {
    const isOrganizer = accountId ? await repo.isGroupOrganizer(GROUP, accountId) : false;
    if (isOrganizer) return true;
    if (!accountId) return false;
    const group = await repo.getGroup(GROUP);
    if (!group) return false;
    if (group.ownerAccountId === accountId) return true;
    if (!parseGroupOrganizerPermissions(group.organizerPermissions).members_start_open_play) return false;
    const players = await repo.listPlayers(GROUP, { includeInactive: false });
    return players.some((p) => p.accountId === accountId && p.active);
  },

  /** canReviseCompletedSession (session-revision.ts). */
  async revise(repo: Repo, accountId: string | null, endedAt: Date | null): Promise<GroupDecision> {
    const isOrganizer = accountId ? await repo.isGroupOrganizer(GROUP, accountId) : false;
    if (isOrganizer) return { allowed: true, reason: null };
    if (!accountId) return { allowed: false, reason: "forbidden" };
    const group = await repo.getGroup(GROUP);
    if (!group) return { allowed: false, reason: "forbidden" };
    if (group.ownerAccountId === accountId) return { allowed: true, reason: null };
    const perms = parseGroupOrganizerPermissions(group.organizerPermissions);
    if (!perms.members_revise_session) return { allowed: false, reason: "forbidden" };
    const players = await repo.listPlayers(GROUP, { includeInactive: false });
    if (!players.some((p) => p.accountId === accountId && p.active)) return { allowed: false, reason: "forbidden" };
    if (!isWithinRevisionWindow(endedAt, perms.members_revise_session_window_hours, NOW)) {
      return { allowed: false, reason: "window_closed" };
    }
    return { allowed: true, reason: null };
  },

  /** isGroupPollMember (polls/service.ts), also the import-from-group membership check. */
  async belong(repo: Repo, accountId: string | null) {
    if (!accountId) return false;
    const group = await repo.getGroup(GROUP);
    if (group && (group.ownerAccountId === accountId || (await repo.isGroupOrganizer(GROUP, accountId)))) return true;
    const players = await repo.listPlayers(GROUP);
    return players.some((p) => p.active && p.accountId === accountId);
  },
};

// ---- Scenarios ----

const player = (id: string, accountId: string | null, active = true): PlayerRecord => ({
  id, groupId: GROUP, name: id, initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active, accountId,
});

const ROSTER: PlayerRecord[] = [
  player("ply_host", "acc_host"),
  player("ply_org", "acc_org"),
  player("ply_member", "acc_member"),
  player("ply_left", "acc_left", false),
  player("ply_guest", null),
  player("ply_guest_left", null, false),
];

/** Who is asking: [label, accountId, guest player id on this device]. */
const ACTORS: readonly (readonly [string, string | null, string | null])[] = [
  ["signed out", null, null],
  ["host", "acc_host", null],
  ["host who is not on the roster", "acc_host_off_roster", null],
  ["appointed organizer", "acc_org", null],
  ["appointed organizer off the roster", "acc_org_off_roster", null],
  ["member", "acc_member", null],
  ["former member", "acc_left", null],
  ["stranger", "acc_stranger", null],
  ["guest", null, "ply_guest"],
  ["former guest", null, "ply_guest_left"],
  ["guest cookie for an unknown player", null, "ply_unknown"],
  ["guest cookie naming an account player", null, "ply_member"],
  ["stranger account with a guest cookie", "acc_stranger", "ply_guest"],
  ["former member with a guest cookie", "acc_left", "ply_guest"],
];

const PERMISSION_SETS: readonly GroupOrganizerPermissions[] = [
  parseGroupOrganizerPermissions(null),
  {
    edit_group_name: true, edit_group_privacy: true, manage_organizers: true, manage_member_permissions: true,
    delete_group: true, members_revise_session: true, members_revise_session_window_hours: null, members_start_open_play: true,
  },
  {
    edit_group_name: false, edit_group_privacy: false, manage_organizers: false, manage_member_permissions: false,
    delete_group: false, members_revise_session: true, members_revise_session_window_hours: 2, members_start_open_play: false,
  },
  {
    edit_group_name: true, edit_group_privacy: false, manage_organizers: true, manage_member_permissions: false,
    delete_group: true, members_revise_session: false, members_revise_session_window_hours: 24, members_start_open_play: true,
  },
];

const ORGANIZER_PERMISSIONS: readonly OrganizerPermission[] = [
  "edit_group_name", "edit_group_privacy", "manage_organizers", "manage_member_permissions", "delete_group",
];

const ENDED_AT: readonly (Date | null)[] = [null, new Date(NOW.getTime() - HOUR), new Date(NOW.getTime() - 48 * HOUR)];

function repository(options: { groupExists: boolean; hostOnRoster: boolean; permissions: GroupOrganizerPermissions }) {
  const group: GroupRecord = {
    id: GROUP, name: "Policy Group", createdAt: NOW,
    ownerAccountId: options.hostOnRoster ? "acc_host" : "acc_host_off_roster",
    organizerPermissions: options.permissions,
  };
  return new InMemoryRepositories({
    groups: options.groupExists ? [group] : [],
    groupOrganizers: options.groupExists
      ? [{ groupId: GROUP, accountId: "acc_org" }, { groupId: GROUP, accountId: "acc_org_off_roster" }]
      : [],
    players: ROSTER,
  });
}

const access = (repo: Repo, accountId: string | null, guestPlayerId: string | null) =>
  new GroupAccess(repo, GROUP, actorOf(accountId, guestPlayerId));

const allowed = async (repo: Repo, accountId: string | null, guestId: string | null, action: GroupAction) =>
  (await can(access(repo, accountId, guestId), action, { now: NOW })).allowed;

describe("group access policy matches the checks it replaced (#226)", () => {
  const setups = [true, false].flatMap((groupExists) =>
    [true, false].flatMap((hostOnRoster) =>
      PERMISSION_SETS.map((permissions, index) => ({ groupExists, hostOnRoster, permissions, index }))));

  for (const setup of setups) {
    const name = `group ${setup.groupExists ? "exists" : "missing"}, host ${setup.hostOnRoster ? "on" : "off"} roster, permissions #${setup.index}`;

    it(`decides every action like before — ${name}`, async () => {
      const repo = repository(setup);
      let checked = 0;
      for (const [label, accountId, guestId] of ACTORS) {
        const at = `${label} (${name})`;
        expect(await allowed(repo, accountId, guestId, "organize"), `organize: ${at}`).toBe(await legacy.organize(repo, accountId));
        expect(await allowed(repo, accountId, guestId, "host"), `host: ${at}`).toBe(await legacy.host(repo, accountId));
        expect(await allowed(repo, accountId, guestId, "belong"), `belong: ${at}`).toBe(await legacy.belong(repo, accountId));
        expect(await allowed(repo, accountId, guestId, "view_session"), `view_session: ${at}`)
          .toBe(await legacy.viewSession(repo, accountId, guestId));
        expect(await allowed(repo, accountId, guestId, "start_open_play"), `start_open_play: ${at}`)
          .toBe(await legacy.startOpenPlay(repo, accountId));
        for (const permission of ORGANIZER_PERMISSIONS) {
          expect(await allowed(repo, accountId, guestId, permission), `${permission}: ${at}`)
            .toBe(await legacy.permission(repo, accountId, permission));
        }
        for (const endedAt of ENDED_AT) {
          const decision = await can(access(repo, accountId, guestId), "revise_completed_session", { endedAt, now: NOW });
          expect(decision, `revise (ended ${endedAt?.toISOString() ?? "never"}): ${at}`)
            .toEqual(await legacy.revise(repo, accountId, endedAt));
        }
        checked += 1;
      }
      expect(checked).toBe(ACTORS.length);
    });
  }
});

describe("group access policy, spelled out (#226)", () => {
  const repo = repository({ groupExists: true, hostOnRoster: true, permissions: PERMISSION_SETS[0] });

  it("lets organizers run the group and only the host do host things", async () => {
    expect(await allowed(repo, "acc_host", null, "organize")).toBe(true);
    expect(await allowed(repo, "acc_org", null, "organize")).toBe(true);
    expect(await allowed(repo, "acc_member", null, "organize")).toBe(false);
    expect(await allowed(repo, "acc_host", null, "host")).toBe(true);
    expect(await allowed(repo, "acc_org", null, "host")).toBe(false);
  });

  it("gives organizers only the group settings the host granted", async () => {
    // Default permissions grant organizers none of the settings.
    for (const permission of ORGANIZER_PERMISSIONS) {
      expect(await allowed(repo, "acc_host", null, permission)).toBe(true);
      expect(await allowed(repo, "acc_org", null, permission)).toBe(parseGroupOrganizerPermissions(null)[permission]);
      expect(await allowed(repo, "acc_member", null, permission)).toBe(false);
    }
  });

  it("lets active members and guests watch a session, and nobody who left", async () => {
    expect(await allowed(repo, "acc_member", null, "view_session")).toBe(true);
    expect(await allowed(repo, null, "ply_guest", "view_session")).toBe(true);
    expect(await allowed(repo, "acc_left", null, "view_session")).toBe(false);
    expect(await allowed(repo, null, "ply_guest_left", "view_session")).toBe(false);
    expect(await allowed(repo, null, null, "view_session")).toBe(false);
  });

  it("opens a public group's tournaments to anyone, and a private group's only to its people", async () => {
    const group = (await repo.getGroup(GROUP))!;
    const roster = await repo.listPlayers(GROUP, { includeInactive: true });
    for (const isPublic of [true, false]) {
      for (const [label, accountId, guestId] of ACTORS) {
        const subject = new GroupAccess(repo, GROUP, actorOf(accountId, guestId), { group: { ...group, isPublic }, roster });
        const expected = isPublic || (await legacy.viewSession(repo, accountId, guestId));
        expect((await can(subject, "view_tournament")).allowed, `${label}, ${isPublic ? "public" : "private"}`).toBe(expected);
      }
    }
  });

  it("names the closed window as the reason a member cannot revise", async () => {
    const windowed = repository({ groupExists: true, hostOnRoster: true, permissions: PERMISSION_SETS[2] });
    const old = new Date(NOW.getTime() - 48 * HOUR);
    expect(await can(access(windowed, "acc_member", null), "revise_completed_session", { endedAt: old, now: NOW }))
      .toEqual({ allowed: false, reason: "window_closed" });
    expect(await can(access(windowed, "acc_org", null), "revise_completed_session", { endedAt: old, now: NOW }))
      .toEqual({ allowed: true, reason: null });
    expect(await can(access(windowed, null, "ply_guest"), "revise_completed_session", { endedAt: old, now: NOW }))
      .toEqual({ allowed: false, reason: "forbidden" });
  });
});

describe("GroupAccess loads each fact once (#226)", () => {
  it("reuses the group, organizer check, roster and guest across rules", async () => {
    const repo = repository({ groupExists: true, hostOnRoster: true, permissions: PERMISSION_SETS[1] });
    const getGroup = vi.spyOn(repo, "getGroup");
    const isGroupOrganizer = vi.spyOn(repo, "isGroupOrganizer");
    const listPlayers = vi.spyOn(repo, "listPlayers");
    const guest = vi.fn(async () => "ply_guest");
    // A stranger's account is not on the roster, so watching a session falls through to the guest.
    const subject = new GroupAccess(repo, GROUP, { accountId: "acc_stranger", guestPlayerId: guest });

    for (const action of ["organize", "host", "belong", "view_session", "view_session", "start_open_play", "revise_completed_session", "edit_group_name"] as const) {
      await can(subject, action, { now: NOW });
    }

    expect(getGroup).toHaveBeenCalledTimes(1);
    expect(isGroupOrganizer).toHaveBeenCalledTimes(1);
    expect(listPlayers).toHaveBeenCalledTimes(1);
    expect(guest).toHaveBeenCalledTimes(1);
  });

  it("never reads the guest cookie for rules that only concern accounts", async () => {
    const repo = repository({ groupExists: true, hostOnRoster: true, permissions: PERMISSION_SETS[1] });
    const guest = vi.fn(async () => "ply_guest");
    const subject = new GroupAccess(repo, GROUP, { accountId: "acc_member", guestPlayerId: guest });
    for (const action of ["organize", "host", "belong", "start_open_play", "revise_completed_session", "delete_group"] as const) {
      await can(subject, action, { now: NOW });
    }
    expect(guest).not.toHaveBeenCalled();
  });

  it("uses a group or roster the caller already loaded", async () => {
    const repo = repository({ groupExists: true, hostOnRoster: true, permissions: PERMISSION_SETS[1] });
    const group = await repo.getGroup(GROUP);
    const roster = await repo.listPlayers(GROUP);
    const getGroup = vi.spyOn(repo, "getGroup");
    const listPlayers = vi.spyOn(repo, "listPlayers");
    const subject = new GroupAccess(repo, GROUP, actorOf("acc_member"), { group, roster });
    await can(subject, "start_open_play");
    await can(subject, "view_session");
    expect(getGroup).not.toHaveBeenCalled();
    expect(listPlayers).not.toHaveBeenCalled();
  });
});
