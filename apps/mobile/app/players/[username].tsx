import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { getSkillTier } from "@relly/core";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import {
  ProfileActivityTab,
  ProfileInsightsTab,
} from "@/components/profile/profile-tabs-content";
import {
  BackButton,
  Card,
  ChevronRightIcon,
  GlobeIcon,
  PlayerAvatar,
  RellyText,
  Screen,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

const PROFILE_TABS = ["Overview", "Activity", "Insights", "Matchups"] as const;

/**
 * 1:1 match of `apps/web/src/app/players/[username]/page.tsx`:
 * Respects all 5 server-enforced privacy portions (`profile`, `ratingStats`,
 * `activities`, `chemistry`, `groups`). Private/restricted profiles render only
 * name, @username, and a locked state without leaking any hidden data.
 */
export default function PublicPlayerProfileScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const router = useRouter();
  const { api } = useAuth();
  const [activeTab, setActiveTab] = useState<(typeof PROFILE_TABS)[number]>("Overview");

  const profileQuery = useQuery({
    queryKey: ["public-player-profile", username],
    queryFn: () => api.players.getByUsername(username ?? ""),
    enabled: Boolean(username),
  });

  const data = profileQuery.data;

  if (profileQuery.isLoading) {
    return (
      <Screen>
        <BackButton label="Players" />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.ink} />
        </View>
      </Screen>
    );
  }

  if (!data) {
    return (
      <Screen>
        <BackButton label="Players" />
        <Card style={styles.lockedCard}>
          <RellyText variant="display" style={styles.lockedTitle}>
            PLAYER NOT FOUND
          </RellyText>
          <RellyText variant="body" style={styles.lockedDesc}>
            This player account could not be loaded.
          </RellyText>
        </Card>
      </Screen>
    );
  }

  if (!data.canViewProfile) {
    return (
      <Screen>
        <BackButton label="Players" />

        <Card style={styles.heroCard}>
          <RellyText variant="display" style={styles.name}>
            {data.player.name}
          </RellyText>
          <RellyText variant="body" style={styles.username}>
            @{data.player.username}
          </RellyText>
          <View style={styles.privatePill}>
            <RellyText variant="bold" style={styles.privatePillText}>
              🔒 {data.isRestrictedByGroup ? "Restricted" : "Private"}
            </RellyText>
          </View>
        </Card>

        <Card style={styles.lockedCard}>
          <View style={styles.lockBox}>
            <RellyText variant="display" style={styles.lockIcon}>
              🔒
            </RellyText>
          </View>
          <RellyText variant="display" style={styles.lockedTitle}>
            {data.isRestrictedByGroup ? "GROUP MEMBERS ONLY" : "PRIVATE PROFILE"}
          </RellyText>
          <RellyText variant="body" style={styles.lockedDesc}>
            {data.isRestrictedByGroup
              ? "Join a group with this player to view their profile and stats."
              : "This player keeps their profile private."}
          </RellyText>
        </Card>
      </Screen>
    );
  }

  const perms = data.permissions ?? {
    canViewRatingStats: false,
    canViewActivities: false,
    canViewChemistry: false,
    canViewGroups: false,
  };
  const duprNum = data.player.dupr ? Number(data.player.dupr) : null;
  const tier = duprNum !== null && Number.isFinite(duprNum) ? getSkillTier(duprNum) : null;

  return (
    <Screen>
      <BackButton label="Players" />

      <Card style={styles.heroCard}>
        <PlayerAvatar
          name={data.player.name}
          color={data.player.avatarColor}
          size={58}
        />

        <View style={styles.identityBlock}>
          <RellyText variant="display" style={styles.name}>
            {data.player.name}
          </RellyText>
          <RellyText variant="body" style={styles.username}>
            @{data.player.username}
            {data.player.gender
              ? `  ·  ${data.player.gender === "female" ? "Female" : "Male"}`
              : ""}
          </RellyText>
          <View style={styles.visibilityPill}>
            <GlobeIcon size={13} color={colors.ink} />
            <RellyText variant="bold" style={styles.visibilityText}>
              {data.player.visibilityLabel || "Everyone"}
            </RellyText>
          </View>
        </View>

        {perms.canViewRatingStats && tier && data.player.dupr ? (
          <>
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
                    {data.player.dupr}
                  </RellyText>
                </View>
              </View>
            </View>
          </>
        ) : null}
      </Card>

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

      {/* OVERVIEW */}
      {activeTab === "Overview" ? (
        <>
          {perms.canViewRatingStats && data.stats ? (
            <Card style={styles.statsCard}>
              <View style={styles.statsGrid}>
                <View style={styles.statCol}>
                  <RellyText variant="display" style={styles.statNum}>
                    {data.stats.sessionCount}
                  </RellyText>
                  <RellyText variant="body" style={styles.statLabel}>
                    Sessions
                  </RellyText>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statCol}>
                  <RellyText variant="display" style={styles.statNum}>
                    {data.stats.wins}
                  </RellyText>
                  <RellyText variant="body" style={styles.statLabel}>
                    Wins
                  </RellyText>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statCol}>
                  <RellyText variant="display" style={styles.statNum}>
                    {data.stats.losses}
                  </RellyText>
                  <RellyText variant="body" style={styles.statLabel}>
                    Losses
                  </RellyText>
                </View>
              </View>

              <View style={styles.winRateRow}>
                <RellyText variant="mono" style={styles.winRateText}>
                  {Math.round(data.stats.winRatePercent)}% WIN RATE
                </RellyText>
                <View style={styles.winRateBar}>
                  <View
                    style={[
                      styles.winRateFill,
                      {
                        width: `${Math.min(100, Math.max(0, data.stats.winRatePercent))}%`,
                      },
                    ]}
                  />
                </View>
              </View>
            </Card>
          ) : (
            <Card style={styles.sectionCard}>
              <RellyText variant="bold" style={styles.lockedDesc}>
                🔒 Rating and match stats are hidden by this player.
              </RellyText>
            </Card>
          )}

          {perms.canViewChemistry && data.bestPartner ? (
            <Card style={styles.sectionCard}>
              <RellyText variant="display" style={styles.sectionTitle}>
                CHEMISTRY SPOTLIGHT
              </RellyText>
              <View style={styles.partnerRow}>
                <View style={styles.flex}>
                  <RellyText variant="extrabold" style={styles.groupName}>
                    @{data.bestPartner.username}
                  </RellyText>
                  <RellyText variant="body" style={styles.username}>
                    {data.bestPartner.matchesPlayed} doubles games together
                  </RellyText>
                </View>
                <View style={styles.ratingPill}>
                  <RellyText variant="mono" style={styles.ratingPillText}>
                    {Math.round(data.bestPartner.synergyScore)}
                  </RellyText>
                </View>
              </View>
            </Card>
          ) : null}

          {perms.canViewGroups ? (
            <Card style={styles.sectionCard}>
              <RellyText variant="display" style={styles.sectionTitle}>
                GROUPS
              </RellyText>
              {(data.groups ?? []).length === 0 ? (
                <RellyText variant="body" style={styles.username}>
                  No public groups.
                </RellyText>
              ) : (
                <View style={styles.groupList}>
                  {(data.groups ?? []).map((g) => (
                    <Pressable
                      key={g.id}
                      onPress={() =>
                        router.push({ pathname: "/g/[groupId]", params: { groupId: g.id } })
                      }
                    >
                      <View style={styles.groupRow}>
                        <View style={styles.flex}>
                          <RellyText variant="extrabold" style={styles.groupName}>
                            {g.name}
                          </RellyText>
                          <RellyText variant="body" style={styles.username}>
                            {g.playerCount} {g.playerCount === 1 ? "player" : "players"}
                          </RellyText>
                        </View>
                        <ChevronRightIcon size={18} color={colors.ink} />
                      </View>
                    </Pressable>
                  ))}
                </View>
              )}
            </Card>
          ) : null}
        </>
      ) : null}

      {/* ACTIVITY */}
      {activeTab === "Activity" ? (
        perms.canViewActivities ? (
          <ProfileActivityTab
            recentGames={data.dashboard?.recentGames ?? []}
            history={data.history ?? []}
          />
        ) : (
          <Card style={styles.sectionCard}>
            <RellyText variant="bold" style={styles.lockedDesc}>
              🔒 Activity history is private.
            </RellyText>
          </Card>
        )
      ) : null}

      {/* INSIGHTS */}
      {activeTab === "Insights" ? (
        perms.canViewRatingStats ? (
          <ProfileInsightsTab
            history={data.history ?? []}
            peakDupr={data.ratingMilestones?.peakDupr ?? null}
            ranges={data.dashboard?.ranges}
            defaultRange={data.dashboard?.defaultRange}
          />
        ) : (
          <Card style={styles.sectionCard}>
            <RellyText variant="bold" style={styles.lockedDesc}>
              🔒 Rating insights are private.
            </RellyText>
          </Card>
        )
      ) : null}

      {/* MATCHUPS */}
      {activeTab === "Matchups" ? (
        !perms.canViewChemistry ? (
          <Card style={styles.sectionCard}>
            <RellyText variant="bold" style={styles.lockedDesc}>
              🔒 Partner chemistry and matchups are private.
            </RellyText>
          </Card>
        ) : (data.matchups?.topChemistryPartners.length ?? 0) === 0 ? (
          <View style={styles.dashedCard}>
            <RellyText variant="display" style={styles.lockedTitle}>
              NO MATCHUP HISTORY YET
            </RellyText>
            <RellyText variant="body" style={styles.lockedDesc}>
              Partner and rival stats will appear after doubles games.
            </RellyText>
          </View>
        ) : (
          <Card style={styles.sectionCard}>
            <RellyText variant="display" style={styles.sectionTitle}>
              TOP CHEMISTRY PARTNERS
            </RellyText>
            {(data.matchups?.topChemistryPartners ?? []).slice(0, 5).map((p) => (
              <View key={p.accountId} style={styles.matchupRow}>
                <View style={styles.flex}>
                  <RellyText variant="extrabold" style={styles.groupName}>
                    {p.name}
                  </RellyText>
                  <RellyText variant="body" style={styles.username}>
                    @{p.username} · {p.wins}W / {p.matchesPlayed}G ({Math.round(p.winRate)}%)
                  </RellyText>
                </View>
                {p.synergyScore !== null ? (
                  <View style={styles.ratingPill}>
                    <RellyText variant="mono" style={styles.ratingPillText}>
                      {Math.round(p.synergyScore)}
                    </RellyText>
                  </View>
                ) : null}
              </View>
            ))}
          </Card>
        )
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { paddingVertical: spacing.xxl, alignItems: "center" },
  heroCard: { gap: 12, borderRadius: 20 },
  identityBlock: { gap: 4 },
  name: { fontSize: 30, lineHeight: 32, color: colors.ink },
  username: { fontSize: 13, color: colors.mutedStrong },
  privatePill: {
    alignSelf: "flex-start",
    backgroundColor: "#E5E5E5",
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  privatePillText: { fontSize: 12, color: colors.ink },
  lockedCard: { alignItems: "center", gap: 10, paddingVertical: spacing.xl, borderRadius: 20 },
  lockBox: {
    width: 52,
    height: 52,
    borderRadius: 16,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.canvas,
    alignItems: "center",
    justifyContent: "center",
  },
  lockIcon: { fontSize: 22 },
  lockedTitle: { fontSize: 22, color: colors.ink, textAlign: "center" },
  lockedDesc: { fontSize: 14, color: colors.mutedStrong, textAlign: "center" },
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
  tierRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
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
  winRateFill: { height: "100%", backgroundColor: colors.accent },
  sectionCard: { gap: 10, borderRadius: 20 },
  sectionTitle: { fontSize: 20, color: colors.ink },
  partnerRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  flex: { flex: 1 },
  groupName: { fontSize: 15, color: colors.ink },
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
  matchupRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
});
