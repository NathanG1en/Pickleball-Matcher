import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  addOpenPlayPlayerAction,
  deleteOpenPlayGameAction,
  submitOpenPlayGameAction,
  updateOpenPlayGameAction,
} from "@/app/actions/open-play";
import * as actionContext from "@/app/actions/action-context";
import { setActionRepository } from "@/app/actions/action-context";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/app/actions/action-context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/action-context")>();
  return {
    ...actual,
    getActivePlayerAccountId: vi.fn(),
    getActiveOrganizerSession: vi.fn().mockResolvedValue(null),
  };
});

describe("members_revise_session permission on completed open-play sessions", () => {
  let repository: InMemoryRepositories;

  beforeEach(() => {
    repository = new InMemoryRepositories({
      groups: [
        {
          id: "grp_1",
          name: "Open Play Crew",
          organizerPinHash: "pin",
          createdAt: new Date(),
          isPublic: true,
          ownerAccountId: "acc_host",
          organizerPermissions: {
            edit_group_name: true,
            edit_group_privacy: true,
            manage_organizers: false,
      manage_member_permissions: false,
            delete_group: false,
            members_revise_session: false,
            members_start_open_play: false,
          },
        },
      ],
      playerAccounts: [
        {
          id: "acc_host",
          username: "host",
          name: "Host",
          isPublic: true,
          passwordHash: "h",
          skillLevel: "advanced",
          initialRating: 1000,
          createdAt: new Date(),
        },
        {
          id: "acc_member",
          username: "member",
          name: "Regular Member",
          isPublic: true,
          passwordHash: "h",
          skillLevel: "intermediate",
          initialRating: 1000,
          createdAt: new Date(),
        },
        {
          id: "acc_outsider",
          username: "outsider",
          name: "Outsider",
          isPublic: true,
          passwordHash: "h",
          skillLevel: "intermediate",
          initialRating: 1000,
          createdAt: new Date(),
        },
      ],
      players: [
        { id: "p1", groupId: "grp_1", name: "Host", initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true, accountId: "acc_host" },
        { id: "p2", groupId: "grp_1", name: "Regular Member", initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true, accountId: "acc_member" },
        { id: "p3", groupId: "grp_1", name: "Guest Three", initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true },
        { id: "p4", groupId: "grp_1", name: "Guest Four", initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true },
        { id: "p5", groupId: "grp_1", name: "Late Guest", initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true },
      ],
      sessions: [
        {
          id: "sess_1",
          groupId: "grp_1",
          type: "open_play",
          courtCount: 1,
          status: "completed",
          currentRoundNumber: 1,
          startedAt: new Date("2026-12-10T18:00:00Z"),
          endedAt: new Date("2026-12-10T20:00:00Z"),
          version: 1,
        },
      ],
      attendance: [
        { sessionId: "sess_1", playerId: "p1", joinedRound: 1, leftRound: null },
        { sessionId: "sess_1", playerId: "p2", joinedRound: 1, leftRound: null },
        { sessionId: "sess_1", playerId: "p3", joinedRound: 1, leftRound: null },
        { sessionId: "sess_1", playerId: "p4", joinedRound: 1, leftRound: null },
      ],
    });
    setActionRepository(repository);
  });

  afterEach(() => {
    setActionRepository(null);
    vi.clearAllMocks();
  });

  it("blocks regular members from revising a completed session when members_revise_session is false", async () => {
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("acc_member");

    const addPlayerRes = await addOpenPlayPlayerAction({
      groupId: "grp_1",
      sessionId: "sess_1",
      playerId: "p5",
    });
    expect(addPlayerRes.ok).toBe(false);

    const submitRes = await submitOpenPlayGameAction({
      groupId: "grp_1",
      sessionId: "sess_1",
      team1PlayerIds: ["p1", "p2"],
      team2PlayerIds: ["p3", "p4"],
      team1Score: 11,
      team2Score: 7,
    });
    expect(submitRes.ok).toBe(false);
  });

  it("allows regular group members to revise a completed session when members_revise_session is true, while blocking non-members", async () => {
    await repository.updateGroupOrganizerPermissions("grp_1", {
      edit_group_name: true,
      edit_group_privacy: true,
      manage_organizers: false,
      manage_member_permissions: false,
      delete_group: false,
      members_revise_session: true,
      members_start_open_play: false,
    });

    // Non-member outsider is still blocked
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("acc_outsider");
    const outsiderRes = await addOpenPlayPlayerAction({
      groupId: "grp_1",
      sessionId: "sess_1",
      playerId: "p5",
    });
    expect(outsiderRes.ok).toBe(false);

    // Regular group member is allowed to add players, submit, edit, and delete games
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("acc_member");

    const addPlayerRes = await addOpenPlayPlayerAction({
      groupId: "grp_1",
      sessionId: "sess_1",
      playerId: "p5",
    });
    expect(addPlayerRes.ok).toBe(true);

    const submitRes = await submitOpenPlayGameAction({
      groupId: "grp_1",
      sessionId: "sess_1",
      team1PlayerIds: ["p1", "p2"],
      team2PlayerIds: ["p3", "p4"],
      team1Score: 11,
      team2Score: 7,
    });
    expect(submitRes.ok).toBe(true);
    if (!submitRes.ok) return;

    const editRes = await updateOpenPlayGameAction({
      groupId: "grp_1",
      sessionId: "sess_1",
      matchId: submitRes.data.id,
      team1PlayerIds: ["p1", "p2"],
      team2PlayerIds: ["p3", "p4"],
      team1Score: 11,
      team2Score: 9,
    });
    expect(editRes.ok).toBe(true);

    const deleteRes = await deleteOpenPlayGameAction({
      groupId: "grp_1",
      sessionId: "sess_1",
      matchId: submitRes.data.id,
    });
    expect(deleteRes.ok).toBe(true);
  });
});
