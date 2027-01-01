import { redirect } from "next/navigation";

import {
  defaultDependencies,
  getActionRepository,
  getActivePlayerAccountId,
} from "@/app/actions/action-context";
import { can, getGroupAccess } from "@/app/actions/group-access";
import { withoutGuestShareTokens } from "@/lib/privacy/guest-share-token";
import { getPollRepository } from "@/lib/polls/context";
import { selectActiveOrUpcomingPolls } from "@/lib/polls/active";
import type { CourtPollDetails } from "@/lib/polls/types";
import { viewOpenPlaySession } from "@/lib/sessions/open-play-auto-close";
import type { GameFields } from "@/lib/domain/types";
import { getWeekNumberFromDate } from "@/lib/domain/training-calculator";
import { toLastResultRecord } from "@/lib/domain/training-history";
import {
  endedWithinHours,
  latestCompletedSession as findLatestCompletedSession,
  liveSessionWarning,
  openPlayGamesAsOneGroup,
  pollsVisibleTo,
  summarizePastSession,
  viewerCourtNumber,
  type DashboardMatchPlayer,
} from "@/lib/groups/dashboard-view";

export type GroupDashboardData = Awaited<ReturnType<typeof loadGroupDashboardData>>;

/**
 * Everything the group dashboard shows, read for the current viewer (#291). Redirects a viewer
 * who may not see the group, and adds the host to their own roster if they are missing from it.
 */
