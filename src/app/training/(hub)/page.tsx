import React from "react";
import Link from "next/link";
import { BackButton } from "@/components/ui/back-button";
import { buttonVariants } from "@/components/ui/button";
import { MobileScrollHeader, MobileScrollStatusPill } from "@/components/ui/mobile-scroll-header";
import {
  getActionRepository,
  getActivePlayerAccountId,
  getActiveGuestPlayerId,
} from "@/app/actions/action-context";
import { can, getGroupAccess } from "@/app/actions/group-access";
import { DrillLibrary, type DrillLibraryItem } from "@/components/training/drill-library";
import { PersonalTrainingPlanCard } from "@/components/training/personal-training-plan-card";
import { GroupWeeklyPlanCard } from "@/components/training/group-weekly-plan-card";
import { TrainingCalendar } from "@/components/training/training-calendar";
import { PartnerDrillRequestsCard } from "@/components/training/partner-drill-requests-card";
import { TrainingHubTabs } from "@/components/training/training-hub-tabs";
import { PracticeProfileCard, loadPracticeProfile } from "@/components/players/practice-profile-card";
import { TargetIcon } from "@/components/ui/icons";
import { PlanProgress, isGeneratedPlanTitle } from "@/components/training/plan-progress";
import type {
  ChallengeSkillCategory,
  GroupRecord,
  GroupTrainingPlanRecord,
  GroupTrainingPlanItemRecord,
  PersonalTrainingPlanItemRecord,
} from "@/lib/domain/types";
import {
  calculateWeeklyDrillXp,
  formatWeekOf,
  getWeekNumberFromDate,
} from "@/lib/domain/training-calculator";
import { toLastResultRecord } from "@/lib/domain/training-history";

