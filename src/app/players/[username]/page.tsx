import { loadConnectedApps } from "@/app/actions/connecting-player";
import { notFound, redirect } from "next/navigation";
import {
  getActionRepository,
  getActivePlayerAccountId,
} from "@/app/actions/action-context";
import {
  PlayerProfileHeader,
} from "@/components/players/player-profile-controls";
import { RecoveryEmailBanner } from "@/components/players/recovery-email-banner";
import { PracticeProfileCard, loadPracticeProfile } from "@/components/players/practice-profile-card";
import { ScoreHistoryChart } from "@/components/players/score-history-chart";
import { PlayerActivityView } from "@/components/players/player-activity-view";
import {
  BestPartnerCard,
  NoPartnerYetCard,
  OverallStatsCard,
  ProfileGroupsCard,
  ProfileRecapLinkCard,
  ProfileScrollHeader,
  ProfileVisibilityPill,
} from "@/components/players/profile-sections";
import { LockIcon } from "@/components/ui/icons";
import { eloToDupr, formatDupr, getSkillTier } from "@/lib/domain/rating-display";
import { canViewPortion, parseProfileVisibilitySettings } from "@/lib/privacy/profile-visibility";
import { AvatarContent } from "@/components/players/avatar-content";
import { getAvatarBgClass } from "@/lib/domain/avatar";
import { canViewRecap, RECAP_YEAR } from "@/lib/recap/access";
import { ProfileTabs } from "@/components/players/profile-tabs";
import { parseProfileTab } from "@/lib/players/profile-tab";
import { PartnersInsightsSection } from "@/components/players/profile-insights-cards";
import { PersonalStatsDashboard } from "@/components/players/personal-stats-dashboard";
import { RecentResultsCard } from "@/components/players/recent-results-card";
import { loadProfileInsights } from "@/lib/players/load-profile-insights";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const decoded = decodeURIComponent(username).replace(/^@/, "");
  return {
    title: `@${decoded} · Profile | Relly`,
  };
}