export async function loadGroupDashboardData(groupId: string) {
  const repository = getActionRepository();
  const group = await repository.getGroup(groupId);
  if (!group) {
    redirect("/setup");
  }

  const [initialPlayers, rawSessions, tournaments] = await Promise.all([
    repository.listPlayers(groupId, { withGuestShareTokens: true }),
    repository.listSessions(groupId),
    repository.listTournaments(groupId),
  ]);
  let sessions = rawSessions;
  const initialActiveOpenPlay = sessions.find(
    (s) => s.status === "active" && s.type === "open_play",
  );
  if (initialActiveOpenPlay) {
    // Viewing never writes (#231): a session past the inactivity window is shown closed.
    const viewed = viewOpenPlaySession(
      initialActiveOpenPlay,
      await repository.listOpenPlaySyncGames(initialActiveOpenPlay.id),
      defaultDependencies.now(),
    );
    if (viewed !== initialActiveOpenPlay) {
      sessions = sessions.map((s) => (s.id === viewed.id ? viewed : s));
    }
  }
  let players = initialPlayers;
  const accountId = await getActivePlayerAccountId();
  const isHost = (await can(await getGroupAccess(groupId, { group, accountId }), "host")).allowed;
  if (isHost && accountId && !players.some((player) => player.accountId === accountId)) {
    await repository.addPlayerToGroup(accountId, groupId);
    players = await repository.listPlayers(groupId, { withGuestShareTokens: true });
  }

  // Who the viewer is to this group, decided by the group policy (#226).
  const access = await getGroupAccess(groupId, { group, roster: players, accountId });
  const isAccountOrganizer = await access.isOrganizer();
  const isOrganizer = isAccountOrganizer;
  if (!isOrganizer) players = withoutGuestShareTokens(players);
  const isGuestMember = Boolean(await access.guestPlayer());
  const isMember = await access.isMember();
  const isPartOfGroup = isOrganizer || isMember;
  const canStartOpenPlay = (await can(access, "start_open_play")).allowed;
  const viewerPlayerId = (await access.actingPlayer())?.id ?? null;

  if (!isPartOfGroup && !group.isPublic) {
    if (!accountId) {
      redirect(`/player-login?next=%2Fg%2F${groupId}`);
    }
    redirect("/players");
  }

  const organizers = await repository.listGroupOrganizers(groupId);

  const playerNameMap: Record<string, string> = {};
  for (const p of players) {
    playerNameMap[p.id] = p.name;
  }

  const activeSession = sessions.find((s) => s.status === "active");
  const pastSessions = sessions.filter((s) => s.id !== activeSession?.id);
  const latestCompletedSession = findLatestCompletedSession(sessions);

  // Right after a session ends, the dashboard points straight at its summary.
  const showRecentSummaryLink = !activeSession && endedWithinHours(latestCompletedSession?.endedAt ?? null, 12, Date.now());

  const { year: currentYear, weekNumber: currentWeekNumber } = getWeekNumberFromDate();

  const currentTrainingPlan = await repository.getWeeklyTrainingPlan(groupId, currentYear, currentWeekNumber);
  let visibleGroupPolls: readonly CourtPollDetails[] = [];
  if (isPartOfGroup) {
    try {
      visibleGroupPolls = pollsVisibleTo(await getPollRepository().listGroupPolls(groupId), { isOrganizer, accountId: accountId ?? null });
    } catch (error) {
      console.error("Failed to load group court polls:", error);
      visibleGroupPolls = [];
    }
  }
  const activeGroupPolls = selectActiveOrUpcomingPolls(visibleGroupPolls);
  let completedChallengeIds: string[] = [];
  let trainingLastResults: ReturnType<typeof toLastResultRecord> = {};
  if (currentTrainingPlan && (accountId || viewerPlayerId)) {
    const [planResults, latestResults] = await Promise.all([
      repository.listTrainingResultsForPlan(currentTrainingPlan.plan.id),
      repository.getPlayerLatestTrainingResults(accountId ?? undefined, accountId ? undefined : viewerPlayerId ?? undefined),
    ]);
    trainingLastResults = toLastResultRecord(latestResults);
    completedChallengeIds = planResults
      .filter((r) => (accountId && r.accountId === accountId) || (viewerPlayerId && r.loggedByPlayerId === viewerPlayerId))
      .map((r) => r.challengeId);
  }

  let currentRoundMatches: readonly GameFields[] = [];
  let currentMatchPlayers: readonly DashboardMatchPlayer[] = [];
  if (activeSession?.type === "open_play") {
    // Open play games belong to the session, not a round (#230).
    const games = await repository.listSessionGames(activeSession.id);
    currentRoundMatches = games.map((g) => g.game).filter((m) => m.status !== "cancelled");
    currentMatchPlayers = games.flatMap((g) => g.matchPlayers);
  } else if (activeSession) {
    const startedRounds = await repository.listStartedRounds(activeSession.id);
    const latestStarted = startedRounds.at(-1);
    if (latestStarted && latestStarted.round.status === "started") {
      currentRoundMatches = latestStarted.matches.filter((m) => m.status !== "cancelled");
      currentMatchPlayers = latestStarted.matchPlayers;
    }
  }

  const viewerLiveSessionWarning = liveSessionWarning(
    Boolean(activeSession),
    viewerCourtNumber(currentRoundMatches, currentMatchPlayers, viewerPlayerId),
  );

  const pastSessionsData = await Promise.all(
    pastSessions.map(async (s) => {
      // Open play games belong to the session (#230); the list shows them as one group.
      const startedRounds = s.type === "open_play"
        ? openPlayGamesAsOneGroup(s, await repository.listSessionGames(s.id))
        : await repository.listStartedRounds(s.id);
      return summarizePastSession(s, startedRounds, playerNameMap);
    }),
  );
  const recentSummary = showRecentSummaryLink && latestCompletedSession
    ? pastSessionsData.find((s) => s.id === latestCompletedSession.id) ?? null
    : null;

  return {
    group,
    players,
    organizers,
    tournaments,
    playerNameMap,
    accountId,
    isHost,
    isAccountOrganizer,
    isOrganizer,
    isGuestMember,
    isMember,
    isPartOfGroup,
    canStartOpenPlay,
    viewerPlayerId,
    activeSession,
    latestCompletedSession,
    recentSummary,
    currentTrainingPlan,
    visibleGroupPolls,
    activeGroupPolls,
    completedChallengeIds,
    trainingLastResults,
    currentRoundMatches,
    currentMatchPlayers,
    viewerLiveSessionWarning,
    pastSessionsData,
  };
}
