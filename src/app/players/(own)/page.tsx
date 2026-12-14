import Link from "next/link";
import { redirect } from "next/navigation";
import { getActionRepository, getActivePlayerAccountId } from "@/app/actions/action-context";
import { PlayerProfileHeader } from "@/components/players/player-profile-controls";
import { RecoveryEmailBanner } from "@/components/players/recovery-email-banner";
import { PracticeProfileCard, loadPracticeProfile } from "@/components/players/practice-profile-card";
import { ScoreHistoryChart } from "@/components/players/score-history-chart";
import { SynergyExplainerButton } from "@/components/players/synergy-explainer";
import { ClientDate } from "@/components/ui/client-date-time";
import { ChevronRightIcon } from "@/components/ui/icons";
import { canViewRecap, RECAP_YEAR } from "@/lib/recap/access";
import { formatSynergyPercent, toSynergyPercent } from "@/lib/synergy/display";

export const dynamic = "force-dynamic";

export default async function PlayerProfilePage() {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) redirect("/player-login");
  const repository = getActionRepository();
  const [account, history, groups, bestPartner, practiceProfile] = await Promise.all([
    repository.getPlayerAccount(accountId),
    repository.listPlayerSessionHistory(accountId),
    repository.listAccountGroups(accountId),
    repository.getBestPartner(accountId),
    loadPracticeProfile(accountId),
  ]);
  if (!account) redirect("/player-login");
  const wins = history.reduce((total, session) => total + session.wins, 0);
  const losses = history.reduce((total, session) => total + session.losses, 0);
  const sessionCount = new Set(history.map((item) => item.sessionId)).size;
  const totalGames = wins + losses;
  const winRatePercent = totalGames > 0 ? Number(((wins / totalGames) * 100).toFixed(1)) : 0;

  return <main className="min-h-screen p-4 sm:p-6 lg:p-8 pb-24">
    <section className="mx-auto max-w-2xl lg:max-w-6xl xl:max-w-7xl space-y-5">
      <header className="rounded-2xl border-2 border-black bg-white p-5 lg:p-7">
        <PlayerProfileHeader
          initialName={account.name}
          initialUsername={account.username}
          initialGender={account.gender}
          initialEmail={account.email ?? undefined}
          initialEmailVerified={account.emailVerified ?? false}
          hasPassword={Boolean(account.passwordHash)}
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
      <section aria-label="Overall stats" className="rounded-2xl border-2 border-black bg-white overflow-hidden">
        <div className="grid grid-cols-3 divide-x-2 divide-black/15 text-center">
          <div className="min-w-0 py-4 px-1">
            <div className="font-display text-3xl sm:text-4xl font-black text-black leading-none">
              {sessionCount}
            </div>
            <div className="text-[clamp(11px,0.75rem,14px)] font-bold text-neutral-600 mt-1">
              Sessions
            </div>
          </div>
          <div className="min-w-0 py-4 px-1">
            <div className="font-display text-3xl sm:text-4xl font-black text-black leading-none">
              {wins}
            </div>
            <div className="text-[clamp(11px,0.75rem,14px)] font-bold text-neutral-600 mt-1">
              Wins
            </div>
          </div>
          <div className="min-w-0 py-4 px-1">
            <div className="font-display text-3xl sm:text-4xl font-black text-black leading-none">
              {losses}
            </div>
            <div className="text-[clamp(11px,0.75rem,14px)] font-bold text-neutral-600 mt-1">
              Losses
            </div>
          </div>
        </div>
        <div className="border-t-2 border-black/15 px-4 py-2.5 flex items-center gap-3">
          <span className="text-xs font-mono font-black uppercase text-black whitespace-nowrap">
            {winRatePercent}% Win Rate
          </span>
          <div className="flex-1 h-2.5 rounded-full border-2 border-black bg-neutral-100 overflow-hidden">
            <div
              className="h-full bg-[#ccff00] transition-all"
              style={{ width: `${Math.min(100, Math.max(0, winRatePercent))}%` }}
            />
          </div>
        </div>
      </section>

      {canViewRecap(account.username) && (
        <Link
          href="/recap"
          className="group flex items-center justify-between gap-3 rounded-2xl border-2 border-black bg-[#ccff00] px-5 py-4 shadow-[2px_2px_0px_0px_#000] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-all"
        >
          <span className="font-display text-xl font-black uppercase leading-none text-black">Your {RECAP_YEAR} Recap</span>
          <ChevronRightIcon className="w-5 h-5 stroke-[2.5] text-black group-hover:translate-x-0.5 transition-transform" />
        </Link>
      )}

      {/* Partner Chemistry Spotlight (Preserving existing gradient background) */}
      <div>
        {bestPartner ? (
          <section className="rounded-2xl border-2 border-black bg-gradient-to-br from-[#ccff00] to-[#fde047] p-5 flex flex-col justify-center">
            <div>
              <div className="flex items-center gap-1.5">
                <p className="font-subtitle text-xs font-extrabold text-neutral-900">Chemistry Spotlight</p>
                <SynergyExplainerButton />
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-3">
                <h2 className="font-display text-2xl sm:text-3xl font-black uppercase leading-none text-black">Best Partner</h2>
                {(() => {
                  const score = toSynergyPercent(bestPartner.synergyScore);
                  const sign = formatSynergyPercent(score);
                  return (
                    <span className={`inline-block shrink-0 rounded-full border-2 border-black px-3.5 py-1 font-mono text-sm sm:text-base font-extrabold uppercase ${
                      score > 0
                        ? "bg-emerald-100 text-emerald-950"
                        : score < 0
                        ? "bg-rose-100 text-rose-950"
                        : "bg-white text-black"
                    }`}>
                      {sign} Synergy
                    </span>
                  );
                })()}
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <p className="font-mono text-sm font-bold text-neutral-900">@{bestPartner.username}</p>
                <p className="text-xs font-bold text-neutral-800">
                  {bestPartner.matchesPlayed} {bestPartner.matchesPlayed === 1 ? "match" : "matches"} together
                </p>
              </div>
            </div>
          </section>
        ) : (
          <section className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-5 flex flex-col justify-center">
            <div>
              <div className="flex items-center gap-1.5">
                <p className="font-subtitle text-xs font-extrabold text-neutral-600">Chemistry Spotlight</p>
                <SynergyExplainerButton />
              </div>
              <h2 className="mt-1 font-display text-xl font-black uppercase text-neutral-800">No Partner Yet</h2>
              <p className="mt-1 text-xs font-bold text-neutral-600">
                Chemistry tracks partners who have player accounts. Play doubles with them to see who you click with.
              </p>
            </div>
          </section>
        )}
      </div>

      {/* Bottom Row: My Groups & Everything Else */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* My Groups: 1st on mobile, right column (4-5 cols) on desktop */}
        <div className="space-y-5 lg:col-span-5 xl:col-span-4 order-1 lg:order-2">
          <section className="rounded-2xl border-2 border-black bg-white p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black">My Groups</h2>
              <div className="flex flex-wrap gap-2">
                <Link href="/setup" className="inline-flex items-center justify-center text-center leading-tight rounded-xl border-2 border-black bg-[#ccff00] px-3 py-1.5 text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-all">Create</Link>
                <Link href="/players/groups" className="inline-flex items-center justify-center text-center leading-tight rounded-xl border-2 border-black bg-white px-3 py-1.5 text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-all">Find groups</Link>
              </div>
            </div>
            {groups.length === 0 ? (
              <p className="text-sm font-bold text-neutral-600">You haven&apos;t joined any groups yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {groups.map((group) => (
                  <li key={group.id}>
                    <Link
                      href={`/g/${group.id}`}
                      aria-label={`Go to ${group.name}`}
                      title={`Go to ${group.name}`}
                      className="group flex items-center justify-between gap-3 rounded-xl border-2 border-black bg-white px-4 py-3 text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:shadow-[3px_3px_0px_0px_#000] hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-all cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="block truncate font-black text-black group-hover:underline">{group.name}</span>
                        <span className="text-xs font-semibold text-neutral-600">{group.playerCount} {group.playerCount === 1 ? "player" : "players"}</span>
                      </div>
                      <div className="p-1 text-black group-hover:translate-x-0.5 transition-transform shrink-0">
                        <ChevronRightIcon className="w-5 h-5 stroke-[2.5]" />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <PracticeProfileCard profile={practiceProfile} />
        </div>

        {/* Everything Else (Score History Chart & Past Sessions): 2nd on mobile, left column (7-8 cols) on desktop */}
        <div className="space-y-5 lg:col-span-7 xl:col-span-8 order-2 lg:order-1">
          <section className="rounded-3xl border-2 border-black bg-[#FFFDF7] p-5">
            <ScoreHistoryChart history={history} startingRating={account.initialRating} />
          </section>

          <section className="space-y-3 rounded-3xl border-2 border-black bg-[#FFFDF7] p-5">
            <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black">Past Sessions</h2>
            {history.length === 0 ? (
              <p className="text-sm font-bold text-neutral-600">Sessions you attend will show up here.</p>
            ) : (
              history.map((item) => {
                return (
                  <article
                    key={`${item.groupId}-${item.sessionId}`}
                    data-testid={`player-session-${item.sessionId}`}
                    className="flex items-center justify-between gap-3 border-t-2 border-neutral-100 py-3"
                  >
                    <div>
                      <h3 className="font-black text-black">
                        {item.sessionName ? `${item.sessionName} · ` : null}
                        <ClientDate date={item.startedAt} options={{ month: "short", day: "numeric", year: "numeric" }} />
                      </h3>
                      <p className="text-xs font-bold text-neutral-600">
                        {item.groupName}
                        {item.type === "open_play" ? " (Open Play)" : ""}
                        {" · "}
                        {item.wins}W – {item.losses}L
                      </p>
                    </div>
                    <Link
                      href={`/g/${item.groupId}/sessions/${item.sessionId}?from=profile`}
                      aria-label="Go to session"
                      title="Go to session"
                      className="p-1.5 text-black hover:translate-x-0.5 transition-transform cursor-pointer shrink-0"
                    >
                      <span className="sr-only">Go to session</span>
                      <ChevronRightIcon className="w-5 h-5 stroke-[2.5]" />
                    </Link>
                  </article>
                );
              })
            )}
          </section>
        </div>
      </div>
    </section>
  </main>;
}
