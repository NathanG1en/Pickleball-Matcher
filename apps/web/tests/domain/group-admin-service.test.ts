import { describe, expect, it } from "vitest";

import { GroupAccess } from "@/lib/auth/group-access";
import { GroupAdminService, type GroupAdminRepository } from "@/lib/domain/group-admin-service";
import { DEFAULT_GROUP_ORGANIZER_PERMISSIONS, type GroupOrganizerPermissions, type GroupRecord, type PlayerRecord } from "@/lib/domain/types";

const GROUP_ID = "grp_1";

/** A group run by `host`, with an organizer and a member on its roster. */
function setup(permissions: Partial<GroupOrganizerPermissions> = {}) {
  const group = {
    id: GROUP_ID,
    name: "Owlery Crew",
    ownerAccountId: "host",
    isPublic: false,
    createdAt: new Date("2026-12-01T00:00:00Z"),
    organizerPermissions: { ...DEFAULT_GROUP_ORGANIZER_PERMISSIONS, ...permissions },
  } as GroupRecord;
  const organizers = new Set(["host", "organizer"]);
  const players = ["host", "organizer", "member"].map(
    (accountId) => ({ id: `player_${accountId}`, groupId: GROUP_ID, accountId, name: accountId, active: true }) as PlayerRecord,
  );
  const removed: string[] = [];
  const saved: GroupOrganizerPermissions[] = [];
  const repository = {
    getGroup: async () => group,
    listPlayers: async () => players,
    isGroupOrganizer: async (_: string, accountId: string) => organizers.has(accountId),
    addGroupOrganizer: async (_: string, accountId: string) => void organizers.add(accountId),
    removeGroupOrganizer: async (_: string, accountId: string) => void organizers.delete(accountId),
    removePlayerFromGroup: async (playerId: string) => {
      removed.push(playerId);
      return true;
    },
    updateGroupOrganizerPermissions: async (_: string, next: GroupOrganizerPermissions) => void saved.push(next),
    transaction: async (work: (repo: unknown) => Promise<unknown>) => work(repository),
  } as unknown as GroupAdminRepository;
  const as = (accountId: string | null) =>
    new GroupAccess(repository as never, GROUP_ID, { accountId, guestPlayerId: async () => null });
  return { service: new GroupAdminService(repository), as, organizers, removed, saved };
}

describe("GroupAdminService (#354)", () => {
  it("lets organizers remove members but not each other or the host", async () => {
    const { service, as, removed } = setup();
    await expect(service.removePlayer(as("member"), "player_organizer")).rejects.toThrow("Only the host or a group organizer can remove players.");
    await expect(service.removePlayer(as("organizer"), "player_organizer")).rejects.toThrow("Only the host can remove organizers.");
    await expect(service.removePlayer(as("organizer"), "player_host")).rejects.toThrow("The host cannot be removed from the group.");
    await service.removePlayer(as("organizer"), "player_member");
    await service.removePlayer(as("host"), "player_organizer");
    expect(removed).toEqual(["player_member", "player_organizer"]);
  });

  it("lets an organizer manage organizers only when the host allows it, and never removes the host", async () => {
    const change = { addAccountIds: ["member"], removeAccountIds: [] };
    await expect(setup().service.updateOrganizers(setup().as("organizer"), change)).rejects.toThrow("You do not have permission to manage organizers.");
    const { service, as, organizers } = setup({ manage_organizers: true });
    await service.updateOrganizers(as("organizer"), change);
    expect(organizers.has("member")).toBe(true);
    await expect(service.updateOrganizers(as("organizer"), { addAccountIds: [], removeAccountIds: ["host"] })).rejects.toThrow(
      "The host cannot be removed as an organizer.",
    );
  });

  it("lets a trusted organizer change member permissions but not organizer ones", async () => {
    const permissions = { ...DEFAULT_GROUP_ORGANIZER_PERMISSIONS, manage_member_permissions: true };
    const { service, as, saved } = setup(permissions);
    await expect(service.updatePermissions(as("organizer"), { ...permissions, delete_group: true })).rejects.toThrow(
      "Only the host can configure organizer permissions.",
    );
    await service.updatePermissions(as("organizer"), { ...permissions, members_start_open_play: true });
    expect(saved).toEqual([{ ...permissions, members_start_open_play: true }]);
  });

  it("hands the group only to an organizer, with its name typed correctly", async () => {
    const { service, as } = setup();
    await expect(service.transferHost(as("host"), "player_member", "Owlery Crew")).rejects.toThrow("The new host must already be a group organizer.");
    await expect(service.transferHost(as("host"), "player_organizer", "Owls")).rejects.toThrow("Group name does not match.");
    await expect(service.transferHost(as("organizer"), "player_member", "Owlery Crew")).rejects.toThrow("Only the host can transfer host privileges.");
  });
});
