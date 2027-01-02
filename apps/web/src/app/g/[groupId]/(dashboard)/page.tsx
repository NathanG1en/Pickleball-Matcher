import React from "react";
import Link from "next/link";

import { RecentGroupTracker } from "@/components/groups/recent-group-tracker";
import { HomeScreenTip } from "@/components/groups/home-screen-tip";
import { GroupOrganizersPanel } from "@/components/groups/group-organizers-panel";
import { GroupOptionsMenu } from "@/components/groups/group-options-menu";
import { ShareGroupButton } from "@/components/groups/share-group-modal";
import { GroupJoinCard } from "@/components/groups/group-join-card";
import { PastSessionsList } from "@/components/groups/past-sessions-list";
import { ActiveSessionCard } from "@/components/groups/active-session-card";
import { GroupTournamentsList } from "@/components/tournaments/group-tournaments-list";
import { GroupPollsCard } from "@/components/polls/group-polls-card";
import { GroupActivePollBanner } from "@/components/polls/group-active-poll-banner";
import { NewPollTrigger } from "@/components/polls/new-poll-trigger";
import { WeeklyTrainingCard } from "@/components/training/weekly-training-card";
import { BackButton } from "@/components/ui/back-button";
import { buttonVariants } from "@/components/ui/button";
import { MobileScrollHeader, MobileScrollStatusPill } from "@/components/ui/mobile-scroll-header";
import { StartOpenPlayButton, StartSessionModal } from "@/components/groups/start-session-modal";
import { GroupTabs } from "@/components/groups/group-tabs";
import { GroupLeaderboard } from "@/components/groups/group-leaderboard";
import { PlayerPreviewProvider } from "@/components/groups/player-preview-provider";
import { RecentSessionSummaryStrip } from "@/components/groups/recent-session-summary-strip";
import { GroupHeaderTitle } from "@/components/groups/group-header-title";
import { loadGroupDashboardData } from "./load-group-dashboard-data";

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
  const {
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
  } = await loadGroupDashboardData(groupId);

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
          <MobileScrollHeader
            backHref="/players/groups"
            backLabel="Back to groups"
            title={group.name}
            rightSlot={
              !accountId ? (
                <Link
                  href={`/player-login?next=${encodeURIComponent(`/g/${groupId}`)}`}
                  className={buttonVariants({
                    variant: "primary",
                    size: "sm",
                    className: "min-h-9 px-3 py-1 text-xs font-bold",
                  })}
                >
                  Sign In
                </Link>
              ) : activeSession && isPartOfGroup ? (
                <MobileScrollStatusPill
                  label="Live"
                  tone="live-soft"
                  href={`/g/${groupId}/sessions/${activeSession.id}`}
                />
              ) : isPartOfGroup && isOrganizer ? (
                <StartSessionModal groupId={groupId} variant="header-plus" />
              ) : isPartOfGroup && canStartOpenPlay ? (
                <StartOpenPlayButton groupId={groupId} variant="header-plus" />
              ) : undefined
            }
          >
            <header className="bg-surface border-2 border-black rounded-2xl p-5 sm:p-6 min-w-0 max-w-full overflow-hidden space-y-4">
              <GroupHeaderTitle
                groupId={groupId}
                latestCompletedSessionId={!activeSession && isOrganizer && latestCompletedSession ? latestCompletedSession.id : null}
                groupName={group.name}
                isPublic={group.isPublic === true}
                playerCount={players.length}
              />

              {recentSummary && (
                <RecentSessionSummaryStrip
                  groupId={groupId}
                  session={recentSummary}
                />
              )}
            </header>
          </MobileScrollHeader>

      {/* Primary Action / Active Session */}
      {!isPartOfGroup ? (
        <GroupJoinCard
          groupId={groupId}
          groupName={group.name}
          isSignedIn={Boolean(accountId)}
        />
      ) : activeSession ? (
        <ActiveSessionCard
          groupId={groupId}
          session={activeSession}
          matches={currentRoundMatches}
          matchPlayers={currentMatchPlayers}
          playerNames={playerNameMap}
          viewerPlayerId={viewerPlayerId}
          isOrganizer={Boolean(isOrganizer)}
        />
      ) : isOrganizer ? (
        <StartSessionModal groupId={groupId} />
      ) : canStartOpenPlay ? (
        <StartOpenPlayButton groupId={groupId} />
      ) : (
        <section className="bg-surface border-2 border-black rounded-2xl p-5 sm:p-6">
          <h2 className="font-display text-xl font-black uppercase text-black mb-1">No Active Session</h2>
          <p className="text-sm font-bold text-neutral-700">
            Live matchups appear when an organizer starts a session.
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
              groupId={groupId}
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
