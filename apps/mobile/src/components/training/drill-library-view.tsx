import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Linking, Pressable, StyleSheet, TextInput, View } from "react-native";

import type { TrainingResultItem } from "@relly/api-client";
import type { ChallengeTemplateRecord } from "@relly/core";
import { borders, colors, radii, typography } from "@relly/design-tokens";
import { DrillLogSheet } from "@/components/training/drill-log-sheet";
import {
  BottomSheet,
  Button,
  Card,
  ChevronDownIcon,
  FilterIcon,
  PlayIcon,
  PlayersIcon,
  RellyText,
  TrophyIcon,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

const CATEGORY_LABELS: Record<string, string> = {
  dinking: "Dinking",
  third_shot: "Third Shot Drop",
  serving: "Serving",
  volleys: "Volleys",
  resets: "Resets",
  conditioning: "Conditioning",
  strategy: "Strategy",
};

function formatSkillRange(levels?: readonly string[]): string {
  if (!levels || levels.length === 0) return "All Levels";
  if (levels.includes("beginner") && levels.includes("advanced")) return "All Levels";
  if (levels.includes("beginner") && levels.includes("intermediate")) return "2.5-3.5";
  if (levels.includes("intermediate") && levels.includes("advanced")) return "3.5-4.5";
  if (levels.includes("beginner")) return "2.5-3.0";
  if (levels.includes("intermediate")) return "3.0-4.0";
  if (levels.includes("advanced")) return "4.0+";
  return "All Levels";
}

export interface DrillLibraryViewProps {
  readonly drills: readonly ChallengeTemplateRecord[];
  readonly recentResults?: readonly TrainingResultItem[];
  readonly personalBests?: Readonly<Record<string, number>>;
  readonly inWeekChallengeIds?: readonly string[];
}

/**
 * 1:1 match of the Drill Library tab in `apps/web/src/app/(app)/training/page.tsx`
 * (`21-drill-library.png`):
 * - Search bar + filter button + `Showing N of N drills`
 * - White rounded-2xl drill cards with uppercase title, skill/level subtitle,
 *   lime `+ Add to Week` pill, split Target/Best box, expandable `About this drill`,
 *   `▶ Watch` pill, and full-width lime `+ Log Attempt` CTA opening `DrillLogSheet`.
 */
export function DrillLibraryView({
  drills,
  recentResults = [],
  personalBests = {},
  inWeekChallengeIds = [],
}: DrillLibraryViewProps) {
  const { api } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [logDrill, setLogDrill] = useState<ChallengeTemplateRecord | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const inWeekSet = useMemo(() => new Set(inWeekChallengeIds), [inWeekChallengeIds]);

  const toggleWeekMutation = useMutation({
    mutationFn: async ({
      challengeId,
      currentlyInWeek,
    }: {
      challengeId: string;
      currentlyInWeek: boolean;
    }) => {
      if (currentlyInWeek) {
        await api.training.removePlanDrill({ challengeId });
      } else {
        await api.training.addPlanDrill({ challengeId });
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["training"] });
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return drills.filter((d) => {
      if (categoryFilter && d.skillCategory !== categoryFilter) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        (CATEGORY_LABELS[d.skillCategory] ?? d.skillCategory).toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, drills, search]);

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <View style={styles.root}>
      {/* Search + Filter row */}
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <PlayersIcon size={18} color={colors.muted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="Search drills by name, skill, or..."
            placeholderTextColor={colors.muted}
            style={styles.searchInput}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Filter drills"
          onPress={() => setFilterSheetOpen(true)}
        >
          {({ pressed }) => (
            <View
              style={[
                styles.filterBtn,
                {
                  boxShadow: pressed ? "1px 1px 0px #000000" : "2px 2px 0px #000000",
                  transform: pressed
                    ? [{ translateX: 1 }, { translateY: 1 }]
                    : [{ translateX: 0 }, { translateY: 0 }],
                },
              ]}
            >
              <FilterIcon size={18} color={colors.ink} />
            </View>
          )}
        </Pressable>
      </View>

      <RellyText variant="body" style={styles.countText}>
        Showing{" "}
        <RellyText variant="extrabold" style={styles.countBold}>
          {filtered.length}
        </RellyText>{" "}
        of{" "}
        <RellyText variant="extrabold" style={styles.countBold}>
          {drills.length}
        </RellyText>{" "}
        drills
      </RellyText>

      {filtered.length === 0 ? (
        <Card>
          <RellyText variant="body" style={styles.countText}>
            No matching drills.
          </RellyText>
        </Card>
      ) : (
        <View style={styles.list}>
          {filtered.map((drill) => {
            const expanded = Boolean(expandedIds[drill.id]);
            const inWeek = inWeekSet.has(drill.id);
            const category = CATEGORY_LABELS[drill.skillCategory] ?? drill.skillCategory;
            const range = formatSkillRange(drill.skillLevels);
            const targetValue = drill.defaultTargetGoal ?? 10;
            const unit = drill.scoreUnit || "reps";
            const pb = personalBests[drill.id];

            return (
              <Card key={drill.id} style={styles.drillCard}>
                {/* Title + Skill Subtitle + Add to Week */}
                <View style={styles.cardTopRow}>
                  <View style={styles.flex}>
                    <RellyText variant="display" style={styles.drillTitle}>
                      {drill.title.toUpperCase()}
                    </RellyText>
                    <RellyText variant="body" style={styles.drillMeta}>
                      {category} · {range}
                    </RellyText>
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    disabled={toggleWeekMutation.isPending}
                    onPress={() =>
                      toggleWeekMutation.mutate({
                        challengeId: drill.id,
                        currentlyInWeek: inWeek,
                      })
                    }
                  >
                    {({ pressed }) => (
                      <View
                        style={[
                          styles.addWeekPill,
                          inWeek && styles.addWeekPillAdded,
                          {
                            boxShadow: pressed ? "1px 1px 0px #000000" : "2px 2px 0px #000000",
                            transform: pressed
                              ? [{ translateX: 1 }, { translateY: 1 }]
                              : [{ translateX: 0 }, { translateY: 0 }],
                          },
                        ]}
                      >
                        <RellyText
                          variant="extrabold"
                          style={[styles.addWeekText, inWeek && styles.addWeekTextAdded]}
                        >
                          {inWeek ? "✓ In Week" : "+ Add to Week"}
                        </RellyText>
                      </View>
                    )}
                  </Pressable>
                </View>

                {/* Split Target / Best box */}
                <View style={styles.splitBox}>
                  <View style={styles.targetHalf}>
                    <RellyText variant="bold" style={styles.halfLabel}>
                      Target
                    </RellyText>
                    <RellyText variant="display" style={styles.targetValue}>
                      {targetValue}{" "}
                      <RellyText variant="bold" style={styles.targetUnit}>
                        {unit}
                      </RellyText>
                    </RellyText>
                  </View>
                  <View style={styles.bestHalf}>
                    <View style={styles.bestIconCircle}>
                      <TrophyIcon size={15} color={colors.mutedStrong} />
                    </View>
                    <View>
                      <RellyText variant="bold" style={styles.halfLabel}>
                        Best
                      </RellyText>
                      <RellyText variant="extrabold" style={styles.bestValue}>
                        {pb !== undefined ? pb : "—"}
                      </RellyText>
                    </View>
                  </View>
                </View>

                {/* About this drill + Watch pill */}
                <View style={styles.aboutRow}>
                  <Pressable
                    onPress={() => toggleExpanded(drill.id)}
                    style={styles.aboutToggle}
                    accessibilityRole="button"
                  >
                    <RellyText variant="bold" style={styles.aboutText}>
                      About this drill
                    </RellyText>
                    <ChevronDownIcon size={15} color={colors.ink} />
                  </Pressable>

                  {drill.videoUrl ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void Linking.openURL(drill.videoUrl!)}
                    >
                      {({ pressed }) => (
                        <View
                          style={[
                            styles.watchPill,
                            {
                              boxShadow: pressed
                                ? "1px 1px 0px #000000"
                                : "2px 2px 0px #000000",
                              transform: pressed
                                ? [{ translateX: 1 }, { translateY: 1 }]
                                : [{ translateX: 0 }, { translateY: 0 }],
                            },
                          ]}
                        >
                          <View style={styles.watchRow}>
                            <PlayIcon size={10} color={colors.ink} />
                            <RellyText variant="extrabold" style={styles.watchText}>
                              Watch
                            </RellyText>
                          </View>
                        </View>
                      )}
                    </Pressable>
                  ) : null}
                </View>

                {expanded ? (
                  <View style={styles.expandedBox}>
                    <RellyText variant="body" style={styles.expandedCopy}>
                      {drill.description}
                    </RellyText>
                    {drill.instructions ? (
                      <RellyText variant="body" style={styles.expandedCopy}>
                        {drill.instructions}
                      </RellyText>
                    ) : null}
                  </View>
                ) : null}

                <Button
                  label="+ Log Attempt"
                  size="md"
                  onPress={() => setLogDrill(drill)}
                />
              </Card>
            );
          })}
        </View>
      )}

      {/* Drill Filter BottomSheet */}
      <BottomSheet
        visible={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title="FILTER DRILLS"
        footer={<Button label="Done" size="lg" onPress={() => setFilterSheetOpen(false)} />}
      >
        <View style={styles.filterChips}>
          <Pressable onPress={() => setCategoryFilter(null)}>
            <View style={[styles.catChip, categoryFilter === null && styles.catChipActive]}>
              <RellyText variant="bold" style={styles.aboutText}>
                All Skills
              </RellyText>
            </View>
          </Pressable>
          {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
            <Pressable key={key} onPress={() => setCategoryFilter(key)}>
              <View style={[styles.catChip, categoryFilter === key && styles.catChipActive]}>
                <RellyText variant="bold" style={styles.aboutText}>
                  {label}
                </RellyText>
              </View>
            </Pressable>
          ))}
        </View>
      </BottomSheet>

      {/* 1:1 Drill Log & History BottomSheet */}
      <DrillLogSheet
        visible={logDrill !== null}
        onClose={() => setLogDrill(null)}
        challenge={logDrill}
        personalBest={logDrill ? (personalBests[logDrill.id] ?? null) : null}
        recentResults={
          logDrill ? recentResults.filter((r) => r.challengeId === logDrill.id) : []
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    boxShadow: "2px 2px 0px #000000",
  },
  searchInput: {
    flex: 1,
    minHeight: 44,
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  filterBtn: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  countText: { fontSize: 13, color: colors.mutedStrong },
  countBold: { fontSize: 13, color: colors.ink },
  list: { gap: 14 },
  drillCard: { gap: 12, borderRadius: 20, padding: 16 },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  flex: { flex: 1 },
  drillTitle: { fontSize: 21, lineHeight: 23, color: colors.ink },
  drillMeta: { fontSize: 12, color: colors.mutedStrong, marginTop: 3 },
  addWeekPill: {
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  addWeekPillAdded: { backgroundColor: colors.ink },
  addWeekText: { fontSize: 12, color: colors.ink },
  addWeekTextAdded: { color: colors.accent },
  splitBox: {
    flexDirection: "row",
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: 14,
    overflow: "hidden",
  },
  targetHalf: {
    flex: 1,
    backgroundColor: "#F2FBCD",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRightWidth: 1.5,
    borderRightColor: colors.ink,
    gap: 2,
  },
  bestHalf: {
    flex: 1,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  halfLabel: { fontSize: 11, color: colors.mutedStrong },
  targetValue: { fontSize: 24, lineHeight: 26, color: colors.ink },
  targetUnit: { fontSize: 13, color: colors.ink },
  bestIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#F3F4F6",
    alignItems: "center",
    justifyContent: "center",
  },
  bestValue: { fontSize: 16, color: colors.mutedStrong },
  aboutRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  aboutToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 4,
  },
  aboutText: { fontSize: 13, color: colors.ink },
  watchPill: {
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  watchRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  watchText: { fontSize: 12, color: colors.ink },
  expandedBox: {
    backgroundColor: colors.canvas,
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  expandedCopy: { fontSize: 13, lineHeight: 18, color: colors.mutedStrong },
  filterChips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  catChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  catChipActive: { backgroundColor: colors.accent },
  stepperRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
    paddingVertical: 8,
  },
  stepperBtn: {
    width: 56,
    height: 56,
    borderRadius: 16,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  stepperSymbol: { fontSize: 30, color: colors.ink },
  stepperCenter: { alignItems: "center" },
  stepperVal: { fontSize: 36, color: colors.ink },
});
