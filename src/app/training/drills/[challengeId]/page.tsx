import React from "react";
import Link from "next/link";
import { BackButton } from "@/components/ui/back-button";
import { MobileScrollHeader } from "@/components/ui/mobile-scroll-header";
import { notFound } from "next/navigation";
import {
  getActionRepository,
  getActivePlayerAccountId,
  getActiveGuestPlayerId,
} from "@/app/actions/action-context";
import { DrillTrendChart } from "@/components/training/drill-trend-chart";
import { DrillHistoryLogger, EditableAttemptRow } from "@/components/training/drill-history-client";
import {
  buildDailyBestSeries,
  formatDaysAgo,
  formatLastResultValue,
  formatMetricValue,
  formatShortDate,
  summarizeDrillTrend,
  rankPersonalBests,
  toLastResultSummary,
} from "@/lib/domain/training-history";
import { PersonalBests } from "@/components/training/personal-bests";
import { PickleballMedal } from "@/components/training/pickleball-medal";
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
  const showAllTime = range === "all";
  const now = new Date();

  const groupQuery = groupId ? `group=${encodeURIComponent(groupId)}` : "";
  const backHref = groupId ? `/training?${groupQuery}` : "/training";
  const rangeHref = (all: boolean) => {
    const query = [groupQuery, all ? "range=all" : ""].filter(Boolean).join("&");
    return `/training/drills/${challenge.id}${query ? `?${query}` : ""}`;
  };

  const header = (
    <MobileScrollHeader
      backHref={backHref}
      backLabel="Back to training"
      title={challenge.title}
    >
      <div className="space-y-2">
        <BackButton href={backHref} label="Training" ariaLabel="Back to training" />
        <div>
          <span className="text-xs font-bold text-neutral-600 block">
            {categoryLabels[challenge.skillCategory] ?? challenge.skillCategory} · {formatDrillSkillLevelLabel(challenge.skillLevels)} · History
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-black uppercase tracking-tight text-black leading-tight">
            {challenge.title}
          </h1>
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
            className="inline-flex items-center justify-center w-full min-h-[44px] px-4 rounded-xl bg-accent text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000]"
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
    groupId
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

  const summary = summarizeDrillTrend(results, challenge, now);
  const series = buildDailyBestSeries(results, challenge.higherIsBetter);
  const allTimeSummary = showAllTime ? summary : summarizeDrillTrend(allResults, challenge, now);
  const latestOverall = allTimeSummary.latest;
  const lastResult = latestOverall ? toLastResultSummary(latestOverall, now) : null;

  // All-time podium; ties go to whoever reached the result first.
  const bestValue = allTimeSummary.best;
  const podium = rankPersonalBests(allResults, challenge.higherIsBetter, 3);
  const podiumRank = new Map(podium.map((r, i) => [r.id, (i + 1) as 1 | 2 | 3]));

  const isOwnResult = (r: (typeof allResults)[number]) =>
    (accountId !== null && r.accountId === accountId) ||
    (guestPlayerId !== null && r.loggedByPlayerId === guestPlayerId);

  const isAcceptedPartnerResult = (r: (typeof allResults)[number]) =>
    !isOwnResult(r) &&
    (r.participants ?? []).some(
      (p) =>
        p.status === "accepted" &&
        ((accountId !== null && p.accountId === accountId) ||
          (guestPlayerId !== null && p.playerId === guestPlayerId)),
    );

  return (
    <main className="min-h-dvh p-4 sm:p-6 w-full max-w-2xl mx-auto space-y-6 text-black pb-28 sm:pb-24 md:pb-12">
      {header}

      {/* Headline metric */}
      <section
        data-testid="drill-history-summary"
        className="bg-surface border-2 border-black rounded-2xl p-5 sm:p-6 space-y-4"
      >
        {latestOverall ? (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-neutral-600 block">Latest</span>
                <span className="font-display text-3xl font-black text-black">
                  {formatLastResultValue(challenge, lastResult!)}
                </span>
              </div>
              {bestValue !== null && (
                <div className="text-right">
                  <span className="text-xs font-bold text-neutral-600 block">Personal best</span>
                  <span className="font-display text-lg font-black text-black">{formatMetricValue(challenge, bestValue)}</span>
                </div>
              )}
            </div>

            <p className="text-sm font-bold text-black" data-testid="drill-trend-headline">
              {results.length > 0
                ? summary.headline
                : `No attempts in the last ${RANGE_DAYS} days.`}
            </p>
            <p className="text-xs font-medium text-neutral-600">
              Last logged {formatDaysAgo(allTimeSummary.daysSinceLast ?? 0)}
              {results.length > 0 && (
                <>
                  {" · "}
                  {summary.attemptCount} {summary.attemptCount === 1 ? "attempt" : "attempts"} on {summary.dayCount}{" "}
                  {summary.dayCount === 1 ? "day" : "days"}
                  {showAllTime ? "" : ` in the last ${RANGE_DAYS} days`}
                </>
              )}
            </p>

            {/* Range toggle */}
            <div className="flex gap-2" role="group" aria-label="Date range">
              {[false, true].map((all) => {
                const active = all === showAllTime;
                return (
                  <Link
                    key={String(all)}
                    href={rangeHref(all)}
                    aria-current={active ? "page" : undefined}
                    className={`min-h-[36px] px-3 inline-flex items-center rounded-xl border-2 border-black text-xs font-bold ${
                      active ? "bg-black text-accent" : "bg-white text-black hover:bg-neutral-100"
                    }`}
                  >
                    {all ? "All time" : `Last ${RANGE_DAYS} days`}
                  </Link>
                );
              })}
            </div>

            {series.length >= 2 ? (
              <DrillTrendChart challenge={challenge} points={series} now={now} />
            ) : results.length > 0 ? (
              <p className="text-xs font-medium text-neutral-600">
                Log this drill on another day to start seeing a trend.
              </p>
            ) : null}
          </>
        ) : (
          <div className="space-y-1">
            <p className="text-sm font-bold text-black">No attempts logged yet.</p>
            <p className="text-xs font-medium text-neutral-600">Your first result becomes your starting point.</p>
          </div>
        )}

        <DrillHistoryLogger
          challenge={challenge}
          groupId={groupId ?? null}
          rosterPlayers={rosterPlayers.map((p) => ({ id: p.id, name: p.name, username: p.username }))}
          lastResult={lastResult}
        />
      </section>

      <PersonalBests
        challenge={challenge}
        ranked={podium}
        ownResultIds={podium.filter((r) => isOwnResult(r)).map((r) => r.id)}
        groupId={groupId ?? null}
      />

      {/* Attempt log */}
      {results.length > 0 && (
        <section className="space-y-2.5" aria-labelledby="attempts-heading">
          <h2 id="attempts-heading" className="font-display text-lg font-black uppercase text-black">
            Attempts
          </h2>
          <ul className="bg-surface border-2 border-black rounded-2xl divide-y divide-black/10 overflow-hidden">
            {results.map((r) => {
              const value = formatLastResultValue(challenge, {
                scorePrimary: r.scorePrimary,
                scoreSecondary: r.scoreSecondary ?? null,
                metricValue: r.metricValue,
              });
              const dateLabel = formatShortDate(r.recordedAt, now);
              const partners = (r.participants ?? [])
                .filter((p) => p.role === "partner" && p.playerName)
                .map((p) => p.playerName!);
              return (
                <li key={r.id} data-testid={`attempt-row-${r.id}`} className="px-3.5 py-2.5">
                  <EditableAttemptRow
                    resultId={r.id}
                    challenge={challenge}
                    groupId={groupId ?? null}
                    initialScorePrimary={r.scorePrimary}
                    initialScoreSecondary={r.scoreSecondary}
                    initialNotes={r.notes}
                    initialRecordedAt={r.recordedAt}
                    attemptLabel={`${value} on ${dateLabel}`}
                    canEdit={isOwnResult(r) || isAcceptedPartnerResult(r)}
                    canDelete={isOwnResult(r) || isAcceptedPartnerResult(r)}
                    isPartnerAttempt={isAcceptedPartnerResult(r)}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-black text-black">{value}</span>
                      {podiumRank.has(r.id) && <PickleballMedal rank={podiumRank.get(r.id)!} size={22} />}
                    </div>
                    <span className="text-xs font-medium text-neutral-600 block">
                      {r.recordedAt.toLocaleDateString("en-US", { weekday: "short" })}, {dateLabel}
                      {partners.length > 0 ? ` · with ${partners.join(", ")}` : ""}
                      {r.notes ? ` · ${r.notes}` : ""}
                    </span>
                  </EditableAttemptRow>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </main>
  );
}
