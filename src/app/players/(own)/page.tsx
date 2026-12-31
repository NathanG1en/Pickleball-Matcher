import { redirect } from "next/navigation";
import { getActionRepository, getActivePlayerAccountId } from "@/app/actions/action-context";
import { loadConnectedApps } from "@/app/actions/connecting-player";
import { PlayerProfileHeader } from "@/components/players/player-profile-controls";
import { RecoveryEmailBanner } from "@/components/players/recovery-email-banner";
import { PracticeProfileCard, loadPracticeProfile } from "@/components/players/practice-profile-card";
import { ScoreHistoryChart } from "@/components/players/score-history-chart";
import { PlayerActivityView } from "@/components/players/player-activity-view";
import { ProfileTabs } from "@/components/players/profile-tabs";
import { parseProfileTab } from "@/lib/players/profile-tab";
import { PartnersInsightsSection } from "@/components/players/profile-insights-cards";
import { PersonalStatsDashboard } from "@/components/players/personal-stats-dashboard";
import { RecentResultsCard } from "@/components/players/recent-results-card";
import {
  BestPartnerCard,
  NoPartnerYetCard,
  OverallStatsCard,
  ProfileGroupsCard,
  ProfileRecapLinkCard,
  ProfileScrollHeader,
} from "@/components/players/profile-sections";
import { formatDupr } from "@/lib/domain/rating-display";
import { loadProfileInsights } from "@/lib/players/load-profile-insights";
import { canViewRecap, RECAP_YEAR } from "@/lib/recap/access";

export const dynamic = "force-dynamic";

export default async function PlayerProfilePage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
} = {}) {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) redirect("/player-login");
  const resolvedSearchParams = await (searchParams ?? Promise.resolve<{ tab?: string }>({}));
  const defaultTab = parseProfileTab(resolvedSearchParams.tab);

  const repository = getActionRepository();
  const [account, history, groups, bestPartner, practiceProfile, connectedApps] = await Promise.all([
    repository.getPlayerAccount(accountId),
    repository.listPlayerSessionHistory(accountId),
    repository.listAccountGroups(accountId),
    repository.getBestPartner(accountId),
    loadPracticeProfile(accountId),
    loadConnectedApps(accountId),
  ]);
  if (!account) redirect("/player-login");

  const { insights, dashboard } = await loadProfileInsights({
    repository,
    accountId,
    history,
    startingRating: account.initialRating,
    includeMatches: true,
    includeSynergies: true,
  });

  const wins = history.reduce((total, session) => total + session.wins, 0);
  const losses = history.reduce((total, session) => total + session.losses, 0);
  const sessionCount = new Set(history.map((item) => item.sessionId)).size;
  const totalGames = wins + losses;
  const winRatePercent = totalGames > 0 ? Number(((wins / totalGames) * 100).toFixed(1)) : 0;

  const partnerSpotlight = bestPartner ? (
    <BestPartnerCard
      username={bestPartner.username}
      synergyScore={bestPartner.synergyScore}
      matchesPlayed={bestPartner.matchesPlayed}
      linkToProfile={true}
    />
  ) : (
    <NoPartnerYetCard message="Play doubles with other registered users to see who you click with." />
  );

  const overviewContent = (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="space-y-5 lg:col-span-7">
        <OverallStatsCard
          sessionCount={sessionCount}
          wins={wins}
          losses={losses}
          winRatePercent={winRatePercent}
        />

        {canViewRecap(account.username) && <ProfileRecapLinkCard year={RECAP_YEAR} />}

        {partnerSpotlight}
      </div>

      <div className="space-y-5 lg:col-span-5">
        <ProfileGroupsCard
          title="My Groups"
          groups={groups}
          showOwnerActions={true}
          emptyMessage="You haven't joined any groups yet."
        />
      </div>
    </div>
  );

  const insightsContent = (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <section className="rounded-2xl border-2 border-black bg-surface p-5 lg:col-span-7">
        <ScoreHistoryChart history={history} startingRating={account.initialRating} />
      </section>

      <div className="lg:col-span-5">
        <PersonalStatsDashboard data={dashboard} />
      </div>

      <div className="lg:col-span-12">
        <RecentResultsCard games={dashboard.recentGames} />
      </div>

      <div className="lg:col-span-12">
        <PracticeProfileCard profile={practiceProfile} />
      </div>
    </div>
  );

  const matchupsContent = (
    <div className="space-y-5">
      <PartnersInsightsSection
        topChemistryPartners={insights.topChemistryPartners}
        mostPlayedPartners={insights.mostPlayedPartners}
        rivals={insights.rivals}
      />
    </div>
  );

  const activityContent = (
    <div className="space-y-5">
      <PlayerActivityView
        history={history}
        showSessionLinks={true}
        emptyMessage="Sessions you attend will show up here."
      />
    </div>
  );

  const currentRating = account.rating ?? account.initialRating;

  return (
    <main className="min-h-dvh p-4 sm:p-6 lg:p-8 pb-24">
      <section className="mx-auto max-w-2xl lg:max-w-6xl space-y-5">
        <ProfileScrollHeader
          name={account.name}
          username={account.username}
          avatarColor={account.avatarColor}
          avatarIcon={account.avatarIcon}
          ratingLabel={formatDupr(currentRating)}
        >
          <header className="rounded-2xl border-2 border-black bg-surface p-5 lg:p-7">
            <PlayerProfileHeader
              initialName={account.name}
              initialUsername={account.username}
              initialGender={account.gender}
              initialEmail={account.email ?? undefined}
              initialEmailVerified={account.emailVerified ?? false}
              hasPassword={Boolean(account.passwordHash)}
              connectedApps={connectedApps}
              skillLevel={account.skillLevel}
              currentRating={currentRating}
              initialIsPublic={account.isPublic ?? true}
              initialVisibilitySettings={account.visibilitySettings}
              initialAvatarColor={account.avatarColor}
              initialAvatarIcon={account.avatarIcon}
            />
          </header>
        </ProfileScrollHeader>

        <RecoveryEmailBanner currentEmail={account.email} isVerified={account.emailVerified} />

        <ProfileTabs
          defaultTab={defaultTab}
          overviewContent={overviewContent}
          insightsContent={insightsContent}
          matchupsContent={matchupsContent}
          activityContent={activityContent}
        />
      </section>
    </main>
  );
}
