import Link from "next/link";
import { redirect } from "next/navigation";
import { getActionRepository, getActivePlayerAccountId } from "@/app/actions/action-context";
import { loadConnectedApps } from "@/app/actions/connecting-player";
import { PlayerProfileHeader } from "@/components/players/player-profile-controls";
import { RecoveryEmailBanner } from "@/components/players/recovery-email-banner";
import { PracticeProfileCard, loadPracticeProfile } from "@/components/players/practice-profile-card";
import { ScoreHistoryChart } from "@/components/players/score-history-chart";
import { PlayerActivityView } from "@/components/players/player-activity-view";
import {
  BestPartnerCard,
  NoPartnerYetCard,
  OverallStatsCard,
  ProfileGroupsCard,
} from "@/components/players/profile-sections";
import { ChevronRightIcon } from "@/components/ui/icons";
import { canViewRecap, RECAP_YEAR } from "@/lib/recap/access";

export const dynamic = "force-dynamic";

export default async function PlayerProfilePage() {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) redirect("/player-login");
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
  const wins = history.reduce((total, session) => total + session.wins, 0);
  const losses = history.reduce((total, session) => total + session.losses, 0);
  const sessionCount = new Set(history.map((item) => item.sessionId)).size;
  const totalGames = wins + losses;
  const winRatePercent = totalGames > 0 ? Number(((wins / totalGames) * 100).toFixed(1)) : 0;

  return <main className="min-h-dvh p-4 sm:p-6 lg:p-8 pb-24">
    <section className="mx-auto max-w-2xl lg:max-w-6xl xl:max-w-7xl space-y-5">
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
          currentRating={account.rating ?? account.initialRating}
          initialIsPublic={account.isPublic ?? true}
          initialVisibilitySettings={account.visibilitySettings}
          initialAvatarColor={account.avatarColor}
          initialAvatarIcon={account.avatarIcon}
        />
      </header>

      {/* Recovery Email Prompt for Users without a connected or verified email */}
      <RecoveryEmailBanner currentEmail={account.email} isVerified={account.emailVerified} />

      {/* Overall Stats Card (Above Partner Chemistry) */}
      <OverallStatsCard
        sessionCount={sessionCount}
        wins={wins}
        losses={losses}
        winRatePercent={winRatePercent}
      />

      {canViewRecap(account.username) && (
        <Link
          href="/recap"
          className="group flex items-center justify-between gap-3 rounded-2xl border-2 border-black bg-accent px-5 py-4 shadow-[2px_2px_0px_0px_#000] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow,border-color,color,opacity]"
        >
          <span className="font-display text-xl font-black uppercase leading-none text-black">Your {RECAP_YEAR} Recap</span>
          <ChevronRightIcon className="w-5 h-5 stroke-[2.5] text-black group-hover:translate-x-0.5 transition-transform" />
        </Link>
      )}

      {/* Partner Chemistry Spotlight (Preserving existing gradient background) */}
      <div>
        {bestPartner ? (
          <BestPartnerCard
            username={bestPartner.username}
            synergyScore={bestPartner.synergyScore}
            matchesPlayed={bestPartner.matchesPlayed}
          />
        ) : (
          <NoPartnerYetCard message="Play doubles with other registered users to see who you click with." />
        )}
      </div>

      {/* Bottom Row: My Groups & Everything Else */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* My Groups: 1st on mobile, right column (4-5 cols) on desktop */}
        <div className="space-y-5 lg:col-span-5 xl:col-span-4 order-1 lg:order-2">
          <ProfileGroupsCard
            title="My Groups"
            groups={groups}
            showOwnerActions={true}
            emptyMessage="You haven't joined any groups yet."
          />

          <PracticeProfileCard profile={practiceProfile} />
        </div>

        {/* Everything Else (Score History Chart & Past Sessions): 2nd on mobile, left column (7-8 cols) on desktop */}
        <div className="space-y-5 lg:col-span-7 xl:col-span-8 order-2 lg:order-1">
          <section className="rounded-2xl border-2 border-black bg-surface p-5">
            <ScoreHistoryChart history={history} startingRating={account.initialRating} />
          </section>

          <PlayerActivityView
            history={history}
            showSessionLinks={true}
            emptyMessage="Sessions you attend will show up here."
          />
        </div>
      </div>
    </section>
  </main>;
}
