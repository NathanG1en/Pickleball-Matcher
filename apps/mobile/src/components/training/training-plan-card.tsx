import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";

import type { TrainingPlanSummary, TrainingResultItem } from "@relly/api-client";
import type { ChallengeTemplateRecord } from "@relly/core";
import { borders, colors, radii, spacing, typography } from "@relly/design-tokens";
import { DrillLogSheet } from "@/components/training/drill-log-sheet";
import {
  BoltIcon,
  BottomSheet,
  Button,
  Card,
  InfoIcon,
  PlayersIcon,
  RellyMascot,
  RellyText,
  TrainingIcon,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

const CATEGORY_LABELS: Record<string, string> = {
  dinking: "Dinking",
  third_shot: "Third Shot",
  serving: "Serving",
  volleys: "Volleys",
  resets: "Resets",
  conditioning: "Conditioning",
  strategy: "Strategy",
};

const ALL_PICKER_CATEGORIES = [
  { key: "all", label: "All Drills" },
  { key: "dinking", label: "Dinking" },
  { key: "third_shot", label: "Third Shot" },
  { key: "serving", label: "Serving" },
  { key: "volleys", label: "Volleys" },
  { key: "resets", label: "Resets" },
  { key: "conditioning", label: "Conditioning" },
  { key: "strategy", label: "Strategy" },
] as const;

function getSundayFromYearWeek(year: number, weekNumber: number): Date {
  const jan1 = new Date(year, 0, 1);
  const firstSunday = new Date(year, 0, 1 - jan1.getDay());
  const target = new Date(firstSunday);
  target.setDate(firstSunday.getDate() + (weekNumber - 1) * 7);
  return target;
}

function getYearWeekFromDate(d: Date): { year: number; weekNumber: number } {
  const year = d.getFullYear();
  const jan1 = new Date(year, 0, 1);
  const firstSunday = new Date(year, 0, 1 - jan1.getDay());
  const diffDays = Math.floor((d.getTime() - firstSunday.getTime()) / (24 * 60 * 60 * 1000));
  return { year, weekNumber: Math.floor(diffDays / 7) + 1 };
}

function formatWeekRangeShort(year: number, weekNumber: number): string {
  const start = getSundayFromYearWeek(year, weekNumber);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const startMonth = start.toLocaleDateString(undefined, { month: "short" });
  const endMonth = end.toLocaleDateString(undefined, { month: "short" });
  if (startMonth === endMonth) {
    return `${startMonth} ${start.getDate()} – ${end.getDate()}`;
  }
  return `${startMonth} ${start.getDate()} – ${endMonth} ${end.getDate()}`;
}

function formatWeekOf(year: number, weekNumber: number): string {
  const start = getSundayFromYearWeek(year, weekNumber);
  return start.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export interface TrainingPlanCardProps {
  readonly plans: readonly TrainingPlanSummary[];
  readonly drills: readonly ChallengeTemplateRecord[];
  readonly recentResults: readonly TrainingResultItem[];
  readonly personalBests: Readonly<Record<string, number>>;
  readonly currentYear: number;
  readonly currentWeekNumber: number;
}

/**
 * 1:1 match of `PersonalTrainingPlanCard` in
 * `apps/web/src/components/training/personal-training-plan-card.tsx`:
 * - 38px neon-lime target icon + `TRAINING PLAN` + `< week range >` switcher + `Edit` button
 * - Chunky progress bar + `completed/total` + tappable `⚡ +X XP ⓘ` breakdown popover
 * - Hairline-divided drill rows opening `DrillLogSheet`
 * - `Pick Focus Drills` BottomSheet (`N / 6`, search bar, horizontal category pills, `+`/`✓` toggle)
 */
export function TrainingPlanCard({
  plans,
  drills,
  recentResults,
  personalBests,
  currentYear,
  currentWeekNumber,
}: TrainingPlanCardProps) {
  const { api } = useAuth();
  const queryClient = useQueryClient();

  const [selectedWeek, setSelectedWeek] = useState({
    year: currentYear,
    weekNumber: currentWeekNumber,
  });
  const [editSheetOpen, setEditSheetOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState("");
  const [pickerCategory, setPickerCategory] = useState("all");
  const [showXpBreakdown, setShowXpBreakdown] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);
  const [activeDrill, setActiveDrill] = useState<{
    readonly challenge: ChallengeTemplateRecord;
    readonly planItemId: string;
    readonly targetBenchmark: number | null;
  } | null>(null);

  const drillById = useMemo(() => new Map(drills.map((d) => [d.id, d])), [drills]);

  const activePlan = useMemo(
    () =>
      plans.find(
        (p) =>
          p.plan.year === selectedWeek.year && p.plan.weekNumber === selectedWeek.weekNumber,
      ) ?? null,
    [plans, selectedWeek.year, selectedWeek.weekNumber],
  );

  const items = useMemo(
    () =>
      (activePlan?.items ?? []).map((item) => ({
        ...item,
        challenge: item.challenge ?? drillById.get(item.challengeId),
      })),
    [activePlan, drillById],
  );

  const completedSet = useMemo(
    () => new Set(activePlan?.completedChallengeIds ?? []),
    [activePlan],
  );

  const completedCount = items.filter((i) => completedSet.has(i.challengeId)).length;
  const progressPercent =
    items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0;
  const totalWeekXp = completedCount * 10;

  const isDifferentWeek =
    selectedWeek.year !== currentYear || selectedWeek.weekNumber !== currentWeekNumber;

  function stepWeek(delta: number) {
    const sun = getSundayFromYearWeek(selectedWeek.year, selectedWeek.weekNumber);
    sun.setDate(sun.getDate() + delta * 7);
    setSelectedWeek(getYearWeekFromDate(sun));
    setShowXpBreakdown(false);
  }

  const addDrillMutation = useMutation({
    mutationFn: (challengeId: string) =>
      api.training.addPlanDrill({
        challengeId,
        weekOverride: selectedWeek,
      }),
    onSuccess: () => {
      setPickerError(null);
      void queryClient.invalidateQueries({ queryKey: ["training"] });
    },
    onError: (err) => {
      setPickerError(err instanceof Error ? err.message : "Could not add drill.");
    },
  });

  const removeDrillMutation = useMutation({
    mutationFn: (challengeId: string) =>
      api.training.removePlanDrill({
        challengeId,
        weekOverride: selectedWeek,
      }),
    onSuccess: () => {
      setPickerError(null);
      void queryClient.invalidateQueries({ queryKey: ["training"] });
    },
    onError: (err) => {
      setPickerError(err instanceof Error ? err.message : "Could not remove drill.");
    },
  });

  const visibleDrills = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return drills.filter((d) => {
      if (pickerCategory !== "all" && d.skillCategory !== pickerCategory) return false;
      if (!q) return true;
      const catLabel = (CATEGORY_LABELS[d.skillCategory] ?? d.skillCategory).toLowerCase();
      return (
        d.title.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        catLabel.includes(q)
      );
    });
  }, [drills, pickerCategory, pickerSearch]);

  const weekRangeStr = formatWeekRangeShort(selectedWeek.year, selectedWeek.weekNumber);
  const weekOfStr = formatWeekOf(selectedWeek.year, selectedWeek.weekNumber);

  return (
    <>
      <Card style={styles.sectionCard}>
        {/* Header: 38px neon-lime target icon + title/week switcher + Edit */}
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <View style={styles.limeIconBox}>
              <TrainingIcon size={20} color={colors.ink} />
            </View>
            <View style={styles.flex}>
              <RellyText variant="display" style={styles.cardTitle} numberOfLines={1}>
                TRAINING PLAN
              </RellyText>
              <View style={styles.weekSwitcher}>
                <Pressable onPress={() => stepWeek(-1)} hitSlop={8} accessibilityRole="button">
                  <RellyText variant="extrabold" style={styles.weekArrow}>
                    ‹
                  </RellyText>
                </Pressable>
                <RellyText variant="bold" style={styles.weekRangeText}>
                  {weekRangeStr}
                </RellyText>
                <Pressable onPress={() => stepWeek(1)} hitSlop={8} accessibilityRole="button">
                  <RellyText variant="extrabold" style={styles.weekArrow}>
                    ›
                  </RellyText>
                </Pressable>
                {isDifferentWeek ? (
                  <Pressable
                    onPress={() =>
                      setSelectedWeek({ year: currentYear, weekNumber: currentWeekNumber })
                    }
                  >
                    <RellyText variant="bold" style={styles.currentWeekLink}>
                      Current Week →
                    </RellyText>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </View>

          <Button
            label="Edit"
            variant="secondary"
            size="sm"
            onPress={() => setEditSheetOpen(true)}
          />
        </View>

        {/* Progress Bar + Count + Tappable XP Badge */}
        {items.length > 0 ? (
          <View style={styles.progressSection}>
            <View style={styles.progressRow}>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${progressPercent}%` }]} />
              </View>
              <RellyText variant="mono" style={styles.progressCount}>
                {completedCount}/{items.length}
              </RellyText>
              <Pressable
                onPress={() => setShowXpBreakdown((v) => !v)}
                accessibilityRole="button"
              >
                <View style={[styles.xpPill, showXpBreakdown && styles.xpPillActive]}>
                  <BoltIcon size={13} fill={colors.warning} />
                  <RellyText variant="extrabold" style={styles.xpPillText}>
                    {totalWeekXp > 0 ? `+${totalWeekXp} XP` : "0 XP"}
                  </RellyText>
                  <InfoIcon size={13} color={colors.mutedStrong} />
                </View>
              </Pressable>
            </View>

            {showXpBreakdown ? (
              <View style={styles.xpBreakdownBox}>
                <RellyText variant="extrabold" style={styles.xpBreakdownTitle}>
                  HOW XP WORKS
                </RellyText>
                <View style={styles.xpGrid}>
                  <View style={styles.xpPair}>
                    <RellyText variant="bold" style={styles.xpKey}>
                      Log a drill
                    </RellyText>
                    <RellyText variant="extrabold" style={styles.xpVal}>
                      +10 XP
                    </RellyText>
                  </View>
                  <View style={styles.xpPair}>
                    <RellyText variant="bold" style={styles.xpKey}>
                      Daily bonus
                    </RellyText>
                    <RellyText variant="extrabold" style={styles.xpVal}>
                      +5 XP
                    </RellyText>
                  </View>
                  <View style={styles.xpPair}>
                    <RellyText variant="bold" style={styles.xpKey}>
                      Hit target
                    </RellyText>
                    <RellyText variant="extrabold" style={styles.xpVal}>
                      +15 XP
                    </RellyText>
                  </View>
                  <View style={styles.xpPair}>
                    <RellyText variant="bold" style={styles.xpKey}>
                      New PB
                    </RellyText>
                    <RellyText variant="extrabold" style={styles.xpVal}>
                      +25 XP
                    </RellyText>
                  </View>
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Empty State vs Drill Rows */}
        {items.length === 0 ? (
          <View style={styles.dashedEmpty}>
            <RellyMascot pose="confused" size={84} />
            <RellyText variant="extrabold" style={styles.emptyTitle}>
              No drills in this week yet
            </RellyText>
            <RellyText variant="body" style={styles.emptyDesc}>
              Pick up to 6 focus drills to practice this week.
            </RellyText>
            <Button
              label="+ Pick Focus Drills"
              size="sm"
              onPress={() => {
                setPickerCategory("all");
                setPickerSearch("");
                setEditSheetOpen(true);
              }}
            />
          </View>
        ) : (
          <View style={styles.dividedList}>
            {items.map((item, idx) => {
              const isCompleted = completedSet.has(item.challengeId);
              const drill = item.challenge;
              const target = item.targetBenchmark ?? drill?.defaultTargetGoal ?? null;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    if (drill) {
                      setActiveDrill({
                        challenge: drill,
                        planItemId: item.id,
                        targetBenchmark: item.targetBenchmark ?? null,
                      });
                    }
                  }}
                  accessibilityRole="button"
                >
                  <View style={[styles.drillRow, idx > 0 && styles.rowBorder]}>
                    <View style={[styles.checkbox, isCompleted && styles.checkboxDone]}>
                      {isCompleted ? (
                        <RellyText variant="extrabold" style={styles.checkMark}>
                          ✓
                        </RellyText>
                      ) : null}
                    </View>

                    <View style={styles.flex}>
                      <RellyText variant="bold" style={styles.drillRowTitle} numberOfLines={1}>
                        {drill?.title ?? "Drill"}
                      </RellyText>
                      {target != null && drill ? (
                        <RellyText variant="body" style={styles.drillRowMeta} numberOfLines={1}>
                          Target: {target} {drill.scoreUnit || "reps"}
                        </RellyText>
                      ) : null}
                    </View>

                    <View style={styles.xpRight}>
                      <View style={styles.drillXpRow}>
                        <BoltIcon
                          size={14}
                          fill={isCompleted ? colors.accent : colors.warning}
                        />
                        <RellyText variant="display" style={styles.drillXp}>
                          +10 XP
                        </RellyText>
                      </View>
                      {!isCompleted ? (
                        <RellyText variant="bold" style={styles.bonusText}>
                          +bonus
                        </RellyText>
                      ) : null}
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </Card>

      {/* Pick Focus Drills BottomSheet (opened by Edit & + Pick Focus Drills) */}
      <BottomSheet
        visible={editSheetOpen}
        onClose={() => setEditSheetOpen(false)}
        title={`PICK FOCUS DRILLS  (${items.length}/6)`}
        subtitle={`Week of ${weekOfStr}`}
      >
        {pickerError ? (
          <View style={styles.errorBanner}>
            <RellyText variant="bold" style={styles.errorBannerText}>
              {pickerError}
            </RellyText>
          </View>
        ) : null}

        {/* Search Input */}
        <View style={styles.searchBox}>
          <PlayersIcon size={16} color={colors.muted} />
          <TextInput
            value={pickerSearch}
            onChangeText={setPickerSearch}
            placeholder="Search drills..."
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.searchInput}
          />
        </View>

        {/* Horizontal Category Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryStrip}
        >
          {ALL_PICKER_CATEGORIES.map((cat) => {
            const active = pickerCategory === cat.key;
            return (
              <Pressable key={cat.key} onPress={() => setPickerCategory(cat.key)}>
                <View style={[styles.catPill, active && styles.catPillActive]}>
                  <RellyText
                    variant="bold"
                    style={[styles.catPillText, active && styles.catPillTextActive]}
                  >
                    {cat.label}
                  </RellyText>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Drill List */}
        <View style={styles.pickerList}>
          {visibleDrills.length === 0 ? (
            <View style={styles.emptySearchBox}>
              <RellyText variant="bold" style={styles.emptyTitle}>
                No matching drills found
              </RellyText>
              <Button
                label="Clear Filters"
                size="sm"
                onPress={() => {
                  setPickerSearch("");
                  setPickerCategory("all");
                }}
              />
            </View>
          ) : (
            visibleDrills.map((drill) => {
              const inPlan = items.some((i) => i.challengeId === drill.id);
              const limitReached = items.length >= 6 && !inPlan;
              const busy = addDrillMutation.isPending || removeDrillMutation.isPending;

              return (
                <View
                  key={drill.id}
                  style={[styles.pickerRow, inPlan && styles.pickerRowSelected]}
                >
                  <View style={styles.flex}>
                    <RellyText variant="bold" style={styles.drillRowTitle}>
                      {drill.title}
                    </RellyText>
                    <RellyText variant="body" style={styles.drillRowMeta}>
                      {CATEGORY_LABELS[drill.skillCategory] ?? drill.skillCategory}
                    </RellyText>
                  </View>

                  <Pressable
                    disabled={busy || limitReached}
                    onPress={() => {
                      if (inPlan) removeDrillMutation.mutate(drill.id);
                      else addDrillMutation.mutate(drill.id);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={
                      inPlan
                        ? `Remove ${drill.title} from week`
                        : `Add ${drill.title} to week`
                    }
                  >
                    <View
                      style={[
                        styles.toggleCircle,
                        inPlan && styles.toggleCircleAdded,
                        limitReached && styles.toggleCircleDisabled,
                      ]}
                    >
                      <RellyText variant="extrabold" style={styles.toggleCircleText}>
                        {inPlan ? "✓" : "+"}
                      </RellyText>
                    </View>
                  </Pressable>
                </View>
              );
            })
          )}
        </View>
      </BottomSheet>

      {/* Drill Log Sheet when tapping a plan drill */}
      <DrillLogSheet
        visible={activeDrill !== null}
        onClose={() => setActiveDrill(null)}
        challenge={activeDrill?.challenge ?? null}
        planItemId={activeDrill?.planItemId ?? null}
        targetBenchmark={activeDrill?.targetBenchmark ?? null}
        personalBest={
          activeDrill ? (personalBests[activeDrill.challenge.id] ?? null) : null
        }
        recentResults={
          activeDrill
            ? recentResults.filter((r) => r.challengeId === activeDrill.challenge.id)
            : []
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sectionCard: { gap: 14, borderRadius: 20 },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  headerLeft: { flex: 1, flexDirection: "row", alignItems: "flex-start", gap: 10 },
  limeIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: { fontSize: 24, lineHeight: 26, color: colors.ink },
  weekSwitcher: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    marginTop: 2,
  },
  weekArrow: { fontSize: 16, color: colors.mutedStrong, paddingHorizontal: 2 },
  weekRangeText: { fontSize: 12, color: colors.mutedStrong },
  currentWeekLink: {
    fontSize: 12,
    color: colors.mutedStrong,
    textDecorationLine: "underline",
    marginLeft: 4,
  },

  progressSection: { gap: 10 },
  progressRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  progressTrack: {
    flex: 1,
    height: 16,
    borderRadius: 8,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: "#F3F4F6",
    overflow: "hidden",
  },
  progressFill: { height: "100%", backgroundColor: colors.accent },
  progressCount: { fontSize: 13, color: colors.ink },
  xpPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: radii.pill,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  xpPillActive: { backgroundColor: colors.accent },
  xpPillText: { fontSize: 12, color: colors.ink },
  xpBreakdownBox: {
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: "#F3F4F6",
    padding: 12,
    gap: 8,
  },
  xpBreakdownTitle: { fontSize: 11, letterSpacing: 0.5, color: colors.ink },
  xpGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  xpPair: {
    width: "47%",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  xpKey: { fontSize: 12, color: colors.mutedStrong },
  xpVal: { fontSize: 12, color: colors.ink },

  dashedEmpty: {
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "rgba(0,0,0,0.3)",
    borderRadius: 16,
    backgroundColor: colors.white,
    padding: spacing.lg,
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: { fontSize: 14, color: colors.ink, textAlign: "center" },
  emptyDesc: { fontSize: 12, color: colors.mutedStrong, textAlign: "center" },

  dividedList: { borderTopWidth: 1, borderTopColor: colors.divider },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  drillRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 13,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxDone: { backgroundColor: colors.accent },
  checkMark: { fontSize: 13, color: colors.ink },
  drillRowTitle: { fontSize: 14, color: colors.ink },
  drillRowMeta: { fontSize: 12, color: colors.mutedStrong, marginTop: 2 },
  xpRight: { alignItems: "flex-end" },
  drillXpRow: { flexDirection: "row", alignItems: "center", gap: 3 },
  drillXp: { fontSize: 17, lineHeight: 19, color: colors.ink },
  bonusText: { fontSize: 11, color: colors.mutedStrong },

  errorBanner: {
    backgroundColor: colors.warning,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 12,
    padding: 10,
  },
  errorBannerText: { fontSize: 12, color: colors.ink },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 46,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  searchInput: {
    flex: 1,
    minHeight: 42,
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  categoryStrip: { gap: 8, paddingVertical: 2 },
  catPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radii.pill,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  catPillActive: { backgroundColor: colors.ink },
  catPillText: { fontSize: 12, color: colors.ink },
  catPillTextActive: { color: colors.accent },
  pickerList: { gap: 10 },
  emptySearchBox: {
    padding: 20,
    borderRadius: 16,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    gap: 10,
  },
  pickerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: 13,
    borderRadius: 16,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  pickerRowSelected: { backgroundColor: "#F2FBCD" },
  toggleCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  toggleCircleAdded: { backgroundColor: colors.accent },
  toggleCircleDisabled: { backgroundColor: "#F3F4F6", borderColor: "#D4D4D4" },
  toggleCircleText: { fontSize: 17, color: colors.ink },
});
