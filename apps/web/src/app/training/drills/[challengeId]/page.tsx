import React from "react";
import Link from "next/link";
import { BackButton } from "@/components/ui/back-button";
import { buttonVariants } from "@/components/ui/button";
import { MobileScrollHeader } from "@/components/ui/mobile-scroll-header";
import { notFound, redirect } from "next/navigation";
import {
  getActionRepository,
  getActivePlayerAccountId,
  getActiveGuestPlayerId,
} from "@/app/actions/action-context";
import { can, getGroupAccess } from "@/app/actions/group-access";
import { DrillTrendChart } from "@/components/training/drill-trend-chart";
import { DrillHistoryLogger } from "@/components/training/drill-history-client";
import { AttemptList } from "@/components/training/attempt-list";
import { PickleballMedal } from "@/components/training/pickleball-medal";
import { splitMetricParts } from "@/lib/domain/training-calculator";
import {
  buildDailyBestSeries,
  summarizeDrillTrend,
  rankPersonalBests,
  toLastResultSummary,
} from "@/lib/domain/training-history";
import { formatDrillSkillLevelLabel } from "@/lib/domain/drill-skill-levels";

const RANGE_DAYS = 90;

const categoryLabels: Record<string, string> = {
  dinking: "Dinking",
  third_shot: "Third Shot Drop",
  serving: "Serving",
  volleys: "Volleys",
  resets: "Resets",
  conditioning: "Conditioning",
  strategy: "Strategy",
};

