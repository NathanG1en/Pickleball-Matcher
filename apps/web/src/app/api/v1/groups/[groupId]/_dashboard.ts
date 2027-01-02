import { defaultDependencies, getActionRepository } from "@/app/actions/action-context";
import { summarizeSessionRounds } from "@relly/core/domain/session-summary";
import { can, type GroupAccess } from "@/lib/auth/group-access";
import { evaluateGroupPermissions } from "@/lib/auth/group-permissions";
import type { GameFields, GroupRecord, SessionRecord } from "@/lib/domain/types";
import { getWeekNumberFromDate } from "@/lib/domain/training-calculator";
import { toLastResultRecord } from "@/lib/domain/training-history";
import {
  endedWithinHours,
  latestCompletedSession,
  liveSessionWarning,
  openPlayGamesAsOneGroup,
  summarizePastSession,
  teamNames,
  viewerCourtNumber,
  type DashboardMatchPlayer,
} from "@/lib/groups/dashboard-view";
import { getFirstServingTeam } from "@/lib/rounds/first-serve";
import { viewOpenPlaySession } from "@/lib/sessions/open-play-auto-close";
import { serializeRoster } from "../_roster";

type PlayerNames = Readonly<Record<string, string>>;

/** Sessions with an open play that has sat idle too long shown as closed; viewing never writes (#231). */
async function viewedSessions(groupId: string): Promise<readonly SessionRecord[]> {
  const repository = getActionRepository();
  const sessions = await repository.listSessions(groupId);
  const openPlay = sessions.find((s) => s.status === "active" && s.type === "open_play");
  if (!openPlay) return sessions;
  const viewed = viewOpenPlaySession(openPlay, await repository.listOpenPlaySyncGames(openPlay.id), defaultDependencies.now());
  return sessions.map((s) => (s.id === viewed.id ? viewed : s));
}

async function currentGames(session: SessionRecord): Promise<{ matches: readonly GameFields[]; matchPlayers: readonly DashboardMatchPlayer[] }> {
  const repository = getActionRepository();
  if (session.type === "open_play") {
    const games = await repository.listSessionGames(session.id);
    return { matches: games.map((g) => g.game), matchPlayers: games.flatMap((g) => g.matchPlayers) };
  }
  const latest = (await repository.listStartedRounds(session.id)).at(-1);
  return latest?.round.status === "started" ? latest : { matches: [], matchPlayers: [] };
}

/** The running session: its current matchups, or open play's latest finished game. */
async function activeSessionView(session: SessionRecord, playerNames: PlayerNames, viewerPlayerId: string | null) {
  const { matches, matchPlayers } = await currentGames(session);
  const shown = matches.filter((m) => m.status !== "cancelled");
  const isOpenPlay = session.type === "open_play";
  const games = shown.map((match) => ({
    id: match.id,
    courtNumber: match.courtNumber,
    status: match.status,
    team1Names: teamNames(matchPlayers, match.id, 1, playerNames),
    team2Names: teamNames(matchPlayers, match.id, 2, playerNames),
    team1Score: match.team1Score,
    team2Score: match.team2Score,
    firstServingTeam: !isOpenPlay && match.status !== "completed" ? getFirstServingTeam(match.id) : null,
    isViewerMatch: matchPlayers.some((mp) => mp.matchId === match.id && mp.playerId === viewerPlayerId),
  }));
  return {
    warning: liveSessionWarning(true, viewerCourtNumber(shown, matchPlayers, viewerPlayerId)),
    session: {
      id: session.id,
      name: session.name ?? null,
      type: session.type ?? "structured",
      courtCount: session.courtCount,
      currentRoundNumber: session.currentRoundNumber,
      startedAt: session.startedAt.toISOString(),
      gamesInProgress: isOpenPlay ? 0 : shown.filter((m) => m.status === "pending").length,
      games: isOpenPlay
        ? games.filter((g) => g.status === "completed").slice(-1)
        : games.sort((a, b) => Number(b.isViewerMatch) - Number(a.isViewerMatch) || a.courtNumber - b.courtNumber),
    },
  };
}

