import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  addOpenPlayPlayerAction,
  deleteOpenPlayGameAction,
  submitOpenPlayGameAction,
  updateOpenPlayGameAction,
} from "@/app/actions/open-play";
import { recordResultAction } from "@/app/actions/results";
import * as actionContext from "@/app/actions/action-context";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import { setTestDependencies } from "@/lib/server/dependencies";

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
            members_revise_session_window_hours: null,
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
    setTestDependencies({ repository });
  });

  afterEach(() => {
    setTestDependencies(null);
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
      members_revise_session_window_hours: null,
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

  it("enforces the configured revision window for regular members while allowing the host", async () => {
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const fiveHoursAgo = new Date(Date.now() - 5 * 60 * 60 * 1000);
    await repository.updateGroupOrganizerPermissions("grp_1", {
      edit_group_name: true,
      edit_group_privacy: true,
      manage_organizers: false,
      manage_member_permissions: false,
      delete_group: false,
      members_revise_session: true,
      members_revise_session_window_hours: 4,
      members_start_open_play: false,
    });

    // Ended 2h ago (within 4h window): member allowed
    await repository.insertSession(
      {
        id: "sess_recent",
        groupId: "grp_1",
        type: "open_play",
        courtCount: 1,
        status: "completed",
        currentRoundNumber: 1,
        startedAt: new Date(twoHoursAgo.getTime() - 60 * 60 * 1000),
        endedAt: twoHoursAgo,
        version: 1,
      },
      ["p1", "p2", "p3", "p4"].map((playerId) => ({
        sessionId: "sess_recent",
        playerId,
        joinedRound: 1,
        leftRound: null,
      })),
    );

    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("acc_member");
    const recentRes = await submitOpenPlayGameAction({
      groupId: "grp_1",
      sessionId: "sess_recent",
      team1PlayerIds: ["p1", "p2"],
      team2PlayerIds: ["p3", "p4"],
      team1Score: 11,
      team2Score: 6,
    });
    expect(recentRes.ok).toBe(true);

    // Ended 5h ago (outside 4h window): member blocked, host still allowed
    await repository.insertSession(
      {
        id: "sess_expired",
        groupId: "grp_1",
        type: "open_play",
        courtCount: 1,
        status: "completed",
        currentRoundNumber: 1,
        startedAt: new Date(fiveHoursAgo.getTime() - 60 * 60 * 1000),
        endedAt: fiveHoursAgo,
        version: 1,
      },
      ["p1", "p2", "p3", "p4"].map((playerId) => ({
        sessionId: "sess_expired",
        playerId,
        joinedRound: 1,
        leftRound: null,
      })),
    );

    const expiredMemberRes = await submitOpenPlayGameAction({
      groupId: "grp_1",
      sessionId: "sess_expired",
      team1PlayerIds: ["p1", "p2"],
      team2PlayerIds: ["p3", "p4"],
      team1Score: 11,
      team2Score: 6,
    });
    expect(expiredMemberRes.ok).toBe(false);
    if (!expiredMemberRes.ok) {
      expect(expiredMemberRes.error).toContain("editing window");
    }

    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("acc_host");
    const expiredHostRes = await submitOpenPlayGameAction({
      groupId: "grp_1",
      sessionId: "sess_expired",
      team1PlayerIds: ["p1", "p2"],
      team2PlayerIds: ["p3", "p4"],
      team1Score: 11,
      team2Score: 6,
    });
    expect(expiredHostRes.ok).toBe(true);
  });

  it("allows members to edit completed scheduled session results only within the window", async () => {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    await repository.updateGroupOrganizerPermissions("grp_1", {
      edit_group_name: true,
      edit_group_privacy: true,
      manage_organizers: false,
      manage_member_permissions: false,
      delete_group: false,
      members_revise_session: true,
      members_revise_session_window_hours: 2,
      members_start_open_play: false,
    });

    await repository.insertSession(
      {
        id: "sess_sched",
        groupId: "grp_1",
        courtCount: 1,
        status: "completed",
        currentRoundNumber: 1,
        startedAt: new Date(oneHourAgo.getTime() - 60 * 60 * 1000),
        endedAt: oneHourAgo,
        version: 1,
      },
      [],
    );
    await repository.insertStartedRound({
      round: {
        id: "round_sched",
        sessionId: "sess_sched",
        roundNumber: 1,
        status: "completed",
        seed: 0,
        scoreBreakdown: {
          playingTime: 0,
          consecutiveSit: 0,
          partnerRepeat: 0,
          skillBalance: 0,
          opponentRepeat: 0,
          tieBreak: 0,
          total: 0,
        },
        createdAt: oneHourAgo,
        startedAt: oneHourAgo,
        completedAt: oneHourAgo,
        version: 1,
      },
      matches: [
        {
          id: "match_sched",
          roundId: "round_sched",
          courtNumber: 1,
          status: "completed",
          team1Score: 11,
          team2Score: 5,
          completedAt: oneHourAgo,
          version: 1,
          rated: true,
        },
      ],
      matchPlayers: [
        { matchId: "match_sched", playerId: "p1", team: 1, ratingBefore: 1000, ratingAfter: 1000 },
        { matchId: "match_sched", playerId: "p2", team: 1, ratingBefore: 1000, ratingAfter: 1000 },
        { matchId: "match_sched", playerId: "p3", team: 2, ratingBefore: 1000, ratingAfter: 1000 },
        { matchId: "match_sched", playerId: "p4", team: 2, ratingBefore: 1000, ratingAfter: 1000 },
      ],
      sits: [],
    });

    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("acc_member");
    const editRes = await recordResultAction({
      groupId: "grp_1",
      sessionId: "sess_sched",
      matchId: "match_sched",
      team1Score: 11,
      team2Score: 8,
      matchVersion: 1,
      idempotencyKey: "idem_1",
    });
    expect(editRes.ok).toBe(true);

    // Move endedAt past the 2h window
    const threeHoursAgo = new Date(Date.now() - 3 * 60 * 60 * 1000);
    await repository.updateSession({
      id: "sess_sched",
      groupId: "grp_1",
      courtCount: 1,
      status: "completed",
      currentRoundNumber: 1,
      startedAt: new Date(threeHoursAgo.getTime() - 60 * 60 * 1000),
      endedAt: threeHoursAgo,
      version: 2,
    }, (await repository.getSession("sess_sched"))!.version);

    const expiredEditRes = await recordResultAction({
      groupId: "grp_1",
      sessionId: "sess_sched",
      matchId: "match_sched",
      team1Score: 11,
      team2Score: 9,
      matchVersion: 2,
      idempotencyKey: "idem_2",
    });
    expect(expiredEditRes.ok).toBe(false);
    if (!expiredEditRes.ok) {
      expect(expiredEditRes.error).toContain("editing window");
    }
  });
});