export default async function PlayerPublicProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams?: Promise<{ tab?: string }>;
}) {
  const { username: rawUsername } = await params;
  const resolvedSearchParams = await (searchParams ?? Promise.resolve<{ tab?: string }>({}));
  const defaultTab = parseProfileTab(resolvedSearchParams.tab);
  const username = decodeURIComponent(rawUsername).replace(/^@/, "").trim().toLowerCase();

  const repository = getActionRepository();
  const [targetAccount, viewerAccountId] = await Promise.all([
    repository.getPlayerAccountByUsername(username),
    getActivePlayerAccountId(),
  ]);

  if (!targetAccount) {
    notFound();
  }

  if (!viewerAccountId) {
    redirect(`/player-login?next=${encodeURIComponent(`/players/${rawUsername}`)}`);
  }
  const isOwner = Boolean(viewerAccountId === targetAccount.id);

  const [groups, viewerGroups] = await Promise.all([
    repository.listAccountGroups(targetAccount.id),
    !isOwner ? repository.listAccountGroups(viewerAccountId) : Promise.resolve([]),
  ]);

  const targetGroupIds = new Set(groups.map((g) => g.id));
  const isGroupMember = Boolean(viewerGroups?.some((g) => targetGroupIds.has(g.id)));

  const visibilitySettings = parseProfileVisibilitySettings(
    targetAccount.visibilitySettings,
    targetAccount.isPublic ?? true,
  );

  const canViewProfile = isOwner || canViewPortion({
    portion: "profile",
    viewerAccountId,
    targetAccount,
    isGroupMember,
  });

  if (!canViewProfile) {
    const isRestrictedByGroup = visibilitySettings.profile === "group_members" && targetAccount.isPublic !== false;
    return (
      <main className="min-h-dvh p-4 sm:p-6 lg:p-8">
        <section className="mx-auto max-w-xl md:max-w-2xl space-y-5">
          <header className="rounded-2xl border-2 border-black bg-surface p-5 lg:p-6">
            <div className="space-y-1">
              <h1 className="font-display text-3xl font-black truncate text-black">
                {targetAccount.name}
              </h1>
              <p className="text-sm font-bold text-neutral-600">
                @{targetAccount.username}
              </p>
            </div>
            <div className="mt-3 flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-black bg-neutral-200 px-2.5 py-0.5 text-xs font-bold text-black">
                <LockIcon className="h-2.5 w-2.5 shrink-0" />
                <span>{isRestrictedByGroup ? "Restricted" : "Private"}</span>
              </span>
            </div>
          </header>

          <section className="rounded-2xl border-2 border-black bg-surface p-6 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-black bg-neutral-100">
              <LockIcon className="h-6 w-6 text-neutral-700" />
            </div>
            <h2 className="font-display text-xl font-black uppercase text-black">
              {isRestrictedByGroup ? "This Profile is Restricted" : "This Profile is Private"}
            </h2>
            <p className="mt-1 text-xs font-bold text-neutral-600 max-w-sm mx-auto">
              {isRestrictedByGroup
                ? `@${targetAccount.username} only shares their profile with members of their groups.`
                : `@${targetAccount.username} has chosen to keep their stats, match history, and rating private.`}
            </p>
          </section>
        </section>
      </main>
    );
  }

  const canViewRatingStats = isOwner || canViewPortion({
    portion: "ratingStats",
    viewerAccountId,
    targetAccount,
    isGroupMember,
  });

  const canViewChemistry = isOwner || canViewPortion({
    portion: "chemistry",
    viewerAccountId,
    targetAccount,
    isGroupMember,
  });

  const canViewGroupMemberships = isOwner || canViewPortion({
    portion: "groups",
    viewerAccountId,
    targetAccount,
    isGroupMember,
  });

  const canViewActivities = isOwner || canViewPortion({
    portion: "activities",
    viewerAccountId,
    targetAccount,
    isGroupMember,
  });

  // Load history, chemistry, and owner-only cards only when visibility permits (#331).
  const [history, bestPartner, viewerSynergy, practiceProfile, connectedApps] = await Promise.all([
    canViewActivities || canViewRatingStats
      ? repository.listPlayerSessionHistory(targetAccount.id)
      : Promise.resolve([]),
    canViewChemistry ? repository.getBestPartner(targetAccount.id) : Promise.resolve(null),
    canViewChemistry && !isOwner
      ? repository.getPairSynergy(viewerAccountId, targetAccount.id)
      : Promise.resolve(null),
    isOwner ? loadPracticeProfile(targetAccount.id) : Promise.resolve(null),
    isOwner ? loadConnectedApps(targetAccount.id) : Promise.resolve(null),
  ]);

  const { insights, dashboard } = await loadProfileInsights({
    repository,
    accountId: targetAccount.id,
    history,
    startingRating: targetAccount.initialRating,
    includeMatches: canViewRatingStats || canViewChemistry,
    includeSynergies: canViewChemistry,
  });

  const wins = history.reduce((total, session) => total + session.wins, 0);
  const losses = history.reduce((total, session) => total + session.losses, 0);
  const sessionCount = new Set(history.map((item) => item.sessionId)).size;
  const totalGames = wins + losses;
  const winRatePercent = totalGames > 0 ? Number(((wins / totalGames) * 100).toFixed(1)) : 0;
  const currentRating = targetAccount.rating ?? targetAccount.initialRating;

  const overviewContent = (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="space-y-5 lg:col-span-7">
        {canViewRatingStats ? (
          <OverallStatsCard
            sessionCount={sessionCount}
            wins={wins}
            losses={losses}
            winRatePercent={winRatePercent}
          />
        ) : (
          <section className="rounded-2xl border-2 border-black bg-surface p-5 text-center flex flex-col justify-center items-center">
            <LockIcon className="h-5 w-5 text-neutral-600 mb-1" />
            <h2 className="font-display text-lg font-black uppercase text-neutral-800">Stats Private</h2>
            <p className="text-xs font-bold text-neutral-600">Performance stats are hidden by player.</p>
          </section>
        )}

        {isOwner && canViewRecap(targetAccount.username) && (
          <ProfileRecapLinkCard year={RECAP_YEAR} />
        )}

        <div>
          {!canViewChemistry ? (
            <section className="rounded-2xl border-2 border-black bg-surface p-5 flex flex-col justify-center">
              <div>
                <div className="flex items-center gap-1.5">
                  <p className="font-subtitle text-xs font-extrabold text-neutral-600">Chemistry Spotlight</p>
                  <LockIcon className="h-3 w-3 text-neutral-600" />
                </div>
                <h2 className="mt-1 font-display text-xl font-black uppercase text-neutral-800">Chemistry Private</h2>
                <p className="mt-1 text-xs font-bold text-neutral-600">
                  @{targetAccount.username} has chosen to keep their partner chemistry private.
                </p>
              </div>
            </section>
          ) : bestPartner ? (
            <BestPartnerCard
              username={bestPartner.username}
              synergyScore={bestPartner.synergyScore}
              matchesPlayed={bestPartner.matchesPlayed}
              linkToProfile={true}
            />
          ) : (
            <NoPartnerYetCard
              message={
                isOwner
                  ? "Play doubles with other registered users to see who you click with."
                  : "This player hasn't played enough doubles games to show chemistry."
              }
            />
          )}
        </div>
      </div>

      <div className="space-y-5 lg:col-span-5">
        {!canViewGroupMemberships ? (
          <section className="rounded-2xl border-2 border-black bg-neutral-100 p-5">
            <div className="mb-2 flex items-center gap-2">
              <LockIcon className="h-4 w-4 text-neutral-600" />
              <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-neutral-800">Groups</h2>
            </div>
            <p className="text-sm font-bold text-neutral-600">
              @{targetAccount.username} has chosen to keep their group memberships private.
            </p>
          </section>
        ) : (
          <ProfileGroupsCard
            title={isOwner ? "My Groups" : "Groups"}
            groups={groups}
            showOwnerActions={isOwner}
            emptyMessage={isOwner ? "You haven't joined any groups yet." : "No groups joined yet."}
          />
        )}
      </div>
    </div>
  );

  const insightsContent = (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {canViewRatingStats ? (
        <>
          <section className="rounded-2xl border-2 border-black bg-surface p-5 lg:col-span-7">
            <ScoreHistoryChart history={history} startingRating={targetAccount.initialRating} />
          </section>
          <div className="lg:col-span-5">
            <PersonalStatsDashboard data={dashboard} />
          </div>
          {canViewActivities && (
            <div className="lg:col-span-12">
              <RecentResultsCard games={dashboard.recentGames} />
            </div>
          )}
        </>
      ) : (
        <section className="rounded-2xl border-2 border-black bg-surface p-5 text-center flex flex-col justify-center items-center lg:col-span-12">
          <LockIcon className="h-5 w-5 text-neutral-600 mb-1" />
          <h2 className="font-display text-lg font-black uppercase text-neutral-800">Stats Private</h2>
          <p className="text-xs font-bold text-neutral-600">Performance stats are hidden by player.</p>
        </section>
      )}
      {isOwner && practiceProfile && (
        <div className="lg:col-span-12">
          <PracticeProfileCard profile={practiceProfile} />
        </div>
      )}
    </div>
  );

  const matchupsContent = (
    <div className="space-y-5">
      {!canViewChemistry ? (
        <section className="rounded-2xl border-2 border-black bg-surface p-5 flex flex-col justify-center">
          <div>
            <div className="flex items-center gap-1.5">
              <p className="font-subtitle text-xs font-extrabold text-neutral-600">Matchups</p>
              <LockIcon className="h-3 w-3 text-neutral-600" />
            </div>
            <h2 className="mt-1 font-display text-xl font-black uppercase text-neutral-800">Chemistry Private</h2>
            <p className="mt-1 text-xs font-bold text-neutral-600">
              @{targetAccount.username} has chosen to keep their partner chemistry private.
            </p>
          </div>
        </section>
      ) : (
        <PartnersInsightsSection
          topChemistryPartners={insights.topChemistryPartners}
          mostPlayedPartners={insights.mostPlayedPartners}
          rivals={insights.rivals}
        />
      )}
    </div>
  );

  const activityContent = (
    <div className="space-y-5">
      {!canViewActivities ? (
        <section className="space-y-3 rounded-2xl border-2 border-black bg-surface p-5">
          <div className="flex items-center gap-2">
            <LockIcon className="h-4 w-4 text-neutral-600" />
            <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-neutral-800">Past Sessions</h2>
          </div>
          <p className="text-sm font-bold text-neutral-600">
            @{targetAccount.username} has chosen to keep their session history private.
          </p>
        </section>
      ) : (
        <PlayerActivityView
          history={history}
          showSessionLinks={isOwner}
          emptyMessage="No sessions played yet."
        />
      )}
    </div>
  );

  return (
    <main className="min-h-dvh p-4 sm:p-6 lg:p-8 pb-24">
      <div className="mx-auto max-w-2xl lg:max-w-6xl space-y-5">
        <ProfileScrollHeader
          name={targetAccount.name}
          username={targetAccount.username}
          avatarColor={targetAccount.avatarColor}
          avatarIcon={targetAccount.avatarIcon}
          ratingLabel={canViewRatingStats ? formatDupr(currentRating) : null}
          backHref={!isOwner ? "/players/find" : undefined}
        >
          <header className="rounded-2xl border-2 border-black bg-surface p-5 lg:p-7">
          {isOwner ? (
            <PlayerProfileHeader
              initialName={targetAccount.name}
              initialUsername={targetAccount.username}
              initialGender={targetAccount.gender}
              initialEmail={targetAccount.email ?? undefined}
              initialEmailVerified={targetAccount.emailVerified ?? false}
              hasPassword={Boolean(targetAccount.passwordHash)}
              connectedApps={connectedApps}
              skillLevel={targetAccount.skillLevel}
              currentRating={currentRating}
              initialIsPublic={targetAccount.isPublic ?? true}
              initialVisibilitySettings={visibilitySettings}
              initialAvatarColor={targetAccount.avatarColor}
              initialAvatarIcon={targetAccount.avatarIcon}
            />
          ) : (
            <div className="min-w-0 flex-1 space-y-3">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div
                  aria-hidden="true"
                  className={`w-14 h-14 rounded-full border-2 border-black ${getAvatarBgClass(targetAccount.name, targetAccount.avatarColor)} text-black font-display text-xl font-black flex items-center justify-center shrink-0 select-none`}
                >
                  <AvatarContent
                    name={targetAccount.name}
                    avatarIcon={targetAccount.avatarIcon}
                    iconClassName="w-6 h-6 text-black"
                    fallbackText="P"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <h1 className="font-display text-3xl sm:text-4xl font-black truncate text-black leading-none">
                    {targetAccount.name}
                  </h1>

                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-neutral-700">@{targetAccount.username}</span>
                    {targetAccount.gender && (
                      <>
                        <span aria-hidden="true" className="text-neutral-500 font-bold">·</span>
                        <span className="text-sm font-bold text-neutral-700">
                          {targetAccount.gender === "male" ? "Male" : "Female"}
                        </span>
                      </>
                    )}
                    <ProfileVisibilityPill visibility={visibilitySettings.profile} />
                  </div>
                </div>

                <div className="pt-3 border-t-2 border-neutral-100 flex items-center justify-between gap-4 flex-wrap">
                  {canViewRatingStats ? (
                    <>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-neutral-600">
                          Skill Tier
                        </span>
                        <span className="text-sm sm:text-base font-black text-black">
                          {getSkillTier(eloToDupr(currentRating)).name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-neutral-600">
                          Rating
                        </span>
                        <span className="rounded-full border-2 border-black bg-accent px-3 py-0.5 font-mono text-sm sm:text-base font-black text-black">
                          {formatDupr(currentRating)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <p className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-600">
                      <LockIcon className="h-3 w-3" />
                      <span>Rating &amp; stats are private</span>
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
          </header>
        </ProfileScrollHeader>

        {isOwner && (
          <RecoveryEmailBanner
            currentEmail={targetAccount.email}
            isVerified={targetAccount.emailVerified}
          />
        )}

        {canViewChemistry && viewerSynergy && viewerSynergy.matchesPlayed > 0 && (
          <section className="rounded-2xl border-2 border-black bg-surface p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-neutral-600">Mutual Chemistry</p>
                <h2 className="font-display text-xl font-black uppercase text-neutral-800">Partner Chemistry With You</h2>
                <p className="mt-1 text-xs font-bold text-neutral-600">
                  {viewerSynergy.wins} wins in {viewerSynergy.matchesPlayed} matches together
                </p>
              </div>
              <div className="text-right">
                <span className="inline-block rounded-xl border-2 border-black bg-accent px-3 py-1 font-mono text-xl font-black">
                  {(() => {
                    const raw = viewerSynergy.synergyScore;
                    const score = Math.round(raw > -1 && raw < 1 && raw !== 0 ? raw * 100 : raw);
                    return score > 0 ? `+${score}%` : `${score}%`;
                  })()}
                </span>
              </div>
            </div>
          </section>
        )}

        <ProfileTabs
          defaultTab={defaultTab}
          overviewContent={overviewContent}
          insightsContent={insightsContent}
          matchupsContent={matchupsContent}
          activityContent={activityContent}
        />
      </div>
    </main>
  );
}