async function pastSessionView(session: SessionRecord, playerNames: PlayerNames) {
  const repository = getActionRepository();
  const rounds =
    session.type === "open_play"
      ? openPlayGamesAsOneGroup(session, await repository.listSessionGames(session.id))
      : await repository.listStartedRounds(session.id);
  const summary = summarizePastSession(session, rounds, playerNames);
  return {
    id: session.id,
    name: session.name ?? null,
    type: session.type ?? "structured",
    status: session.status,
    courtCount: session.courtCount,
    currentRoundNumber: session.currentRoundNumber,
    startedAt: summary.startedAt,
    endedAt: summary.endedAt,
    totalGames: summary.totalGames,
    ...summarizeSessionRounds(summary.rounds),
  };
}

/** This week's group plan, with the drills this player finished and their last results. */
async function weeklyPlanView(groupId: string, accountId: string | null) {
  const repository = getActionRepository();
  const { year, weekNumber } = getWeekNumberFromDate();
  const current = await repository.getWeeklyTrainingPlan(groupId, year, weekNumber);
  if (!current) return null;
  const [planResults, latestResults] = accountId
    ? await Promise.all([
        repository.listTrainingResultsForPlan(current.plan.id),
        repository.getPlayerLatestTrainingResults(accountId, undefined),
      ])
    : [[], new Map()];
  return {
    plan: current.plan,
    items: current.items,
    completedChallengeIds: planResults.filter((r) => r.accountId === accountId).map((r) => r.challengeId),
    lastResults: toLastResultRecord(latestResults),
  };
}

/**
 * Everything the mobile group screen shows, for one viewer. Someone outside a public group
 * sees its name, roster and leaderboard; sessions and training are for members.
 */
export async function loadMobileDashboard(access: GroupAccess, group: GroupRecord) {
  const repository = getActionRepository();
  const { accountId, groupId } = access;
  const [isHost, isOrganizer, isMember, canStartOpenPlay, actingPlayer] = await Promise.all([
    access.isHost(),
    access.isOrganizer(),
    access.isMember(),
    can(access, "start_open_play"),
    access.actingPlayer(),
  ]);
  const isPartOfGroup = isOrganizer || isMember;
  const [players, organizers, sessions] = await Promise.all([
    repository.listPlayers(groupId, { withGuestShareTokens: isOrganizer }),
    repository.listGroupOrganizers(groupId),
    isPartOfGroup ? viewedSessions(groupId) : Promise.resolve([]),
  ]);
  const playerNames = Object.fromEntries(players.map((p) => [p.id, p.name]));
  const active = sessions.find((s) => s.status === "active") ?? null;
  const [activeView, pastSessions, weeklyPlan] = await Promise.all([
    active ? activeSessionView(active, playerNames, actingPlayer?.id ?? null) : null,
    Promise.all(sessions.filter((s) => s.id !== active?.id).map((s) => pastSessionView(s, playerNames))),
    isPartOfGroup ? weeklyPlanView(groupId, accountId) : null,
  ]);
  const latest = latestCompletedSession(sessions);
  const showRecent = !active && endedWithinHours(latest?.endedAt ?? null, 12, defaultDependencies.now().getTime());
  const settings = evaluateGroupPermissions({ isHost, isOrganizer, permissions: group.organizerPermissions });

  return {
    group: { id: group.id, name: group.name, isPublic: group.isPublic === true, createdAt: group.createdAt.toISOString() },
    viewer: { accountId, playerId: actingPlayer?.id ?? null, isPartOfGroup },
    permissions: {
      isHost,
      canOrganize: isOrganizer,
      canManageRoster: isOrganizer,
      canStartSession: isOrganizer || canStartOpenPlay.allowed,
    },
    settings: isOrganizer
      ? {
          canEditName: settings.canEditGroupName,
          canEditPrivacy: settings.canEditGroupPrivacy,
          canManageOrganizers: settings.canManageOrganizers,
          canManageMemberPermissions: settings.canManageMemberPermissions,
          canDelete: settings.canDeleteGroup,
          permissions: settings.organizerPermissions,
        }
      : null,
    liveSessionWarning: activeView?.warning ?? null,
    activeSession: activeView?.session ?? null,
    roster: serializeRoster(players, organizers, { accountId, isMember: isPartOfGroup, isOrganizer }),
    recentSessionId: showRecent ? latest?.id ?? null : null,
    recentSessions: pastSessions,
    weeklyPlan,
  };
}
