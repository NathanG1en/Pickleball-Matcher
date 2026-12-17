import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";

import {
  defaultDependencies,
  getActionRepository,
  getActiveOrganizerSession,
  getActivePlayerAccountId,
} from "@/app/actions/action-context";
import { Badge } from "@/components/ui/badge";
import { ClientDate } from "@/components/ui/client-date-time";
import { RecentGroupTracker } from "@/components/groups/recent-group-tracker";
import { HomeScreenTip } from "@/components/groups/home-screen-tip";
import { GroupOrganizersPanel } from "@/components/groups/group-organizers-panel";
import { GroupOptionsMenu } from "@/components/groups/group-options-menu";
import { ShareGroupButton } from "@/components/groups/share-group-modal";
import { GroupJoinCard } from "@/components/groups/group-join-card";
import { PastSessionsList } from "@/components/groups/past-sessions-list";
import { EndSessionNowButton } from "@/components/groups/end-session-now-button";
import { GroupTournamentsList } from "@/components/tournaments/group-tournaments-list";
import { WeeklyTrainingCard } from "@/components/training/weekly-training-card";
import { ChevronLeftIcon } from "@/components/ui/icons";
import { StartOpenPlayButton, StartSessionModal } from "@/components/groups/start-session-modal";
import { parseGroupOrganizerPermissions } from "@/lib/auth/group-permissions";
import { autoCloseOpenPlaySessionIfInactive } from "@/lib/sessions/open-play-auto-close";
import { GroupTabs } from "@/components/groups/group-tabs";
import { GroupLeaderboard } from "@/components/groups/group-leaderboard";
import { PlayerPreviewProvider } from "@/components/groups/player-preview-provider";
import { RecentSessionSummaryStrip } from "@/components/groups/recent-session-summary-strip";
import { GroupHeaderTitle } from "@/components/groups/group-header-title";
import { getGuestPlayerIdForGroup } from "@/lib/auth/guest-session";
import type { MatchRecord } from "@/lib/domain/types";
import { getWeekNumberFromDate } from "@/lib/domain/training-calculator";
import { toLastResultRecord } from "@/lib/domain/training-history";

