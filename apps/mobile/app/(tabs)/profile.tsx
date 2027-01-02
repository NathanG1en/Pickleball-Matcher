import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";

import { getSkillTier } from "@relly/core";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import {
  Button,
  Card,
  ChevronRightIcon,
  GlobeIcon,
  PlayerAvatar,
  RellyMascot,
  RellyText,
  Screen,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { registerForPushNotificationsAsync } from "@/lib/push-notifications";

const PROFILE_TABS = ["Overview", "Activity", "Insights", "Matchups"] as const;
const STAT_RANGES = ["W", "M", "3M", "All"] as const;

/**
 * 1:1 match of `apps/web/src/app/(app)/players/page.tsx` (`16-profile-overview.png`,
 * `17-profile-activity.png`, `18-profile-insights.png`, `19-profile-matchups.png`):
 * - Hero identity card (avatar, Edit Profile, `···`, name, @username, visibility pill,
 *   SKILL TIER + lime RATING pill)
 * - Horizontal pill tabs: Overview | Activity | Insights | Matchups
 * - Overview: 3-column Stats Card, lime `YOUR 2026 RECAP` banner with peeking Relly mascot,
 *   CHEMISTRY SPOTLIGHT, and MY GROUPS
 * - Activity: RECENT RESULTS + PAST SESSIONS with [List | Calendar] toggle
 * - Insights: RATING OVER TIME + STATS with [W | M | 3M | All] range selector
 * - Matchups: Dashed empty state card (`NO MATCHUP HISTORY YET`)
 */
export default function ProfileScreen() {
  const router = useRouter();
  const { account, api, signOut, refreshAccount } = useAuth();
  const [activeTab, setActiveTab] = useState<(typeof PROFILE_TABS)[number]>("Overview");
  const [sessionView, setSessionView] = useState<"list" | "calendar">("list");
  const [statRange, setStatRange] = useState<(typeof STAT_RANGES)[number]>("All");
  const [showSettings, setShowSettings] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pushStatus, setPushStatus] = useState<string | null>(null);

  const groupsQuery = useQuery({
    queryKey: ["groups"],
    queryFn: () => api.groups.list(),
  });

  const togglePrivacy = useMutation({
    mutationFn: (isPublic: boolean) => api.profile.update({ isPublic }),
    onSuccess: () => void refreshAccount(),
  });

  async function enablePushAlerts() {
    const token = await registerForPushNotificationsAsync();
    setPushStatus(token ? "Push alerts enabled." : "Notifications permission denied.");
  }

  function confirmDeleteAccount() {
    Alert.alert(
      "Delete Account",
      "This permanently deletes your Relly account. Past match history remains anonymized.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setDeleting(true);
            try {
              await api.auth.deleteAccount();
              await signOut();
            } finally {
              setDeleting(false);
            }
          },
        },
      ],
    );
  }

  const duprNum = Number(account?.dupr ?? 3.5);
  const tier = getSkillTier(Number.isFinite(duprNum) ? duprNum : 3.5);
  const groups = groupsQuery.data?.groups ?? [];
  const rangeLabel =
    statRange === "W"
      ? "last 7 days"
      : statRange === "M"
        ? "last 30 days"
        : statRange === "3M"
          ? "last 3 months"
          : "all time";

  return (
    <Screen>
      {account ? (
        <Card style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <PlayerAvatar
              name={account.name}
              color={account.avatarColor}
              size={56}
            />
            <View style={styles.heroButtons}>
              <Button
                label="Edit Profile"
                variant="secondary"
                size="sm"
                onPress={() => setShowSettings((v) => !v)}
              />
              <Button
                label="···"
                variant="secondary"
                size="sm"
                onPress={() => setShowSettings((v) => !v)}
                style={styles.moreBtn}
              />
            </View>
          </View>

          <View style={styles.identityBlock}>
            <RellyText variant="display" style={styles.name}>
              {account.name}
            </RellyText>
            <RellyText variant="body" style={styles.username}>
              @{account.username}
            </RellyText>
            <View style={styles.visibilityPill}>
              <GlobeIcon size={13} color={colors.ink} />
              <RellyText variant="bold" style={styles.visibilityText}>
                {account.isPublic ? "Everyone" : "Private"}
              </RellyText>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.tierRow}>
            <View>
              <RellyText variant="bold" style={styles.tierLabel}>
                SKILL TIER
              </RellyText>
              <RellyText variant="extrabold" style={styles.tierValue}>
                {tier.name}
              </RellyText>
            </View>
            <View style={styles.ratingRow}>
              <RellyText variant="bold" style={styles.tierLabel}>
                RATING
              </RellyText>
              <View style={styles.ratingPill}>
                <RellyText variant="mono" style={styles.ratingPillText}>
                  {account.dupr}
                </RellyText>
              </View>
            </View>
          </View>
        </Card>
      ) : null}

      {/* Expandable Account Settings & Actions */}
      {showSettings && account ? (
        <Card style={styles.settingsCard}>
          <View style={styles.privacyRow}>
            <View style={styles.flex}>
              <RellyText variant="bold" style={styles.privacyTitle}>
                Public Profile
              </RellyText>
              <RellyText variant="body" style={styles.username}>
                Allow players to find you in search
              </RellyText>
            </View>
            <Switch
              value={account.isPublic}
              disabled={togglePrivacy.isPending}
              onValueChange={(next) => togglePrivacy.mutate(next)}
              trackColor={{ false: colors.divider, true: colors.ink }}
              thumbColor={account.isPublic ? colors.accent : colors.white}
            />
          </View>
          <Button
            label="Enable Push Alerts"
            variant="secondary"
            onPress={() => void enablePushAlerts()}
          />
          {pushStatus ? (
            <RellyText variant="body" style={styles.username}>
              {pushStatus}
            </RellyText>
          ) : null}
          <Button label="Sign Out" variant="secondary" onPress={() => void signOut()} />
          <Button
            label="Delete Account"
            variant="danger"
            loading={deleting}
            onPress={confirmDeleteAccount}
          />
        </Card>
      ) : null}

      {/* Horizontal pill tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabStrip}
      >
        {PROFILE_TABS.map((tab) => {
          const active = activeTab === tab;
          return (
            <Pressable key={tab} onPress={() => setActiveTab(tab)} accessibilityRole="tab">
              <View style={[styles.tabPill, active && styles.tabPillActive]}>
                <RellyText
                  variant="bold"
                  style={[styles.tabPillText, active && styles.tabPillTextActive]}
                >
                  {tab}
                </RellyText>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* TAB 1: OVERVIEW */}
      {activeTab === "Overview" ? (
        <>
          <Card style={styles.statsCard}>
            <View style={styles.statsGrid}>
              <View style={styles.statCol}>
                <RellyText variant="display" style={styles.statNum}>
                  0
                </RellyText>
                <RellyText variant="body" style={styles.statLabel}>
                  Sessions
                </RellyText>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statCol}>
                <RellyText variant="display" style={styles.statNum}>
                  0
                </RellyText>
                <RellyText variant="body" style={styles.statLabel}>
                  Wins
                </RellyText>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statCol}>
                <RellyText variant="display" style={styles.statNum}>
                  0
                </RellyText>
                <RellyText variant="body" style={styles.statLabel}>
                  Losses
                </RellyText>
              </View>
            </View>

            <View style={styles.winRateRow}>
              <RellyText variant="mono" style={styles.winRateText}>
                0% WIN RATE
              </RellyText>
              <View style={styles.winRateBar}>
                <View style={styles.winRateFill} />
              </View>
            </View>
          </Card>

          {/* YOUR 2026 RECAP banner with animated peeking Relly */}
          <View style={styles.recapWrap}>
            <View pointerEvents="none" style={styles.recapMascot}>
              <RellyMascot pose="peek" size={76} />
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                Alert.alert("Season Recap", "Your 2026 Recap opens once you have completed sessions.")
              }
            >
              {({ pressed }) => (
                <View
                  style={[
                    styles.recapBanner,
                    {
                      boxShadow: pressed ? "1px 1px 0px #000000" : "3px 3px 0px #000000",
                      transform: pressed
                        ? [{ translateX: 1.5 }, { translateY: 1.5 }]
                        : [{ translateX: 0 }, { translateY: 0 }],
                    },
                  ]}
                >
                  <RellyText variant="display" style={styles.recapTitle}>
                    YOUR 2026 RECAP
                  </RellyText>
                  <ChevronRightIcon size={20} color={colors.ink} />
                </View>
              )}
            </Pressable>
          </View>

          {/* CHEMISTRY SPOTLIGHT */}
          <Card style={styles.sectionCard}>
            <RellyText variant="display" style={styles.sectionTitle}>
              CHEMISTRY SPOTLIGHT
            </RellyText>
            <RellyText variant="body" style={styles.bodyCopy}>
              Play with registered players to see who you click with.
            </RellyText>
          </Card>

          {/* MY GROUPS */}
          <Card style={styles.groupsCard}>
            <View style={styles.groupsHeader}>
              <RellyText variant="display" style={styles.sectionTitle}>
                MY GROUPS
              </RellyText>
              <View style={styles.groupsActions}>
                <Button
                  label="Create"
                  size="sm"
                  onPress={() => router.push("/(tabs)/groups")}
                />
                <Button
                  label="Find groups"
                  variant="secondary"
                  size="sm"
                  onPress={() => router.push("/(tabs)/groups")}
                />
              </View>
            </View>

            {groups.length === 0 ? (
              <RellyText variant="body" style={styles.username}>
                No groups yet.
              </RellyText>
            ) : (
              <View style={styles.groupList}>
                {groups.map((group) => (
                  <Pressable
                    key={group.id}
                    accessibilityRole="button"
                    onPress={() =>
                      router.push({ pathname: "/g/[groupId]", params: { groupId: group.id } })
                    }
                  >
                    {({ pressed }) => (
                      <View
                        style={[
                          styles.groupRow,
                          {
                            boxShadow: pressed ? "1px 1px 0px #000000" : "2px 2px 0px #000000",
                            transform: pressed
                              ? [{ translateX: 1 }, { translateY: 1 }]
                              : [{ translateX: 0 }, { translateY: 0 }],
                          },
                        ]}
                      >
                        <View style={styles.flex}>
                          <RellyText variant="extrabold" style={styles.groupName}>
                            {group.name}
                          </RellyText>
                          <RellyText variant="body" style={styles.username}>
                            {group.playerCount}{" "}
                            {group.playerCount === 1 ? "player" : "players"}
                          </RellyText>
                        </View>
                        <ChevronRightIcon size={18} color={colors.ink} />
                      </View>
                    )}
                  </Pressable>
                ))}
              </View>
            )}
          </Card>
        </>
      ) : null}

      {/* TAB 2: ACTIVITY (`17-profile-activity.png`) */}
      {activeTab === "Activity" ? (
        <>
          <Card style={styles.sectionCard}>
            <RellyText variant="display" style={styles.sectionTitle}>
              RECENT RESULTS
            </RellyText>
            <RellyText variant="body" style={styles.bodyCopy}>
              No recent games yet.
            </RellyText>
          </Card>

          <Card style={styles.sectionCard}>
            <RellyText variant="display" style={styles.sectionTitle}>
              PAST SESSIONS
            </RellyText>
            <View style={styles.segmentedBar}>
              <Pressable
                style={styles.flex}
                onPress={() => setSessionView("list")}
                accessibilityRole="button"
              >
                <View
                  style={[
                    styles.segmentedItem,
                    sessionView === "list" && styles.segmentedItemActive,
                  ]}
                >
                  <RellyText
                    variant="bold"
                    style={[
                      styles.segmentedText,
                      sessionView !== "list" && styles.segmentedTextMuted,
                    ]}
                  >
                    List
                  </RellyText>
                </View>
              </Pressable>
              <Pressable
                style={styles.flex}
                onPress={() => setSessionView("calendar")}
                accessibilityRole="button"
              >
                <View
                  style={[
                    styles.segmentedItem,
                    sessionView === "calendar" && styles.segmentedItemActive,
                  ]}
                >
                  <RellyText
                    variant="bold"
                    style={[
                      styles.segmentedText,
                      sessionView !== "calendar" && styles.segmentedTextMuted,
                    ]}
                  >
                    Calendar
                  </RellyText>
                </View>
              </Pressable>
            </View>
            <RellyText variant="body" style={styles.bodyCopy}>
              Sessions you attend will show up here.
            </RellyText>
          </Card>
        </>
      ) : null}

      {/* TAB 3: INSIGHTS (`18-profile-insights.png`) */}
      {activeTab === "Insights" ? (
        <>
          <Card style={styles.sectionCard}>
            <RellyText variant="display" style={styles.sectionTitle}>
              RATING OVER TIME
            </RellyText>
            <RellyText variant="body" style={styles.bodyCopy}>
              Your rating history will appear after your first session.
            </RellyText>
          </Card>

          <Card style={styles.sectionCard}>
            <View style={styles.cardHeaderRow}>
              <RellyText variant="display" style={styles.sectionTitle}>
                STATS
              </RellyText>
              <View style={styles.rangeBar}>
                {STAT_RANGES.map((range) => {
                  const active = statRange === range;
                  return (
                    <Pressable
                      key={range}
                      onPress={() => setStatRange(range)}
                      accessibilityRole="button"
                    >
                      <View style={[styles.rangeItem, active && styles.rangeItemActive]}>
                        <RellyText variant="bold" style={styles.rangeText}>
                          {range}
                        </RellyText>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View style={styles.divider} />
            <RellyText variant="body" style={styles.centeredEmpty}>
              No games played in the {rangeLabel}.
            </RellyText>
          </Card>
        </>
      ) : null}

      {/* TAB 4: MATCHUPS (`19-profile-matchups.png`) */}
      {activeTab === "Matchups" ? (
        <View style={styles.dashedCard}>
          <RellyText variant="display" style={styles.matchupTitle}>
            NO MATCHUP HISTORY YET
          </RellyText>
          <RellyText variant="body" style={styles.matchupDesc}>
            Play doubles with registered players to unlock partner & rival stats.
          </RellyText>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heroCard: { gap: 14, borderRadius: 20 },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  heroButtons: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  moreBtn: { paddingHorizontal: 12 },
  identityBlock: { gap: 4 },
  name: { fontSize: 30, lineHeight: 32, color: colors.ink },
  username: { fontSize: 13, color: colors.mutedStrong },
  visibilityPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  visibilityText: { fontSize: 12, color: colors.ink },
  divider: { height: 1, backgroundColor: colors.divider },
  tierRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  tierLabel: { fontSize: 11, letterSpacing: 0.5, color: colors.mutedStrong },
  tierValue: { fontSize: 15, color: colors.ink, marginTop: 2 },
  ratingRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  ratingPill: {
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  ratingPillText: { fontSize: 14, color: colors.ink },
  tabStrip: { gap: 8, paddingVertical: 2 },
  tabPill: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: "#D4D4D4",
    backgroundColor: colors.white,
  },
  tabPillActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  tabPillText: { fontSize: 13, color: colors.ink },
  tabPillTextActive: { color: colors.white },
  statsCard: { gap: spacing.md, borderRadius: 20 },
  statsGrid: { flexDirection: "row", alignItems: "center" },
  statCol: { flex: 1, alignItems: "center", gap: 2 },
  statDivider: { width: 1, height: 44, backgroundColor: colors.divider },
  statNum: { fontSize: 28, lineHeight: 30, color: colors.ink },
  statLabel: { fontSize: 12, color: colors.mutedStrong },
  winRateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  winRateText: { fontSize: 12, color: colors.ink },
  winRateBar: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    overflow: "hidden",
  },
  winRateFill: { width: "0%", height: "100%", backgroundColor: colors.accent },
  recapWrap: { position: "relative", paddingTop: 22 },
  recapMascot: { position: "absolute", top: -18, right: 42, zIndex: 2 },
  recapBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  recapTitle: { fontSize: 22, color: colors.ink },
  sectionCard: { gap: 10, borderRadius: 20 },
  sectionTitle: { fontSize: 20, color: colors.ink },
  bodyCopy: { fontSize: 14, lineHeight: 20, color: colors.mutedStrong },
  groupsCard: { gap: spacing.md, borderRadius: 20 },
  groupsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  groupsActions: { flexDirection: "row", gap: 8 },
  groupList: { gap: 10 },
  groupRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  flex: { flex: 1 },
  groupName: { fontSize: 15, color: colors.ink },
  settingsCard: { gap: spacing.sm, borderRadius: 20 },
  privacyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingBottom: spacing.xs,
  },
  privacyTitle: { fontSize: 15, color: colors.ink },
  segmentedBar: {
    flexDirection: "row",
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 12,
    padding: 3,
    gap: 4,
  },
  segmentedItem: {
    minHeight: 34,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentedItemActive: {
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: colors.ink,
  },
  segmentedText: { fontSize: 13, color: colors.ink },
  segmentedTextMuted: { color: colors.mutedStrong },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  rangeBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 10,
    padding: 3,
    gap: 2,
  },
  rangeItem: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
  },
  rangeItemActive: {
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: colors.ink,
  },
  rangeText: { fontSize: 12, color: colors.ink },
  centeredEmpty: {
    fontSize: 14,
    color: colors.mutedStrong,
    textAlign: "center",
    paddingVertical: spacing.md,
  },
  dashedCard: {
    backgroundColor: colors.white,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: colors.ink,
    borderRadius: 20,
    padding: spacing.xl,
    alignItems: "center",
    gap: 8,
  },
  matchupTitle: { fontSize: 20, color: colors.ink, textAlign: "center" },
  matchupDesc: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.mutedStrong,
    textAlign: "center",
  },
});
