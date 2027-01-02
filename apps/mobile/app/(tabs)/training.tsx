import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import Svg, { Line, Polygon } from "react-native-svg";

import { borders, colors, spacing } from "@relly/design-tokens";
import { DrillLibraryView } from "@/components/training/drill-library-view";
import { ThisWeekCard } from "@/components/training/this-week-card";
import { TrainingPlanCard } from "@/components/training/training-plan-card";
import {
  BoltIcon,
  Button,
  Card,
  FlameIcon,
  MobileScrollIconButton,
  PageHeader,
  PlusIcon,
  RellyMascot,
  RellyText,
  Screen,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

const SKILLS = [
  "Dinking",
  "Third Shot",
  "Resets",
  "Volleys",
  "Serving",
  "Strategy",
] as const;

/**
 * 1:1 match of `apps/web/src/app/(app)/training/page.tsx` (`05-training.png`):
 * `TRAINING & CHALLENGES`, `[ Your Training | Drill Library ]` pill bar,
 * `PRACTICE PROFILE` hexagonal radar web + Relly speech bubble,
 * `TRAINING PLAN` card, and `THIS WEEK` strip.
 */
export default function TrainingTabScreen() {
  const { api } = useAuth();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<"yours" | "library">(
    params.tab === "library" ? "library" : "yours",
  );

  // A link can open a tab while this screen is already mounted.
  const [linkedTab, setLinkedTab] = useState(params.tab);
  if (params.tab !== linkedTab) {
    setLinkedTab(params.tab);
    if (params.tab === "library" || params.tab === "yours") setTab(params.tab);
  }

  const trainingQuery = useQuery({
    queryKey: ["training"],
    queryFn: () => api.training.summary(),
  });

  const data = trainingQuery.data;
  const drills = data?.drills ?? [];
  const plans = data?.plans ?? [];
  const recentResults = data?.recentResults ?? [];
  const personalBests = data?.personalBests ?? {};
  const streakWeeks = data?.streakWeeks ?? 0;
  const now = new Date();
  const currentYear = data?.currentYear ?? now.getFullYear();
  const currentWeekNumber = data?.currentWeekNumber ?? 1;
  const activePlan = plans.find(
    (p) => p.plan.year === currentYear && p.plan.weekNumber === currentWeekNumber,
  );
  const inWeekChallengeIds = (activePlan?.items ?? []).map((i) => i.challengeId);

  return (
    <Screen
      scrollHeader={{
        align: "center",
        title: "Training",
        rightSlot: (
          <MobileScrollIconButton
            variant="accent"
            accessibilityLabel="Browse drills"
            onPress={() => setTab("library")}
          >
            <PlusIcon size={16} color={colors.ink} strokeWidth={2.6} />
          </MobileScrollIconButton>
        ),
      }}
    >
      <PageHeader>
        <RellyText variant="display" style={styles.title}>
          TRAINING & CHALLENGES
        </RellyText>
      </PageHeader>

      {/* Segmented pill bar matching web */}
      <View style={styles.tabBar}>
        <Pressable style={styles.tabBtn} onPress={() => setTab("yours")} accessibilityRole="tab">
          <View style={[styles.tabPill, tab === "yours" && styles.tabPillActive]}>
            <RellyText
              variant="bold"
              style={[styles.tabText, tab !== "yours" && styles.tabTextInactive]}
            >
              Your Training
            </RellyText>
          </View>
        </Pressable>
        <Pressable style={styles.tabBtn} onPress={() => setTab("library")} accessibilityRole="tab">
          <View style={[styles.tabPill, tab === "library" && styles.tabPillActive]}>
            <RellyText
              variant="bold"
              style={[styles.tabText, tab !== "library" && styles.tabTextInactive]}
            >
              Drill Library
            </RellyText>
          </View>
        </Pressable>
      </View>

      {trainingQuery.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.ink} />
        </View>
      ) : null}

      {tab === "yours" ? (
        <>
          {/* PRACTICE PROFILE */}
          <Card style={styles.sectionCard}>
            <View style={styles.cardHeaderRow}>
              <View>
                <RellyText variant="display" style={styles.cardTitle}>
                  PRACTICE PROFILE
                </RellyText>
                <RellyText variant="body" style={styles.meta}>
                  0/6 skills practiced
                </RellyText>
              </View>
              <View style={styles.xpRow}>
                <View style={styles.statBadgeRow}>
                  <FlameIcon size={15} />
                  <RellyText variant="display" style={styles.xpText}>
                    {streakWeeks} WKS
                  </RellyText>
                </View>
                <View style={styles.statBadgeRow}>
                  <BoltIcon size={15} fill={colors.warning} />
                  <RellyText variant="display" style={styles.xpText}>
                    {recentResults.length * 10} XP
                  </RellyText>
                </View>
              </View>
            </View>

            {/* Hexagonal radar chart */}
            <View style={styles.radarWrap}>
              <RellyText variant="bold" style={styles.radarTop}>
                Dinking{"\n"}
                <RellyText variant="body" style={styles.radarSub}>
                  0 logs
                </RellyText>
              </RellyText>
              <View style={styles.radarMiddle}>
                <View style={styles.radarSideCol}>
                  <RellyText variant="bold" style={styles.radarLabelRight}>
                    Strategy{"\n"}
                    <RellyText variant="body" style={styles.radarSub}>
                      0 logs
                    </RellyText>
                  </RellyText>
                  <RellyText variant="bold" style={styles.radarLabelRight}>
                    Serving{"\n"}
                    <RellyText variant="body" style={styles.radarSub}>
                      0 logs
                    </RellyText>
                  </RellyText>
                </View>

                <Svg width={136} height={136} viewBox="0 0 140 140">
                  <Polygon
                    points="70,12 122,41 122,99 70,128 18,99 18,41"
                    fill="#F2EFE9"
                    stroke={colors.ink}
                    strokeWidth={1.8}
                  />
                  <Polygon
                    points="70,38 98,54 98,86 70,102 42,86 42,54"
                    fill="none"
                    stroke="#A3A3A3"
                    strokeWidth={1}
                    strokeDasharray="3,3"
                  />
                  <Line x1={70} y1={12} x2={70} y2={128} stroke="#A3A3A3" strokeDasharray="3,3" />
                  <Line x1={18} y1={41} x2={122} y2={99} stroke="#A3A3A3" strokeDasharray="3,3" />
                  <Line x1={122} y1={41} x2={18} y2={99} stroke="#A3A3A3" strokeDasharray="3,3" />
                </Svg>

                <View style={styles.radarSideCol}>
                  <RellyText variant="bold" style={styles.radarLabelLeft}>
                    Third Shot{"\n"}
                    <RellyText variant="body" style={styles.radarSub}>
                      0 logs
                    </RellyText>
                  </RellyText>
                  <RellyText variant="bold" style={styles.radarLabelLeft}>
                    Resets{"\n"}
                    <RellyText variant="body" style={styles.radarSub}>
                      0 logs
                    </RellyText>
                  </RellyText>
                </View>
              </View>
              <RellyText variant="bold" style={styles.radarBottom}>
                Volleys{"\n"}
                <RellyText variant="body" style={styles.radarSub}>
                  0 logs
                </RellyText>
              </RellyText>
            </View>

            {/* Mascot + Speech Bubble */}
            <View style={styles.mascotRow}>
              <RellyMascot pose="training" size={72} />
              <View style={styles.speechBubble}>
                <RellyText variant="bold" style={styles.speechText}>
                  Log your first drill to build your practice web!
                </RellyText>
                <Button
                  label="View Drills →"
                  size="sm"
                  onPress={() => setTab("library")}
                  style={styles.speechBtn}
                />
              </View>
            </View>

            {/* Skill bars grid */}
            <View style={styles.skillGrid}>
              {SKILLS.map((skill) => (
                <View key={skill} style={styles.skillChip}>
                  <RellyText variant="bold" style={styles.skillChipText}>
                    {skill}
                  </RellyText>
                  <View style={styles.skillDots}>
                    {[0, 1, 2, 3].map((dot) => (
                      <View key={dot} style={styles.skillDot} />
                    ))}
                  </View>
                </View>
              ))}
            </View>
          </Card>

          {/* TRAINING PLAN */}
          <TrainingPlanCard
            plans={plans}
            drills={drills}
            recentResults={recentResults}
            personalBests={personalBests}
            currentYear={currentYear}
            currentWeekNumber={currentWeekNumber}
          />

          {/* THIS WEEK */}
          <ThisWeekCard
            recentResults={recentResults}
            drills={drills}
            personalBests={personalBests}
            streakWeeks={streakWeeks}
          />
        </>
      ) : (
        <DrillLibraryView
          drills={drills}
          recentResults={recentResults}
          personalBests={personalBests}
          inWeekChallengeIds={inWeekChallengeIds}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 34, lineHeight: 36, color: colors.ink },
  tabBar: {
    flexDirection: "row",
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 16,
    padding: 5,
    gap: 6,
  },
  tabBtn: { flex: 1 },
  tabPill: {
    minHeight: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  tabPillActive: {
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
  },
  tabText: { fontSize: 15, color: colors.ink },
  tabTextInactive: { color: colors.mutedStrong },
  center: { paddingVertical: spacing.xl, alignItems: "center" },
  sectionCard: { gap: spacing.md, borderRadius: 20 },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  iconTitleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  limeIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: { fontSize: 22, lineHeight: 24, color: colors.ink },
  xpRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  statBadgeRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  xpText: { fontSize: 16, color: colors.ink },
  meta: { fontSize: 13, color: colors.mutedStrong },
  radarWrap: { alignItems: "center", gap: 4, paddingVertical: 4 },
  radarTop: { textAlign: "center", fontSize: 12, color: colors.ink },
  radarBottom: { textAlign: "center", fontSize: 12, color: colors.ink },
  radarMiddle: { flexDirection: "row", alignItems: "center", gap: 6 },
  radarSideCol: { justifyContent: "space-between", height: 100, width: 76 },
  radarLabelRight: { textAlign: "right", fontSize: 12, color: colors.ink },
  radarLabelLeft: { textAlign: "left", fontSize: 12, color: colors.ink },
  radarSub: { fontSize: 11, color: colors.mutedStrong },
  mascotRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  speechBubble: {
    flex: 1,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 16,
    backgroundColor: colors.white,
    padding: 12,
    gap: 10,
  },
  speechText: { fontSize: 13, lineHeight: 18, color: colors.ink },
  speechBtn: { alignSelf: "flex-start" },
  skillGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  skillChip: {
    width: "48%",
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 12,
    padding: 10,
    gap: 6,
  },
  skillChipText: { fontSize: 13, color: colors.ink },
  skillDots: { flexDirection: "row", gap: 4 },
  skillDot: { flex: 1, height: 6, borderRadius: 3, backgroundColor: "#E5E5E5" },
  dashedEmpty: {
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#A3A3A3",
    borderRadius: 16,
    padding: spacing.lg,
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: { fontSize: 15, color: colors.ink, textAlign: "center" },
  emptyDesc: { fontSize: 13, color: colors.mutedStrong, textAlign: "center" },
  weekRow: { flexDirection: "row", justifyContent: "space-between" },
  dayCol: { alignItems: "center", gap: 6 },
  dayLabel: { fontSize: 12, color: colors.mutedStrong },
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  dayCircleActive: {
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
  },
  dayNum: { fontSize: 14, color: colors.ink },
});