/** Request-time check used to surface a session summary shortly after it ends. */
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
    tab === "leaderboard" ? "leaderboard" : tab === "activity" ? "activity" : "roster";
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
    const autoCloseResult = await autoCloseOpenPlaySessionIfInactive(
      repository,
      initialActiveOpenPlay,
      defaultDependencies.now(),
    );
    if (autoCloseResult.closed) {
      sessions = sessions.map((s) =>
        s.id === autoCloseResult.session.id ? autoCloseResult.session : s,
      );
    }
  }
  let players = initialPlayers;
  const [accountId, guestPlayerId] = await Promise.all([
    getActivePlayerAccountId(),
    getGuestPlayerIdForGroup(groupId),
  ]);
  const isAccountOrganizer = Boolean(accountId && await repository.isGroupOrganizer(groupId, accountId));
  const organizerSession = await getActiveOrganizerSession();
  const isSessionOrganizer = Boolean(organizerSession && organizerSession.groupId === groupId);
  const isOrganizer = isAccountOrganizer || isSessionOrganizer;
  const isHost = Boolean(accountId && group.ownerAccountId === accountId);
  if (isHost && accountId && !players.some((player) => player.accountId === accountId)) {
    await repository.addPlayerToGroup(accountId, groupId);
    players = await repository.listPlayers(groupId);
  }

  const isGuestMember = Boolean(guestPlayerId && players.some((p) => p.id === guestPlayerId && p.active));
  const isMember = Boolean(accountId && players.some((player) => player.accountId === accountId && player.active)) || isGuestMember;
  const isPartOfGroup = isOrganizer || isMember;
  const groupPermissions = parseGroupOrganizerPermissions(group.organizerPermissions);
  const canStartOpenPlay =
    isOrganizer || isHost || Boolean(isMember && accountId && groupPermissions.members_start_open_play);
  const viewerPlayerId = accountId
    ? players.find((player) => player.accountId === accountId && player.active)?.id ?? null
    : isGuestMember
      ? guestPlayerId
      : null;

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

  let currentRoundMatches: readonly MatchRecord[] = [];
  let currentMatchPlayers: readonly { matchId: string; playerId: string; team: 1 | 2 }[] = [];
  if (activeSession) {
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
      const startedRounds = await repository.listStartedRounds(s.id);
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
    <main className="min-h-screen p-4 sm:p-6 lg:p-8 max-w-xl md:max-w-2xl lg:max-w-[1200px] mx-auto space-y-4 sm:space-y-6 pb-24 text-black min-w-0 w-full">
      <RecentGroupTracker groupId={groupId} groupName={group.name} isPartOfGroup={isPartOfGroup} />

      {/* Top App Bar */}
      <div className="flex items-center justify-between gap-3 min-w-0 w-full">
        <Link
          href="/players/groups"
          aria-label="Back to find groups"
          title="Back to find groups"
          className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white border-2 border-black text-black shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5 transition-transform"
        >
          <ChevronLeftIcon className="w-5 h-5" />
        </Link>
        <div className="flex items-center gap-2">
          <ShareGroupButton groupId={groupId} groupName={group.name} />
          {isOrganizer || (isMember && accountId && !isHost) ? (
            <GroupOptionsMenu
              groupId={groupId}
              groupName={group.name}
              isPublic={group.isPublic === true}
              isHost={isHost}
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
          <header className="bg-white border-[3px] border-black rounded-2xl p-5 sm:p-6 min-w-0 max-w-full overflow-hidden space-y-4">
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
      ) : activeSession ? (
        <section
          data-testid="active-session-card"
          className="relative bg-[#FFFDF7] border-[3px] border-black rounded-2xl p-5 sm:p-6 space-y-4 cursor-pointer hover:-translate-x-0.5 hover:-translate-y-0.5 transition-all"
        >
          <Link
            href={`/g/${groupId}/sessions/${activeSession.id}`}
            data-testid="active-session-overlay-link"
            className="absolute inset-0 z-10 rounded-2xl"
            aria-label={
              activeSession.type === "open_play"
                ? (isOrganizer ? "Manage Open Play" : "View Open Play")
                : (isOrganizer ? "Resume Session" : "View Live Session")
            }
          />
          {activeSession.type === "open_play" ? (
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-black bg-neutral-100 px-2.5 py-0.5 text-xs font-bold text-black">
                  <span className="h-2 w-2 rounded-full bg-[#65a30d]" />
                  Open Play
                </span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black mb-1">
                Open Play In Progress
              </h2>
              <p className="text-sm font-bold text-neutral-600">
                {activeSession.name || (
                  <ClientDate
                    date={activeSession.startedAt}
                    options={{
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    }}
                  />
                )}
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full bg-[#C8F82B] border border-[#111111] shrink-0"
                  aria-hidden="true"
                />
                <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black leading-none">
                  {activeSession.name || "Session In Progress"}
                </h2>
              </div>
              <p className="text-xs sm:text-sm font-bold text-neutral-600">
                <ClientDate
                  date={activeSession.startedAt}
                  prefix="Started "
                  options={{
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  }}
                />
                {" · "}
                {activeSession.courtCount} court{activeSession.courtCount > 1 ? "s" : ""}
                {activeSession.currentRoundNumber > 0 ? ` · Round ${activeSession.currentRoundNumber}` : ""}
              </p>
            </div>
          )}

          {activeSession.type === "open_play" ? (
            (() => {
              const recentGames = currentRoundMatches
                .filter((m) => m.status === "completed")
                .slice()
                .reverse()
                .slice(0, 5);
              if (recentGames.length === 0) return null;
              return (
                <div className="relative z-20 space-y-2 pt-2 border-t-2 border-neutral-200">
                  <h3 className="text-xs font-black uppercase tracking-wider text-neutral-600">Recent Games</h3>
                  <div data-testid="open-play-recent-games" className="max-h-[136px] overflow-y-auto lg:max-h-72 space-y-2 pr-1">
                    {recentGames.map((m) => {
                      const t1 = currentMatchPlayers
                        .filter((mp) => mp.matchId === m.id && mp.team === 1)
                        .map((mp) => playerNameMap[mp.playerId] ?? mp.playerId);
                      const t2 = currentMatchPlayers
                        .filter((mp) => mp.matchId === m.id && mp.team === 2)
                        .map((mp) => playerNameMap[mp.playerId] ?? mp.playerId);
                      return (
                        <div key={m.id} className="p-3 bg-white rounded-xl text-xs flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1 font-bold text-neutral-800 text-xs flex flex-wrap items-center gap-x-1.5 gap-y-0.5 leading-snug">
                            <span className="break-words">{t1.join(" & ")}</span>
                            <span className="inline-flex items-center gap-1.5 break-words">
                              <span className="text-xs font-bold text-neutral-600 shrink-0">vs</span>
                              <span>{t2.join(" & ")}</span>
                            </span>
                          </div>
                          <Badge variant="success" className="shrink-0 whitespace-nowrap font-mono font-bold">
                            {m.team1Score} – {m.team2Score}
                          </Badge>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()
          ) : (
            currentRoundMatches.length > 0 && (
              <div className="relative z-20 space-y-2 pt-2 border-t-2 border-neutral-200">
                <h3 className="text-xs font-black uppercase tracking-wider text-neutral-600">Current Matchups</h3>
                <div data-testid="current-matchups" className="space-y-2">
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
                    return (
                      <div
                        key={m.id}
                        data-viewer-match={isViewerMatch ? "true" : undefined}
                        className={`p-3 rounded-xl text-xs flex items-center justify-between gap-2 bg-white ${isViewerMatch ? "ring-2 ring-black" : ""}`}
                      >
                        <div>
                          <span className="font-black text-black flex items-center gap-2">
                            Court {m.courtNumber}
                            {isViewerMatch && (
                              <span className="rounded-md border-2 border-black bg-[#ccff00] px-1.5 py-0.5 text-xs font-bold text-black">You&apos;re here</span>
                            )}
                          </span>
                          <span className="font-bold text-neutral-800">{t1.join(" & ")} vs {t2.join(" & ")}</span>
                        </div>
                        {m.status === "completed" && (
                          <Badge variant="success" className="shrink-0 whitespace-nowrap font-mono font-bold">
                            {m.team1Score} – {m.team2Score}
                          </Badge>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )
          )}

          {isOrganizer ? (
            <div className="grid grid-cols-4 gap-3 items-stretch relative z-20">
              <div className="col-span-1">
                <EndSessionNowButton
                  groupId={groupId}
                  sessionId={activeSession.id}
                  sessionType={activeSession.type}
                  sessionVersion={activeSession.version}
                  gamesInProgress={currentRoundMatches.filter((m) => m.status === "pending").length}
                />
              </div>
              <Link
                href={`/g/${groupId}/sessions/${activeSession.id}`}
                className="col-span-3 flex items-center justify-center text-center py-3.5 px-4 rounded-xl bg-[#ccff00] hover:bg-[#b8eb00] text-black border-2 border-black text-base sm:text-lg font-bold shadow-[4px_4px_0px_0px_rgba(0,0,0,0.3)] transition-transform active:translate-x-0.5 active:translate-y-0.5"
              >
                <span>
                  {activeSession.type === "open_play"
                    ? "Manage Open Play →"
                    : "Resume Session →"}
                </span>
              </Link>
            </div>
          ) : (
            <div className="relative z-20">
              <Link
                href={`/g/${groupId}/sessions/${activeSession.id}`}
                className="block text-center w-full py-3.5 px-4 rounded-xl bg-[#ccff00] hover:bg-[#b8eb00] text-black border-2 border-black text-lg font-bold shadow-[4px_4px_0px_0px_rgba(0,0,0,0.3)] transition-transform active:translate-x-0.5 active:translate-y-0.5"
              >
                <span>
                  {activeSession.type === "open_play"
                    ? "View Open Play →"
                    : "View Live Session →"}
                </span>
              </Link>
            </div>
          )}
        </section>
      ) : isOrganizer ? (
        <StartSessionModal groupId={groupId} />
      ) : canStartOpenPlay ? (
        <StartOpenPlayButton groupId={groupId} />
      ) : (
        <section className="bg-[#FFFDF7] border-[3px] border-black rounded-2xl p-5 sm:p-6">
          <h2 className="font-display text-xl font-black uppercase text-black mb-1">No Active Session</h2>
          <p className="text-sm font-bold text-neutral-700">
            There are no games in progress right now. Live matchups will appear here when an organizer starts a session.
          </p>
        </section>
      )}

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
                <section className="bg-[#FFFDF7] border-[3px] border-black rounded-2xl p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <h2 className="font-display text-xl font-black uppercase text-black">Tournaments</h2>
                    {isOrganizer && (
                      <Link
                        href={`/g/${groupId}/tournaments/new`}
                        className="inline-flex items-center justify-center text-center leading-tight px-3 py-1.5 rounded-xl bg-[#ccff00] hover:bg-[#b8eb00] text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all"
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
                <section className="bg-white border-[3px] border-black rounded-2xl p-4 sm:p-5">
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
