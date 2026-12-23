import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";

import {
  defaultDependencies,
  getActionRepository,
  getActivePlayerAccountId,
} from "@/app/actions/action-context";
import { can, getGroupAccess } from "@/app/actions/group-access";
import { RecentGroupTracker } from "@/components/groups/recent-group-tracker";
import { HomeScreenTip } from "@/components/groups/home-screen-tip";
import { GroupOrganizersPanel } from "@/components/groups/group-organizers-panel";
import { GroupOptionsMenu } from "@/components/groups/group-options-menu";
import { ShareGroupButton } from "@/components/groups/share-group-modal";
import { GroupJoinCard } from "@/components/groups/group-join-card";
import { PastSessionsList } from "@/components/groups/past-sessions-list";
import { EndSessionNowButton } from "@/components/groups/end-session-now-button";
import { GroupTournamentsList } from "@/components/tournaments/group-tournaments-list";
import { GroupPollsCard } from "@/components/polls/group-polls-card";
import { GroupActivePollBanner } from "@/components/polls/group-active-poll-banner";
import { NewPollTrigger } from "@/components/polls/new-poll-trigger";
import { WeeklyTrainingCard } from "@/components/training/weekly-training-card";
import { getPollRepository } from "@/lib/polls/context";
import { selectActiveOrUpcomingPolls } from "@/lib/polls/active";
import type { CourtPollDetails } from "@/lib/polls/types";
import { BackButton } from "@/components/ui/back-button";
import { StartOpenPlayButton, StartSessionModal } from "@/components/groups/start-session-modal";
import { viewOpenPlaySession } from "@/lib/sessions/open-play-auto-close";
import { getFirstServingTeam } from "@/lib/rounds/first-serve";
import { GroupTabs } from "@/components/groups/group-tabs";
import { GroupLeaderboard } from "@/components/groups/group-leaderboard";
import { PlayerPreviewProvider } from "@/components/groups/player-preview-provider";
import { RecentSessionSummaryStrip } from "@/components/groups/recent-session-summary-strip";
import { GroupHeaderTitle } from "@/components/groups/group-header-title";
import type { GameFields, SessionGame, SessionRecord } from "@/lib/domain/types";
import { getWeekNumberFromDate } from "@/lib/domain/training-calculator";
import { toLastResultRecord } from "@/lib/domain/training-history";

/** Request-time check used to surface a session summary shortly after it ends. */
/**
 * An open play session's games as the single group the past sessions list shows (#230).
 * Open play has no rounds; this is only the list's grouping.
 */
function openPlayGamesAsOneGroup(session: SessionRecord, games: readonly SessionGame[]) {
  return [{
    round: {
      id: session.id,
      roundNumber: 1,
      status: session.status === "completed" ? "completed" as const : "started" as const,
      startedAt: session.startedAt,
      completedAt: session.endedAt,
    },
    matches: games.map((g) => g.game),
    matchPlayers: games.flatMap((g) => g.matchPlayers),
    sits: [] as readonly { readonly playerId: string }[],
  }];
}

function endedWithinHours(endedAt: Date | null, hours: number): boolean {
  return endedAt !== null && Date.now() - endedAt.getTime() < hours * 60 * 60 * 1000;
}