export default async function DrillHistoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ challengeId: string }>;
  searchParams: Promise<{ group?: string; range?: string }>;
}) {
  const [{ challengeId }, { group: groupId, range }] = await Promise.all([params, searchParams]);
  const repo = getActionRepository();

  const challenge = await repo.getChallengeTemplate(challengeId);
  if (!challenge) notFound();

  const accountId = await getActivePlayerAccountId();
  const guestPlayerId = !accountId && groupId ? await getActiveGuestPlayerId(groupId) : null;

  if (challenge.scope === "group" && challenge.groupId) {
    const challengeGroup = await repo.getGroup(challenge.groupId);
    if (!challengeGroup) notFound();
    const challengeAccess = await getGroupAccess(challenge.groupId, { group: challengeGroup, accountId });
    const canSeeChallengeGroup =
      challengeGroup.isPublic ||
      (await can(challengeAccess, "organize")).allowed ||
      (await challengeAccess.isMember());
    if (!canSeeChallengeGroup) notFound();
  }

  let canAccessRequestedGroup = false;
  if (groupId) {
    const requestedGroup = await repo.getGroup(groupId);
    if (!requestedGroup) {
      redirect(`/training/drills/${challenge.id}`);
    }
    const requestedAccess = await getGroupAccess(groupId, { group: requestedGroup, accountId });
    canAccessRequestedGroup =
      (await can(requestedAccess, "organize")).allowed || (await requestedAccess.isMember());
    if (!canAccessRequestedGroup && !requestedGroup.isPublic) {
      if (!accountId) {
        redirect(
          `/player-login?next=${encodeURIComponent(`/training/drills/${challenge.id}?group=${groupId}`)}`,
        );
      }
      redirect(`/training/drills/${challenge.id}`);
    }
  }
  const showAllTime = range === "all";
  const now = new Date();

  const groupQuery = groupId ? `group=${encodeURIComponent(groupId)}` : "";
  const backHref = groupId ? `/training?${groupQuery}` : "/training";
  const rangeHref = (all: boolean) => {
    const query = [groupQuery, all ? "range=all" : ""].filter(Boolean).join("&");
    return `/training/drills/${challenge.id}${query ? `?${query}` : ""}`;
  };

  const categoryLabel = categoryLabels[challenge.skillCategory] ?? challenge.skillCategory;
  const levelLabel = formatDrillSkillLevelLabel(challenge.skillLevels);

  const header = (
    <MobileScrollHeader
      backHref={backHref}
      backLabel="Back to training"
      title={challenge.title}
    >
      <div className="space-y-2.5">
        <BackButton href={backHref} label="Training" ariaLabel="Back to training" />
        <div className="space-y-1">
          <h1 className="font-display text-3xl sm:text-4xl font-black uppercase tracking-tight text-black leading-[1.02]">
            {challenge.title}
          </h1>
          <p className="text-xs sm:text-sm font-bold text-neutral-600">
            {`${categoryLabel} · ${levelLabel}`}
          </p>
        </div>
      </div>
    </MobileScrollHeader>
  );

  if (!accountId && !guestPlayerId) {
    return (
      <main className="min-h-dvh p-4 sm:p-6 w-full max-w-2xl mx-auto space-y-6 text-black pb-28 sm:pb-24 md:pb-12">
        {header}
        <section className="bg-surface border-2 border-black rounded-2xl p-5 space-y-3">
          <p className="text-sm font-medium text-neutral-700">Sign in to see your results for this drill.</p>
          <Link
            href={`/player-login?returnTo=${encodeURIComponent(rangeHref(showAllTime))}`}
            className={buttonVariants({
              variant: "primary",
              size: "md",
              className: "w-full font-bold",
            })}
          >
            Sign In →
          </Link>
        </section>
      </main>
    );
  }

  const [allResults, rawRosterPlayers] = await Promise.all([
    repo.listTrainingResultsForChallenge(
      challenge.id,
      accountId ? { accountId, limit: 500 } : { playerId: guestPlayerId!, limit: 500 },
    ),
    groupId && canAccessRequestedGroup
      ? repo.listPlayers(groupId, { includeInactive: false })
      : accountId
      ? repo
          .listAccountGroups(accountId)
          .then((groups) =>
            Promise.all(groups.map((g) => repo.listPlayers(g.id, { includeInactive: false }))),
          )
          .then((lists) => lists.flat())
      : Promise.resolve([]),
  ]);

  const seenPartnerKeys = new Set<string>();
  const rosterPlayers = rawRosterPlayers.filter((p) => {
    if (accountId && p.accountId === accountId) return false;
    if (guestPlayerId && p.id === guestPlayerId) return false;
    const key = p.accountId ?? p.id;
    if (seenPartnerKeys.has(key)) return false;
    seenPartnerKeys.add(key);
    return true;
  });

  const rangeStart = new Date(now);
  rangeStart.setHours(0, 0, 0, 0);
  rangeStart.setDate(rangeStart.getDate() - (RANGE_DAYS - 1));
  const results = showAllTime ? allResults : allResults.filter((r) => r.recordedAt >= rangeStart);

  const series = buildDailyBestSeries(results, challenge.higherIsBetter);
  const allTimeSummary = summarizeDrillTrend(allResults, challenge, now);
  const latestOverall = allTimeSummary.latest;
  const lastResult = latestOverall ? toLastResultSummary(latestOverall, now) : null;

  const bestValue = allTimeSummary.best;
  const podium = rankPersonalBests(allResults, challenge.higherIsBetter, 3);
  const podiumRankById: Record<string, 1 | 2 | 3> = Object.fromEntries(
    podium.map((r, i) => [r.id, (i + 1) as 1 | 2 | 3]),
  );

  const latestParts = latestOverall
    ? splitMetricParts({
        trackingFormat: challenge.trackingFormat,
        metricValue: latestOverall.metricValue,
        scoreUnit: challenge.scoreUnit,
        scorePrimary: latestOverall.scorePrimary,
      })
    : null;
  const pbParts =
    bestValue !== null
      ? splitMetricParts({
          trackingFormat: challenge.trackingFormat,
          metricValue: bestValue,
          scoreUnit: challenge.scoreUnit,
        })
      : null;

  return (
    <main className="min-h-dvh p-4 sm:p-6 w-full max-w-2xl mx-auto space-y-6 text-black pb-28 sm:pb-24 md:pb-12">
      {header}

      {/* Summary + Trend Card */}
      <section
        data-testid="drill-history-summary"
        className="bg-surface border-2 border-black rounded-2xl p-5 sm:p-6 space-y-4"
      >
        {latestOverall && latestParts ? (
          <>
            {/* 3-Column Stats Bar: Latest | PB | Attempts */}
            <div className="grid grid-cols-3 divide-x divide-black/15">
              <div className="pr-3 min-w-0">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-600 leading-4 block">
                  Latest
                </span>
                <div className="mt-1 flex items-baseline gap-1 flex-wrap leading-none">
                  <span className="font-display text-2xl sm:text-3xl font-black text-black tabular-nums">
                    {latestParts.value}
                  </span>
                  {latestParts.unit && (
                    <span className="text-xs sm:text-sm font-bold text-neutral-600 truncate">
                      {latestParts.unit}
                    </span>
                  )}
                </div>
              </div>

              <div data-testid="personal-best-1" className="px-3 min-w-0">
                <div className="flex items-center gap-1 leading-4">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-600">
                    PB
                  </span>
                  {pbParts && <PickleballMedal rank={1} size={16} className="shrink-0" />}
                </div>
                {pbParts ? (
                  <div className="mt-1 flex items-baseline gap-1 flex-wrap leading-none">
                    <span className="font-display text-2xl sm:text-3xl font-black text-black tabular-nums">
                      {pbParts.value}
                    </span>
                    {pbParts.unit && (
                      <span className="text-xs sm:text-sm font-bold text-neutral-600 truncate">
                        {pbParts.unit}
                      </span>
                    )}
                  </div>
                ) : (
                  <span className="mt-1 font-display text-2xl font-black text-neutral-500 block">
                    —
                  </span>
                )}
              </div>

              <div className="pl-3 min-w-0">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-600 leading-4 block">
                  Attempts
                </span>
                <span className="mt-1 font-display text-2xl sm:text-3xl font-black text-black leading-none block tabular-nums">
                  {allResults.length}
                </span>
              </div>
            </div>

            <div className="border-t border-black/10 pt-4 space-y-3">
              {/* Always show range toggle when the player has any logged attempts so older history stays reachable */}
              <div className="flex items-center gap-2" role="group" aria-label="Date range">
                {[false, true].map((all) => {
                  const active = all === showAllTime;
                  return (
                    <Link
                      key={String(all)}
                      href={rangeHref(all)}
                      aria-current={active ? "page" : undefined}
                      className={`min-h-11 px-4 inline-flex items-center rounded-full border-2 border-black text-xs sm:text-sm font-extrabold transition-colors ${
                        active
                          ? "bg-black text-accent"
                          : "bg-white text-black hover:bg-neutral-100"
                      }`}
                    >
                      {all ? "All time" : `Last ${RANGE_DAYS} days`}
                    </Link>
                  );
                })}
              </div>

              {series.length >= 2 ? (
                <DrillTrendChart challenge={challenge} points={series} now={now} />
              ) : (
                <div className="rounded-2xl border-2 border-dashed border-black/20 bg-canvas/60 px-4 py-6 text-center">
                  <p className="text-xs sm:text-sm font-bold text-neutral-600">
                    {results.length === 0
                      ? `No attempts in the last ${RANGE_DAYS} days.`
                      : "Log on another day to unlock your trend chart."}
                  </p>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="py-2 text-center space-y-1.5">
            <p className="text-base sm:text-lg font-extrabold text-black">
              No attempts logged yet.
            </p>
            <p className="text-xs sm:text-sm font-medium text-neutral-600">
              Your first result becomes your starting point.
            </p>
          </div>
        )}

        <DrillHistoryLogger
          challenge={challenge}
          groupId={groupId ?? null}
          rosterPlayers={rosterPlayers.map((p) => ({
            id: p.id,
            name: p.name,
            username: p.username,
          }))}
          lastResult={lastResult}
          personalBest={bestValue}
        />
      </section>

      {/* Attempt Log using shared DividedList-based AttemptList */}
      {results.length > 0 && (
        <section aria-labelledby="attempts-heading">
          <AttemptList
            challenge={challenge}
            results={results}
            personalBest={bestValue}
            podiumRankById={podiumRankById}
            groupId={groupId ?? null}
            currentUserId={accountId}
            currentGuestPlayerId={guestPlayerId}
            initialVisibleCount={5}
            paddedRows={true}
            sectionHeading="Attempts"
          />
        </section>
      )}
    </main>
  );
}