export default async function TrainingHubPage({
  searchParams,
}: {
  // `category` is also read from the URL, but only by the client-side DrillLibrary.
  searchParams: Promise<{ group?: string; year?: string; week?: string }>;
}) {
  const { group: selectedGroupId, year: queryYear, week: queryWeek } = await searchParams;
  const repo = getActionRepository();

  const accountId = await getActivePlayerAccountId();
  const { year: currentYear, weekNumber: currentWeekNumber } = getWeekNumberFromDate();

  const targetYear = queryYear ? parseInt(queryYear, 10) : currentYear;
  const targetWeekNumber = queryWeek ? parseInt(queryWeek, 10) : currentWeekNumber;
  const isViewingPastPlan =
    Boolean(queryYear || queryWeek) &&
    (targetYear < currentYear || (targetYear === currentYear && targetWeekNumber < currentWeekNumber));

  let group: GroupRecord | null = null;
  let isGroupOrganizer = false;
  let selectedGroupPlan: {
    readonly plan: GroupTrainingPlanRecord;
    readonly items: readonly GroupTrainingPlanItemRecord[];
  } | null = null;

  if (selectedGroupId) {
    const [fetchedGroup, fetchedPlan] = await Promise.all([
      repo.getGroup(selectedGroupId),
      repo.getWeeklyTrainingPlan(selectedGroupId, currentYear, currentWeekNumber),
    ]);
    group = fetchedGroup;
    selectedGroupPlan = fetchedPlan;
    if (accountId && group) {
      const access = await getGroupAccess(selectedGroupId, { group, accountId });
      isGroupOrganizer = (await can(access, "organize")).allowed;
    }
  }

  const [challenges, accountGroups] = await Promise.all([
    repo.listChallengeTemplates(selectedGroupId),
    accountId ? repo.listAccountGroups(accountId) : Promise.resolve([]),
  ]);

  let guestPlayerId: string | null = null;
  if (selectedGroupId && !accountId) {
    guestPlayerId = await getActiveGuestPlayerId(selectedGroupId);
  }

  const [personalBests, latestResults, progressSummary, currentPersonalPlan, allPersonalPlans, allAccountResults, pendingPartnerRequests, practiceProfile] = await Promise.all([
    repo.getPlayerPersonalBests(accountId ?? undefined, guestPlayerId ?? undefined),
    repo.getPlayerLatestTrainingResults(accountId ?? undefined, guestPlayerId ?? undefined),
    repo.getPlayerTrainingProgress(accountId ?? undefined, guestPlayerId ?? undefined),
    accountId && !selectedGroupId
      ? repo.getPersonalWeeklyTrainingPlan(accountId, targetYear, targetWeekNumber)
      : Promise.resolve(null),
    accountId && !selectedGroupId
      ? repo.listPersonalTrainingPlans(accountId)
      : Promise.resolve([]),
    accountId && !selectedGroupId
      ? repo.listAccountTrainingResults(accountId)
      : Promise.resolve([]),
    accountId && !selectedGroupId
      ? repo.listPendingPartnerTrainingRequests(accountId)
      : Promise.resolve([]),
    accountId && !selectedGroupId
      ? loadPracticeProfile(accountId)
      : Promise.resolve(null),
  ]);

  const lastResults = toLastResultRecord(latestResults);

  let personalCompletedChallengeIds: string[] = [];
  let personalWeeklyAttemptCounts: Record<string, number> = {};
  let personalWeeklyDrillXp: Record<string, number> = {};
  let personalPlanChallengeIds = new Set<string>();
  if (currentPersonalPlan) {
    const planResults = await repo.listTrainingResultsForPersonalPlan(currentPersonalPlan.plan.id);
    personalCompletedChallengeIds = Array.from(new Set(planResults.map((r) => r.challengeId)));
    personalWeeklyAttemptCounts = planResults.reduce<Record<string, number>>((acc, r) => {
      acc[r.challengeId] = (acc[r.challengeId] ?? 0) + 1;
      return acc;
    }, {});
    const targetsByChallenge = new Map<string, number | null>(
      currentPersonalPlan.items.map((i) => [
        i.challengeId,
        i.targetBenchmark ?? i.challenge?.defaultTargetGoal ?? null,
      ]),
    );
    const higherIsBetterByChallenge = new Map<string, boolean>(
      currentPersonalPlan.items.map((i) => [i.challengeId, i.challenge?.higherIsBetter ?? true]),
    );
    personalWeeklyDrillXp = calculateWeeklyDrillXp({
      planResults,
      targetsByChallenge,
      higherIsBetterByChallenge,
      personalBests,
    }).byChallenge;
    personalPlanChallengeIds = new Set(currentPersonalPlan.items.map((i) => i.challengeId));
  }

  let groupCompletedChallengeIds: string[] = [];
  if (selectedGroupPlan && (accountId || guestPlayerId)) {
    const gResults = await repo.listTrainingResultsForPlan(selectedGroupPlan.plan.id);
    groupCompletedChallengeIds = gResults
      .filter((r) => (accountId && r.accountId === accountId) || (guestPlayerId && r.loggedByPlayerId === guestPlayerId))
      .map((r) => r.challengeId);
  }

  const groupPlayersList =
    !selectedGroupId && accountGroups.length > 0
      ? await Promise.all(
          accountGroups.map(async (g) => ({
            group: g,
            players: await repo.listPlayers(g.id, { includeInactive: false }),
          })),
        )
      : [];

  const seenPartnerKeys = new Set<string>();
  const personalPartnerOptions: { id: string; name: string; username?: string | null }[] = [];
  for (const { players } of groupPlayersList) {
    for (const p of players) {
      if (accountId && p.accountId === accountId) continue;
      const key = p.accountId ?? p.id;
      if (seenPartnerKeys.has(key)) continue;
      seenPartnerKeys.add(key);
      personalPartnerOptions.push({ id: p.id, name: p.name, username: p.username });
    }
  }

  const userGroupPlans =
    groupPlayersList.length > 0
      ? await Promise.all(
          groupPlayersList.map(async ({ group: g, players }) => {
            const planData = await repo.getWeeklyTrainingPlan(g.id, currentYear, currentWeekNumber);
            if (!planData || planData.items.length === 0) return null;

            let compIds: string[] = [];
            let attemptCounts: Record<string, number> = {};
            if (accountId) {
              const gResults = await repo.listTrainingResultsForPlan(planData.plan.id);
              const ownResults = gResults.filter((r) => r.accountId === accountId);
              compIds = ownResults.map((r) => r.challengeId);
              attemptCounts = ownResults.reduce<Record<string, number>>((acc, r) => {
                acc[r.challengeId] = (acc[r.challengeId] ?? 0) + 1;
                return acc;
              }, {});
            }

            const isOrg = Boolean(g.isHost || g.isOrganizer);

            const roster = players
              .filter((p) => !(accountId && p.accountId === accountId))
              .map((p) => ({
                id: p.id,
                name: p.name,
                username: p.username,
              }));

            return {
              group: g,
              plan: planData.plan,
              items: planData.items,
              completedChallengeIds: compIds,
              weeklyAttemptCounts: attemptCounts,
              isOrganizer: isOrg,
              rosterPlayers: roster,
            };
          }),
        ).then((res) => res.filter((r): r is NonNullable<typeof r> => r !== null))
      : [];

  let rosterPlayers: { id: string; name: string; username?: string | null }[] = [];
  if (selectedGroupId) {
    const players = await repo.listPlayers(selectedGroupId, { includeInactive: false });
    rosterPlayers = players
      .filter((p) => !(accountId && p.accountId === accountId) && !(guestPlayerId && p.id === guestPlayerId))
      .map((p) => ({ id: p.id, name: p.name, username: p.username }));
  }

  const planItemMap = new Map<string, GroupTrainingPlanItemRecord>(
    selectedGroupPlan?.items.map((i) => [i.challengeId, i]) ?? []
  );
  const personalPlanItemMap = new Map<string, PersonalTrainingPlanItemRecord>(
    currentPersonalPlan?.items.map((i) => [i.challengeId, i]) ?? []
  );

  const targetChallenges = selectedGroupId
    ? selectedGroupPlan
      ? challenges.filter((c) => planItemMap.has(c.id))
      : []
    : challenges;

  const personalBestsRecord: Record<string, number> = Object.fromEntries(personalBests);
  const recentResultsByChallenge: Record<string, typeof allAccountResults[number][]> = {};
  const totalAttemptsByChallenge: Record<string, number> = {};
  for (const r of allAccountResults) {
    totalAttemptsByChallenge[r.challengeId] = (totalAttemptsByChallenge[r.challengeId] ?? 0) + 1;
    const list = recentResultsByChallenge[r.challengeId];
    if (!list) {
      recentResultsByChallenge[r.challengeId] = [r];
    } else if (list.length < 5) {
      list.push(r);
    }
  }

  const libraryItems: DrillLibraryItem[] = targetChallenges.map((challenge) => {
    const planItem = selectedGroupPlan
      ? planItemMap.get(challenge.id)
      : personalPlanItemMap.get(challenge.id);
    return {
      challenge,
      personalBest: personalBests.get(challenge.id),
      lastResult: lastResults[challenge.id] ?? null,
      recentResults: recentResultsByChallenge[challenge.id] ?? [],
      totalAttemptCount: totalAttemptsByChallenge[challenge.id] ?? 0,
      groupId: selectedGroupId,
      planItemId: planItem?.id,
      targetBenchmark: planItem?.targetBenchmark,
      customGoalDescription: planItem?.customGoalDescription,
      rosterPlayers: selectedGroupId ? rosterPlayers : personalPartnerOptions,
      currentUserId: accountId,
      isCompletedThisWeek:
        personalCompletedChallengeIds.includes(challenge.id) ||
        groupCompletedChallengeIds.includes(challenge.id),
      isInPersonalPlan: personalPlanChallengeIds.has(challenge.id),
    };
  });

  const allCategories: { key: ChallengeSkillCategory; label: string }[] = [
    { key: "dinking", label: "Dinking" },
    { key: "third_shot", label: "Third Shot" },
    { key: "serving", label: "Serving" },
    { key: "volleys", label: "Volleys" },
    { key: "resets", label: "Resets" },
    { key: "conditioning", label: "Conditioning" },
    { key: "strategy", label: "Strategy" },
  ];

  // Only offer categories that have drills to show (e.g. no "Conditioning" pill while it has none).
  const availableCategories = allCategories.filter((cat) =>
    targetChallenges.some((c) => c.skillCategory === cat.key),
  );

  const categories = [
    { key: "all" as const, label: selectedGroupId && selectedGroupPlan ? "All Plan Drills" : "All Drills" },
    ...availableCategories,
  ];

  const planCompletedCount = selectedGroupPlan
    ? selectedGroupPlan.items.filter((item) => groupCompletedChallengeIds.includes(item.challengeId)).length
    : 0;
  const planTotalCount = selectedGroupPlan?.items.length ?? 0;

  const personalPlanTotalCount = currentPersonalPlan?.items.length ?? 0;
  const personalPlanCompletedCount = currentPersonalPlan
    ? currentPersonalPlan.items.filter((item) =>
        personalCompletedChallengeIds.includes(item.challengeId),
      ).length
    : 0;

  const scrollProgressCount = selectedGroupId
    ? planTotalCount > 0
      ? `${planCompletedCount}/${planTotalCount}`
      : null
    : personalPlanTotalCount > 0
      ? `${personalPlanCompletedCount}/${personalPlanTotalCount}`
      : null;

  const suggestedSkill = practiceProfile
    ? (() => {
        const unpracticed = practiceProfile.skills.find((s) => s.attempts === 0);
        if (unpracticed && practiceProfile.practicedCount > 0) {
          return { key: unpracticed.key, label: unpracticed.label };
        }
        if (
          practiceProfile.leastPracticed &&
          practiceProfile.mostPracticed &&
          practiceProfile.leastPracticed.attempts < practiceProfile.mostPracticed.attempts
        ) {
          return {
            key: practiceProfile.leastPracticed.key,
            label: practiceProfile.leastPracticed.label,
          };
        }
        return null;
      })()
    : null;

  return (
    <main className="min-h-dvh p-4 pt-8 sm:p-6 sm:pt-8 md:pt-6 lg:p-8 w-full max-w-xl md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto space-y-5 text-black pb-28 sm:pb-24 md:pb-12">
      {/* Page Header */}
      <MobileScrollHeader
        backHref={selectedGroupId ? `/g/${selectedGroupId}` : undefined}
        backLabel="Back to group"
        title={selectedGroupId && group ? group.name : "Training"}
        rightSlot={
          scrollProgressCount ? (
            <MobileScrollStatusPill label={scrollProgressCount} tone="accent" />
          ) : undefined
        }
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-4xl sm:text-5xl font-black uppercase tracking-tight text-black leading-none">
              {selectedGroupId ? "Weekly Training" : "Training & Challenges"}
            </h1>
            {selectedGroupId && group && (
              <span className="text-xs font-bold text-neutral-600 block mt-0.5">{group.name}</span>
            )}
          </div>

          {selectedGroupId && (
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <BackButton
                href={`/g/${selectedGroupId}`}
                label="Group"
                ariaLabel="Back to group"
              />
              {/* With no plan, the empty state below already offers Browse All Drills. */}
              {selectedGroupPlan && (
                <Link
                  href="/training"
                  className={buttonVariants({
                    variant: "secondary",
                    size: "sm",
                    className: "min-h-11 font-bold",
                  })}
                >
                  Browse All Drills
                </Link>
              )}
            </div>
          )}
        </div>
      </MobileScrollHeader>

      {/* Group Weekly Training Header Banner */}
      {selectedGroupId && selectedGroupPlan && (
        <section
          data-testid="group-training-header"
          className="bg-surface border-2 border-black rounded-2xl p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold text-neutral-600 block">
                Week of {formatWeekOf(selectedGroupPlan.plan.year, selectedGroupPlan.plan.weekNumber)}
              </span>
              <h2 className="font-display text-lg sm:text-xl font-black uppercase text-black leading-tight">
                {isGeneratedPlanTitle(selectedGroupPlan.plan.title) ? "This Week's Drills" : selectedGroupPlan.plan.title}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              {isGroupOrganizer && (
                <Link
                  href={`/g/${selectedGroupId}/training/plan/new?returnTo=${encodeURIComponent(`/training?group=${selectedGroupId}`)}`}
                  className={buttonVariants({
                    variant: "secondary",
                    size: "sm",
                    className: "min-h-11 font-bold",
                  })}
                >
                  Edit Plan
                </Link>
              )}
            </div>
          </div>

          {selectedGroupPlan.plan.focusNotes && (
            <p className="text-xs sm:text-sm font-medium text-neutral-800 bg-white p-3.5 rounded-xl border-2 border-black">
              <span className="font-black text-black">Coach Focus Notes:</span> {selectedGroupPlan.plan.focusNotes}
            </p>
          )}

          <PlanProgress completed={planCompletedCount} total={planTotalCount} />
        </section>
      )}

      {/* Empty State when group has no plan */}
      {selectedGroupId && !selectedGroupPlan && (
        <section
          data-testid="group-training-empty"
          className="bg-surface border-2 border-black rounded-2xl p-5 sm:p-6 text-center space-y-3.5"
        >
          <div className="w-10 h-10 rounded-xl bg-white border-2 border-black flex items-center justify-center mx-auto">
            <TargetIcon className="w-5 h-5 text-black" />
          </div>
          <div>
            <h2 className="font-display text-lg sm:text-xl font-black uppercase text-black">
              No Weekly Plan Active
            </h2>
            <p className="text-xs sm:text-sm font-medium text-neutral-600 mt-1 max-w-md mx-auto">
              {group?.name ?? "This group"} has not published a weekly training plan for Week of {formatWeekOf(currentYear, currentWeekNumber)}.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            {isGroupOrganizer && (
              <Link
                href={`/g/${selectedGroupId}/training/plan/new?returnTo=${encodeURIComponent(`/training?group=${selectedGroupId}`)}`}
                className={buttonVariants({
                  variant: "primary",
                  size: "md",
                  className: "w-full sm:w-auto font-bold",
                })}
              >
                Create Weekly Plan →
              </Link>
            )}
            <Link
              href="/training"
              className={buttonVariants({
                variant: "secondary",
                size: "md",
                className: "w-full sm:w-auto font-bold",
              })}
            >
              Browse All Drills →
            </Link>
          </div>
        </section>
      )}

      {/* Personal Training Hub: divided into Your Training tab and Drill Library tab */}
      {!selectedGroupId ? (
        <TrainingHubTabs
          trainingContent={
            <>
              <PartnerDrillRequestsCard requests={pendingPartnerRequests} />

              {practiceProfile && <PracticeProfileCard profile={practiceProfile} />}

              <PersonalTrainingPlanCard
                currentPlan={currentPersonalPlan}
                completedChallengeIds={personalCompletedChallengeIds}
                weeklyAttemptCounts={personalWeeklyAttemptCounts}
                weeklyDrillXp={personalWeeklyDrillXp}
                isSignedIn={Boolean(accountId)}
                currentAccountId={accountId}
                availableChallenges={challenges.filter((c) => c.participantFormat !== "group")}
                rosterPlayers={personalPartnerOptions}
                currentYear={targetYear}
                currentWeekNumber={targetWeekNumber}
                lastResults={lastResults}
                personalBests={personalBestsRecord}
                recentResultsByChallenge={recentResultsByChallenge}
                pastPlans={allPersonalPlans.filter(
                  (p) =>
                    p.plan.year < currentYear ||
                    (p.plan.year === currentYear && p.plan.weekNumber < currentWeekNumber),
                )}
                isViewingPastPlan={isViewingPastPlan}
                suggestedSkill={suggestedSkill}
              />

              {/* Group Weekly Training Plans for groups user is a member of */}
              {userGroupPlans.map(({ group: grp, plan, items, completedChallengeIds: cIds, weeklyAttemptCounts: wCounts, isOrganizer: isOrg, rosterPlayers: rPlayers }) => (
                <GroupWeeklyPlanCard
                  key={plan.id}
                  group={grp}
                  plan={plan}
                  items={items}
                  completedChallengeIds={cIds}
                  weeklyAttemptCounts={wCounts}
                  currentUserId={accountId}
                  rosterPlayers={rPlayers}
                  isOrganizer={isOrg}
                  lastResults={lastResults}
                  personalBests={personalBestsRecord}
                  recentResultsByChallenge={recentResultsByChallenge}
                />
              ))}

              {/* All-time practice totals */}
              {(accountId || guestPlayerId) && (
                <section
                  aria-labelledby="practice-totals-heading"
                  data-testid="practice-totals"
                  className="bg-surface border-2 border-black rounded-2xl p-5"
                >
                  <h2 id="practice-totals-heading" className="font-subtitle text-sm sm:text-base font-extrabold text-black leading-tight mb-3 sm:mb-4">
                    All-time practice
                  </h2>
                  <dl className="grid grid-cols-2 gap-y-5 md:flex md:flex-nowrap">
                    {[
                      { label: "Attempts logged", value: progressSummary.totalCompleted },
                      { label: "Personal bests", value: progressSummary.personalBestsCount },
                      { label: "Days practiced", value: progressSummary.totalDaysPracticed },
                      { label: "Practice points", value: progressSummary.totalImprovementPoints },
                    ].map(({ label, value }, index) => {
                      const divider =
                        index === 0 || index === 2
                          ? "after:block"
                          : index === 1
                          ? "after:hidden md:after:block"
                          : "after:hidden";
                      const spacing = index % 2 === 1 ? "pl-5 md:pl-0" : "";
                      return (
                        <div
                          key={label}
                          className={`relative flex flex-col gap-1 min-w-0 pr-5 md:pr-7 md:mr-7 last:pr-0 last:mr-0 ${spacing} after:content-[''] after:absolute after:right-0 after:top-1 after:bottom-1 after:w-0.5 after:rounded-full after:bg-black/15 ${divider}`}
                        >
                          <dt className="text-sm sm:text-[15px] font-medium text-neutral-600 leading-5 truncate">{label}</dt>
                          <dd className="font-display text-[30px] sm:text-[32px] font-bold leading-none tracking-tight text-black tabular-nums">
                            {value.toLocaleString("en-US")}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </section>
              )}

              {/* Training Activity Calendar */}
              <TrainingCalendar
                trainingResults={allAccountResults}
                challenges={challenges}
                personalBests={personalBests}
                currentStreakWeeks={progressSummary.currentStreakWeeks}
                isSignedIn={Boolean(accountId)}
                pastPlans={allPersonalPlans}
                rosterPlayers={personalPartnerOptions}
                currentAccountId={accountId}
              />
            </>
          }
          libraryContent={
            <DrillLibrary
              categories={categories}
              items={libraryItems}
              scopeLabel="the drill library"
            />
          }
        />
      ) : (
        <DrillLibrary
          categories={categories}
          items={libraryItems}
          scopeLabel="this week's plan"
        />
      )}
    </main>
  );
}