export default async function GroupDashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ groupId: string }>;
  searchParams?: Promise<{ tab?: string }>;
}) {
  const [{ groupId }, resolvedSearchParams] = await Promise.all([
    params,
    searchParams ?? Promise.resolve<{ tab?: string }>({}),
  ]);
  const tab = resolvedSearchParams.tab;
  const defaultTab =
    tab === "leaderboard"
      ? "leaderboard"
      : tab === "polls"
        ? "polls"
        : tab === "activity"
          ? "activity"
          : "roster";
  const repository = getActionRepository();
  const group = await repository.getGroup(groupId);
  if (!group) {
    redirect("/setup");
  }

  const [initialPlayers, rawSessions, tournaments] = await Promise.all([
    repository.listPlayers(groupId),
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
    players = await repository.listPlayers(groupId);
  }

  // Who the viewer is to this group, decided by the group policy (#226).
  const access = await getGroupAccess(groupId, { group, roster: players, accountId });
  const isAccountOrganizer = await access.isOrganizer();
  const isOrganizer = isAccountOrganizer;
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
  const latestCompletedSession = sessions.filter(s => s.status === "completed")
    .sort((a, b) => (b.endedAt ?? b.startedAt).getTime() - (a.endedAt ?? a.startedAt).getTime())[0];

  // Right after a session ends, the dashboard points straight at its summary.
  const showRecentSummaryLink = !activeSession && endedWithinHours(latestCompletedSession?.endedAt ?? null, 12);

  const { year: currentYear, weekNumber: currentWeekNumber } = getWeekNumberFromDate();

  const currentTrainingPlan = await repository.getWeeklyTrainingPlan(groupId, currentYear, currentWeekNumber);
  let visibleGroupPolls: readonly CourtPollDetails[] = [];
  if (isPartOfGroup) {
    try {
      const allGroupPolls = await getPollRepository().listGroupPolls(groupId);
      visibleGroupPolls = allGroupPolls.filter((item) => {
        if (isOrganizer) return true;
        if (item.poll.status === "draft") {
          return Boolean(accountId && item.poll.createdByAccountId === accountId);
        }
        return Boolean(accountId && item.audience.some((m) => m.accountId === accountId));
      });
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
  let currentMatchPlayers: readonly { matchId: string; playerId: string; team: 1 | 2 }[] = [];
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

  const viewerCourt = viewerPlayerId
    ? currentRoundMatches.find((m) => currentMatchPlayers.some((mp) => mp.matchId === m.id && mp.playerId === viewerPlayerId))?.courtNumber
    : undefined;
  const viewerLiveSessionWarning = activeSession
    ? viewerCourt !== undefined
      ? `A session is running and you're playing on Court ${viewerCourt} right now.`
      : "A session is running right now."
    : null;

  const pastSessionsData = await Promise.all(
    pastSessions.map(async (s) => {
      // Open play games belong to the session (#230); the list shows them as one group.
      const startedRounds = s.type === "open_play"
        ? openPlayGamesAsOneGroup(s, await repository.listSessionGames(s.id))
        : await repository.listStartedRounds(s.id);
      let totalGames = 0;
      const rounds = startedRounds.map((sr) => {
        const roundMatches = sr.matches
          .filter((m) => m.status !== "cancelled")
          .map((m) => {
          const t1Players = sr.matchPlayers.filter((mp) => mp.matchId === m.id && mp.team === 1);
          const t2Players = sr.matchPlayers.filter((mp) => mp.matchId === m.id && mp.team === 2);
          const t1 = t1Players.map((mp) => playerNameMap[mp.playerId] ?? mp.playerId);
          const t2 = t2Players.map((mp) => playerNameMap[mp.playerId] ?? mp.playerId);
          return {
            id: m.id,
            courtNumber: m.courtNumber,
            team1Names: t1,
            team2Names: t2,
            team1PlayerIds: t1Players.map((mp) => mp.playerId),
            team2PlayerIds: t2Players.map((mp) => mp.playerId),
            team1Score: m.team1Score,
            team2Score: m.team2Score,
            status: m.status,
            completedAt: m.completedAt ? m.completedAt.toISOString() : null,
          };
        });
        totalGames += roundMatches.length;

        const sittingNames = sr.sits.map((sit) => playerNameMap[sit.playerId] ?? sit.playerId);
        const sittingPlayerIds = sr.sits.map((sit) => sit.playerId);

        return {
          id: sr.round.id,
          roundNumber: sr.round.roundNumber,
          status: sr.round.status,
          startedAt: sr.round.startedAt ? sr.round.startedAt.toISOString() : null,
          completedAt: sr.round.completedAt ? sr.round.completedAt.toISOString() : null,
          matches: roundMatches,
          sittingNames,
          sittingPlayerIds,
        };
      });

      return {
        id: s.id,
        courtCount: s.courtCount,
        currentRoundNumber: s.currentRoundNumber,
        status: s.status,
        startedAt: s.startedAt.toISOString(),
        endedAt: s.endedAt ? s.endedAt.toISOString() : null,
        rounds,
        totalGames,
        type: s.type ?? "regular",
        name: s.name ?? null,
      };
    }),
  );

  return (
    <main className="min-h-dvh p-4 sm:p-6 lg:p-8 max-w-xl md:max-w-2xl lg:max-w-[1200px] mx-auto space-y-4 sm:space-y-6 pb-24 text-black min-w-0 w-full">
      <RecentGroupTracker groupId={groupId} groupName={group.name} isPartOfGroup={isPartOfGroup} />

      {/* Top App Bar */}
      <div className="flex items-center justify-between gap-3 min-w-0 w-full">
        <BackButton
          href="/players/groups"
          label="Groups"
          ariaLabel="Back to find groups"
          title="Back to find groups"
        />
        <div className="flex items-center gap-2">
          <ShareGroupButton groupId={groupId} groupName={group.name} />
          {isOrganizer || (isMember && accountId && !isHost) || (isGuestMember && !accountId && !isOrganizer) ? (
            <GroupOptionsMenu
              groupId={groupId}
              groupName={group.name}
              isPublic={group.isPublic === true}
              isHost={isHost}
              isGuest={isGuestMember && !accountId && !isOrganizer}
              isAccountOrganizer={isAccountOrganizer}
              isOrganizer={isOrganizer}
              organizerPermissions={group.organizerPermissions}
              players={players}
              organizers={organizers}
              liveSessionWarning={viewerLiveSessionWarning}
            />
          ) : null}
        </div>
      </div>

      {/* Responsive 2-Column Desktop Grid */}
      <div className="space-y-4 sm:space-y-6 lg:grid lg:grid-cols-[360px_minmax(0,1fr)] lg:gap-6 lg:items-start lg:space-y-0">
        {/* Left Sticky Column on Desktop */}
        <div className="space-y-4 lg:sticky lg:top-6 min-w-0">
          {/* Group Header */}
          <header className="bg-surface border-2 border-black rounded-2xl p-5 sm:p-6 min-w-0 max-w-full overflow-hidden space-y-4">
        <GroupHeaderTitle
          groupId={groupId}
          latestCompletedSessionId={!activeSession && isOrganizer && latestCompletedSession ? latestCompletedSession.id : null}
          groupName={group.name}
          isPublic={group.isPublic === true}
          playerCount={players.length}
        />

        {showRecentSummaryLink && latestCompletedSession && (() => {
          const latestSummaryData = pastSessionsData.find((s) => s.id === latestCompletedSession.id);
          if (!latestSummaryData) return null;
          return (
            <RecentSessionSummaryStrip
              groupId={groupId}
              session={latestSummaryData}
            />
          );
        })()}
      </header>

      {/* Primary Action / Active Session */}
      {!isPartOfGroup ? (
        <GroupJoinCard
          groupId={groupId}
          groupName={group.name}
          isSignedIn={Boolean(accountId)}
        />
      ) : activeSession && activeSession.type === "open_play" ? (
        (() => {
          const latestGame = currentRoundMatches
            .filter((m) => m.status === "completed")
            .at(-1);
          const latestT1 = latestGame
            ? currentMatchPlayers
                .filter((mp) => mp.matchId === latestGame.id && mp.team === 1)
                .map((mp) => playerNameMap[mp.playerId] ?? mp.playerId)
            : [];
          const latestT2 = latestGame
            ? currentMatchPlayers
                .filter((mp) => mp.matchId === latestGame.id && mp.team === 2)
                .map((mp) => playerNameMap[mp.playerId] ?? mp.playerId)
            : [];

          return (
            <section
              data-testid="active-session-card"
              className="relative bg-accent-soft border-2 border-black rounded-2xl px-4 py-3.5 text-black shadow-[3px_3px_0px_0px_#000] cursor-pointer hover:-translate-x-0.5 hover:-translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity]"
            >
              <Link
                href={`/g/${groupId}/sessions/${activeSession.id}`}
                data-testid="active-session-overlay-link"
                className="absolute inset-0 z-10 rounded-2xl"
                aria-label="View Open Play"
              />
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="inline-block h-3 w-3 rounded-full bg-green-600 border-[1.5px] border-black ring-2 ring-green-600/30 motion-safe:animate-pulse shrink-0"
                    aria-hidden="true"
                  />
                  <h2 className="font-display text-lg sm:text-xl font-black uppercase tracking-tight text-black leading-none truncate">
                    {activeSession.name || "Open Play"}
                  </h2>
                </div>
                <ActiveSessionActions
                  groupId={groupId}
                  sessionId={activeSession.id}
                  sessionType={activeSession.type}
                  sessionVersion={activeSession.version}
                  isOrganizer={Boolean(isOrganizer)}
                />
              </div>
              {latestGame && (
                <div
                  data-testid="open-play-latest-game"
                  className="relative z-20 pointer-events-none mt-3 pt-2.5 border-t border-black/15 flex items-baseline justify-between gap-3 text-xs"
                >
                  <p className="min-w-0 flex-1 text-black leading-snug break-words">
                    <span className="font-semibold text-black/60 mr-1.5">Last:</span>
                    <span className="font-semibold text-black">
                      {latestT1.join(" & ")} <span className="font-medium text-black/50">vs</span> {latestT2.join(" & ")}
                    </span>
                  </p>
                  <span className="shrink-0 whitespace-nowrap font-mono font-black tabular-nums text-xs text-black">
                    {latestGame.team1Score}–{latestGame.team2Score}
                  </span>
                </div>
              )}
            </section>
          );
        })()
      ) : activeSession ? (
        <section
          data-testid="active-session-card"
          className="relative bg-accent-soft border-2 border-black rounded-2xl px-4 py-3.5 text-black shadow-[3px_3px_0px_0px_#000] cursor-pointer hover:-translate-x-0.5 hover:-translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity]"
        >
          <Link
            href={`/g/${groupId}/sessions/${activeSession.id}`}
            data-testid="active-session-overlay-link"
            className="absolute inset-0 z-10 rounded-2xl"
            aria-label="View Live Session"
          />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="inline-block h-3 w-3 rounded-full bg-green-600 border-[1.5px] border-black ring-2 ring-green-600/30 motion-safe:animate-pulse shrink-0"
                aria-hidden="true"
              />
              <h2 className="font-display text-lg sm:text-xl font-black uppercase tracking-tight text-black leading-none truncate">
                {activeSession.name || "Live Session"}
              </h2>
              {activeSession.currentRoundNumber > 0 && (
                <span className="text-xs font-bold text-black/60 whitespace-nowrap shrink-0">
                  · R{activeSession.currentRoundNumber}
                </span>
              )}
            </div>
            <ActiveSessionActions
              groupId={groupId}
              sessionId={activeSession.id}
              sessionType={activeSession.type}
              sessionVersion={activeSession.version}
              isOrganizer={Boolean(isOrganizer)}
              gamesInProgress={currentRoundMatches.filter((m) => m.status === "pending").length}
            />
          </div>

          {currentRoundMatches.length > 0 && (
            <div
              data-testid="current-matchups"
              className="relative z-20 pointer-events-none mt-3 pt-2.5 border-t border-black/15 space-y-1.5"
            >
              {[...currentRoundMatches]
                .sort((a, b) => {
                  const isViewerIn = (matchId: string) =>
                    Boolean(viewerPlayerId && currentMatchPlayers.some((mp) => mp.matchId === matchId && mp.playerId === viewerPlayerId));
                  return Number(isViewerIn(b.id)) - Number(isViewerIn(a.id)) || a.courtNumber - b.courtNumber;
                })
                .map((m) => {
                  const t1 = currentMatchPlayers
                    .filter((mp) => mp.matchId === m.id && mp.team === 1)
                    .map((mp) => playerNameMap[mp.playerId] ?? mp.playerId);
                  const t2 = currentMatchPlayers
                    .filter((mp) => mp.matchId === m.id && mp.team === 2)
                    .map((mp) => playerNameMap[mp.playerId] ?? mp.playerId);
                  const isViewerMatch = Boolean(
                    viewerPlayerId && currentMatchPlayers.some((mp) => mp.matchId === m.id && mp.playerId === viewerPlayerId),
                  );
                  const firstServingTeam =
                    m.status !== "completed" && m.status !== "cancelled"
                      ? getFirstServingTeam(m.id)
                      : null;
                  return (
                    <div
                      key={m.id}
                      data-viewer-match={isViewerMatch ? "true" : undefined}
                      className="flex items-baseline justify-between gap-3 text-xs"
                    >
                      <p className="min-w-0 flex-1 text-black leading-snug break-words">
                        <span className="font-semibold text-black/60 mr-1.5">Court {m.courtNumber}:</span>
                        {isViewerMatch && (
                          <span className="inline-block rounded bg-black px-1 py-0 text-[11px] font-bold text-accent-soft mr-1.5 align-baseline">
                            You&apos;re here
                          </span>
                        )}
                        <span
                          data-serving-first={firstServingTeam === 1 ? "true" : undefined}
                          className={
                            firstServingTeam === 1
                              ? "inline rounded bg-white/80 border border-black/20 px-1.5 py-0.5 font-black text-black"
                              : "font-semibold text-black"
                          }
                        >
                          {t1.join(" & ")}
                          {firstServingTeam === 1 && (
                            <span
                              data-testid={`court-${m.courtNumber}-team-1-server`}
                              className="ml-1 text-[10px] font-black uppercase tracking-wide text-black/65"
                            >
                              · Serves
                            </span>
                          )}
                        </span>
                        <span className="font-medium text-black/50 mx-1">vs</span>
                        <span
                          data-serving-first={firstServingTeam === 2 ? "true" : undefined}
                          className={
                            firstServingTeam === 2
                              ? "inline rounded bg-white/80 border border-black/20 px-1.5 py-0.5 font-black text-black"
                              : "font-semibold text-black"
                          }
                        >
                          {t2.join(" & ")}
                          {firstServingTeam === 2 && (
                            <span
                              data-testid={`court-${m.courtNumber}-team-2-server`}
                              className="ml-1 text-[10px] font-black uppercase tracking-wide text-black/65"
                            >
                              · Serves
                            </span>
                          )}
                        </span>
                      </p>
                      {m.status === "completed" && (
                        <span className="shrink-0 whitespace-nowrap font-mono font-black tabular-nums text-xs text-black">
                          {m.team1Score}–{m.team2Score}
                        </span>
                      )}
                    </div>
                  );
                })}
            </div>
          )}
        </section>
      ) : isOrganizer ? (
        <StartSessionModal groupId={groupId} />
      ) : canStartOpenPlay ? (
        <StartOpenPlayButton groupId={groupId} />
      ) : (
        <section className="bg-surface border-2 border-black rounded-2xl p-5 sm:p-6">
          <h2 className="font-display text-xl font-black uppercase text-black mb-1">No Active Session</h2>
          <p className="text-sm font-bold text-neutral-700">
            There are no games in progress right now. Live matchups will appear here when an organizer starts a session.
          </p>
        </section>
      )}

      {isPartOfGroup && activeGroupPolls.length > 0 ? (
        <GroupActivePollBanner
          groupId={groupId}
          polls={activeGroupPolls}
          viewerAccountId={accountId}
        />
      ) : isPartOfGroup && Boolean(accountId) ? (
        <NewPollTrigger groupId={groupId} isOrganizer={isOrganizer} variant="full" />
      ) : null}

        </div>

        {/* Right Main Column on Desktop */}
        <div className="min-w-0 space-y-4">
          {/* Main Content Tabs (Roster, Leaderboard, Activity) */}
          <PlayerPreviewProvider
        groupId={groupId}
        players={players}
        organizers={organizers}
        isHost={isHost}
        isOrganizer={isOrganizer}
        currentAccountId={accountId}
        isGroupMember={isPartOfGroup}
      >
        <GroupTabs
          playerCount={players.length}
          activePollCount={activeGroupPolls.length}
          defaultTab={defaultTab}
          rosterContent={
            <GroupOrganizersPanel
              groupId={groupId}
              groupName={group.name}
              players={players}
              organizers={organizers}
              isHost={isHost}
              isOrganizer={isOrganizer}
              currentAccountId={accountId}
              isGroupMember={isPartOfGroup}
            />
          }
          leaderboardContent={
            <GroupLeaderboard
              players={players}
              organizers={organizers}
              currentAccountId={accountId}
              isGroupMember={isPartOfGroup}
            />
          }
          pollsContent={
            isPartOfGroup ? (
              <GroupPollsCard
                groupId={groupId}
                groupName={group.name}
                polls={visibleGroupPolls}
                isOrganizer={isOrganizer}
                canCreatePoll={Boolean(accountId && isPartOfGroup)}
              />
            ) : undefined
          }
          activityContent={
            isPartOfGroup ? (
              <div className="space-y-6">
                <WeeklyTrainingCard
                  groupId={groupId}
                  isOrganizer={isOrganizer}
                  currentPlan={currentTrainingPlan}
                  completedChallengeIds={completedChallengeIds}
                  lastResults={trainingLastResults}
                />
                <section className="bg-surface border-2 border-black rounded-2xl p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <h2 className="font-display text-xl font-black uppercase text-black">Tournaments</h2>
                    {isOrganizer && (
                      <Link
                        href={`/g/${groupId}/tournaments/new`}
                        className="inline-flex items-center justify-center text-center leading-tight px-3 py-1.5 rounded-xl bg-accent hover:bg-accent-hover text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity]"
                      >
                        + Create Tournament
                      </Link>
                    )}
                  </div>
                  <GroupTournamentsList
                    groupId={groupId}
                    tournaments={tournaments}
                    isOrganizer={isOrganizer}
                  />
                </section>
                <section className="bg-surface border-2 border-black rounded-2xl p-4 sm:p-5">
                  <PastSessionsList
                    groupId={groupId}
                    title="Past Sessions"
                    sessions={pastSessionsData}
                    players={players}
                    isOrganizer={Boolean(isOrganizer || isHost)}
                  />
                </section>
              </div>
            ) : undefined
          }
        />
      </PlayerPreviewProvider>

          <HomeScreenTip />
        </div>
      </div>
    </main>
  );
}

function ActiveSessionActions({
  groupId,
  sessionId,
  sessionType,
  sessionVersion,
  isOrganizer,
  gamesInProgress,
}: {
  groupId: string;
  sessionId: string;
  sessionType?: "regular" | "open_play" | "standard" | "draft";
  sessionVersion: number;
  isOrganizer: boolean;
  gamesInProgress?: number;
}) {
  return (
    <div className="relative z-20 flex items-center gap-2 shrink-0">
      {isOrganizer && (
        <EndSessionNowButton
          groupId={groupId}
          sessionId={sessionId}
          sessionType={sessionType}
          sessionVersion={sessionVersion}
          gamesInProgress={gamesInProgress}
          compact
        />
      )}
      <Link
        href={`/g/${groupId}/sessions/${sessionId}`}
        className="inline-flex items-center justify-center shrink-0 h-9 px-3.5 rounded-xl bg-black hover:bg-neutral-900 text-white text-sm font-bold active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] whitespace-nowrap"
      >
        View →
      </Link>
    </div>
  );
}
