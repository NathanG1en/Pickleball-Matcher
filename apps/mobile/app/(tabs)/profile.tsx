import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import Svg, { Circle, Polyline } from "react-native-svg";

import { getSkillTier, type PlayerGender } from "@relly/core";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import {
  BottomSheet,
  Button,
  Card,
  ChevronRightIcon,
  GlobeIcon,
  PlayerAvatar,
  RellyMascot,
  RellyText,
  Screen,
  TextField,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { registerForPushNotificationsAsync } from "@/lib/push-notifications";

const PROFILE_TABS = ["Overview", "Activity", "Insights", "Matchups"] as const;
const STAT_RANGES = [
  { key: "7d", label: "W", text: "last 7 days" },
  { key: "30d", label: "M", text: "last 30 days" },
  { key: "90d", label: "3M", text: "last 3 months" },
  { key: "all", label: "All", text: "all time" },
] as const;

const AVATAR_SWATCHES = [
  "#FDE047",
  "#CCFF00",
  "#7DD3FC",
  "#DDD6FE",
  "#FBCFE8",
  "#FED7AA",
  "#A7F3D0",
] as const;

/**
 * 1:1 match of `apps/web/src/app/players/(own)/page.tsx` (`docs/pages/profile.md`):
 * - Real profile data from `GET /api/v1/profile` across all 4 tabs
 * - Edit Profile BottomSheet (name, gender, avatar color)
 * - Account Settings BottomSheet (`···` menu: privacy, push alerts, sign out, delete account)
 */
export default function ProfileScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { account: authAccount, api, signOut, refreshAccount } = useAuth();
  const [activeTab, setActiveTab] = useState<(typeof PROFILE_TABS)[number]>("Overview");
  const [sessionView, setSessionView] = useState<"list" | "calendar">("list");
  const [statRange, setStatRange] = useState<(typeof STAT_RANGES)[number]["key"]>("all");
  const [editSheetOpen, setEditSheetOpen] = useState(false);
  const [settingsSheetOpen, setSettingsSheetOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editGender, setEditGender] = useState<PlayerGender>("male");
  const [editColor, setEditColor] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [pushStatus, setPushStatus] = useState<string | null>(null);

  const profileQuery = useQuery({
    queryKey: ["profile"],
    queryFn: () => api.profile.get(),
  });

  const groupsQuery = useQuery({
    queryKey: ["groups"],
    queryFn: () => api.groups.list(),
  });

  const account = profileQuery.data?.account ?? authAccount;
  const stats = profileQuery.data?.stats ?? {
    sessionCount: 0,
    wins: 0,
    losses: 0,
    winRatePercent: 0,
  };
  const bestPartner = profileQuery.data?.bestPartner ?? null;
  const history = profileQuery.data?.history ?? [];
  const recentForm = profileQuery.data?.recentForm ?? {
    results: [],
    currentStreak: null,
    longestWinStreak: 0,
    ratingDelta30dDupr: null,
  };
  const milestones = profileQuery.data?.ratingMilestones ?? {
    peakDupr: null,
    bestSessionGainDupr: null,
  };
  const matchups = profileQuery.data?.matchups ?? {
    topChemistryPartners: [],
    mostPlayedPartners: [],
    rivals: {},
  };
  const rangeStats = profileQuery.data?.dashboard?.ranges?.[statRange];

  const updateProfile = useMutation({
    mutationFn: (input: {
      name?: string;
      gender?: PlayerGender;
      avatarColor?: string | null;
      isPublic?: boolean;
    }) => api.profile.update(input),
    onSuccess: () => {
      void refreshAccount();
      void queryClient.invalidateQueries({ queryKey: ["profile"] });
      setEditSheetOpen(false);
    },
  });

  function openEditSheet() {
    if (!account) return;
    setEditName(account.name);
    setEditGender(account.gender === "female" ? "female" : "male");
    setEditColor(account.avatarColor);
    setEditSheetOpen(true);
  }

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
  const activeRangeMeta = STAT_RANGES.find((r) => r.key === statRange) ?? STAT_RANGES[3];

  // Rating sparkline coordinates
  const ratingPoints = [...history].reverse().map((h) => h.ratingAfter);
  const sparklineCoords = (() => {
    if (ratingPoints.length < 2) return null;
    const min = Math.min(...ratingPoints) - 0.05;
    const max = Math.max(...ratingPoints) + 0.05;
    const span = Math.max(0.1, max - min);
    return ratingPoints.map((val, idx) => {
      const x = 12 + (idx / (ratingPoints.length - 1)) * 276;
      const y = 76 - ((val - min) / span) * 62;
      return { x, y, val };
    });
  })();

  const hasMatchups =
    matchups.topChemistryPartners.length > 0 ||
    matchups.mostPlayedPartners.length > 0 ||
    (matchups.rivals.mostFaced?.length ?? 0) > 0;

  return (
    <Screen>
      {account ? (
        <Card style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <Pressable onPress={openEditSheet} accessibilityRole="button" accessibilityLabel="Customize avatar">
              <PlayerAvatar
                name={account.name}
                color={account.avatarColor}
                size={56}
              />
            </Pressable>
            <View style={styles.heroButtons}>
              <Button
                label="Edit Profile"
                variant="secondary"
                size="sm"
                onPress={openEditSheet}
              />
              <Button
                label="···"
                variant="secondary"
                size="sm"
                onPress={() => setSettingsSheetOpen(true)}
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
              {account.gender ? ` · ${account.gender === "female" ? "Female" : "Male"}` : ""}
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
                  {stats.sessionCount}
                </RellyText>
                <RellyText variant="body" style={styles.statLabel}>
                  Sessions
                </RellyText>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statCol}>
                <RellyText variant="display" style={styles.statNum}>
                  {stats.wins}
                </RellyText>
                <RellyText variant="body" style={styles.statLabel}>
                  Wins
                </RellyText>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statCol}>
                <RellyText variant="display" style={styles.statNum}>
                  {stats.losses}
                </RellyText>
                <RellyText variant="body" style={styles.statLabel}>
                  Losses
                </RellyText>
              </View>
            </View>

            <View style={styles.winRateRow}>
              <RellyText variant="mono" style={styles.winRateText}>
                {Math.round(stats.winRatePercent)}% WIN RATE
              </RellyText>
              <View style={styles.winRateBar}>
                <View
                  style={[
                    styles.winRateFill,
                    { width: `${Math.min(100, Math.max(0, stats.winRatePercent))}%` },
                  ]}
                />
              </View>
            </View>
          </Card>

          {/* YOUR 2026 RECAP banner with animated peeking Relly */}
          <View style={styles.recapWrap}>
            <View style={styles.recapMascot}>
              <RellyMascot pose="peek" size={76} hideExclamation />
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                Alert.alert("Season Recap", "Your 2026 Recap is available on Relly web.")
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
            {bestPartner ? (
              <View style={styles.partnerSpotlightRow}>
                <View style={styles.flex}>
                  <RellyText variant="extrabold" style={styles.groupName}>
                    @{bestPartner.username}
                  </RellyText>
                  <RellyText variant="body" style={styles.username}>
                    {bestPartner.matchesPlayed} doubles games together
                  </RellyText>
                </View>
                <View style={styles.ratingPill}>
                  <RellyText variant="mono" style={styles.ratingPillText}>
                    {Math.round(bestPartner.synergyScore)}
                  </RellyText>
                </View>
              </View>
            ) : (
              <RellyText variant="body" style={styles.bodyCopy}>
                Play with registered players to see who you click with.
              </RellyText>
            )}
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

      {/* TAB 2: ACTIVITY */}
      {activeTab === "Activity" ? (
        <>
          <Card style={styles.sectionCard}>
            <View style={styles.cardHeaderRow}>
              <RellyText variant="display" style={styles.sectionTitle}>
                RECENT RESULTS
              </RellyText>
              {recentForm.currentStreak ? (
                <View style={styles.streakPill}>
                  <RellyText variant="mono" style={styles.streakText}>
                    {recentForm.currentStreak.count}
                    {recentForm.currentStreak.type} STREAK
                  </RellyText>
                </View>
              ) : null}
            </View>
            {recentForm.results.length === 0 ? (
              <RellyText variant="body" style={styles.bodyCopy}>
                No recent games yet.
              </RellyText>
            ) : (
              <View style={styles.formRow}>
                {recentForm.results.map((res, idx) => (
                  <View
                    key={idx}
                    style={[styles.formChip, res === "W" ? styles.formWin : styles.formLoss]}
                  >
                    <RellyText variant="extrabold" style={styles.formText}>
                      {res}
                    </RellyText>
                  </View>
                ))}
              </View>
            )}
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

            {history.length === 0 ? (
              <RellyText variant="body" style={styles.bodyCopy}>
                Sessions you attend will show up here.
              </RellyText>
            ) : (
              <View style={styles.groupList}>
                {history.slice(0, 12).map((item) => {
                  const delta = Number((item.ratingAfter - item.ratingBefore).toFixed(3));
                  return (
                    <Pressable
                      key={item.sessionId}
                      accessibilityRole="button"
                      onPress={() =>
                        router.push({
                          pathname: "/g/[groupId]/sessions/[sessionId]",
                          params: { groupId: item.groupId, sessionId: item.sessionId },
                        })
                      }
                    >
                      {({ pressed }) => (
                        <View
                          style={[
                            styles.groupRow,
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
                          <View style={styles.flex}>
                            <RellyText variant="extrabold" style={styles.groupName}>
                              {item.sessionName || item.groupName}
                            </RellyText>
                            <RellyText variant="body" style={styles.username}>
                              {new Date(item.startedAt).toLocaleDateString()} · {item.wins}W–
                              {item.losses}L
                            </RellyText>
                          </View>
                          <View
                            style={[
                              styles.deltaPill,
                              delta >= 0 ? styles.deltaPos : styles.deltaNeg,
                            ]}
                          >
                            <RellyText variant="mono" style={styles.deltaText}>
                              {delta >= 0 ? `+${delta.toFixed(2)}` : delta.toFixed(2)}
                            </RellyText>
                          </View>
                        </View>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            )}
          </Card>
        </>
      ) : null}

      {/* TAB 3: INSIGHTS */}
      {activeTab === "Insights" ? (
        <>
          <Card style={styles.sectionCard}>
            <View style={styles.cardHeaderRow}>
              <RellyText variant="display" style={styles.sectionTitle}>
                RATING OVER TIME
              </RellyText>
              {milestones.peakDupr ? (
                <View style={styles.streakPill}>
                  <RellyText variant="mono" style={styles.streakText}>
                    PEAK {milestones.peakDupr.toFixed(2)}
                  </RellyText>
                </View>
              ) : null}
            </View>
            {sparklineCoords ? (
              <Svg width="100%" height={90} viewBox="0 0 300 90">
                <Polyline
                  points={sparklineCoords.map((p) => `${p.x},${p.y}`).join(" ")}
                  fill="none"
                  stroke="#000000"
                  strokeWidth={2.5}
                />
                {sparklineCoords.map((pt, idx) => (
                  <Circle
                    key={idx}
                    cx={pt.x}
                    cy={pt.y}
                    r={4}
                    fill="#CCFF00"
                    stroke="#000000"
                    strokeWidth={1.8}
                  />
                ))}
              </Svg>
            ) : (
              <RellyText variant="body" style={styles.bodyCopy}>
                Your rating history will appear after your first session.
              </RellyText>
            )}
          </Card>

          <Card style={styles.sectionCard}>
            <View style={styles.cardHeaderRow}>
              <RellyText variant="display" style={styles.sectionTitle}>
                STATS
              </RellyText>
              <View style={styles.rangeBar}>
                {STAT_RANGES.map((range) => {
                  const active = statRange === range.key;
                  return (
                    <Pressable
                      key={range.key}
                      onPress={() => setStatRange(range.key)}
                      accessibilityRole="button"
                    >
                      <View style={[styles.rangeItem, active && styles.rangeItemActive]}>
                        <RellyText variant="bold" style={styles.rangeText}>
                          {range.label}
                        </RellyText>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View style={styles.divider} />
            {rangeStats && rangeStats.totalGames > 0 ? (
              <View style={styles.statsGrid}>
                <View style={styles.statCol}>
                  <RellyText variant="display" style={styles.statNum}>
                    {rangeStats.totalGames}
                  </RellyText>
                  <RellyText variant="body" style={styles.statLabel}>
                    Games
                  </RellyText>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statCol}>
                  <RellyText variant="display" style={styles.statNum}>
                    {rangeStats.wins}–{rangeStats.losses}
                  </RellyText>
                  <RellyText variant="body" style={styles.statLabel}>
                    Record
                  </RellyText>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statCol}>
                  <RellyText variant="display" style={styles.statNum}>
                    {rangeStats.winRate !== null ? `${Math.round(rangeStats.winRate)}%` : "—"}
                  </RellyText>
                  <RellyText variant="body" style={styles.statLabel}>
                    Win Rate
                  </RellyText>
                </View>
              </View>
            ) : (
              <RellyText variant="body" style={styles.centeredEmpty}>
                No games played in the {activeRangeMeta.text}.
              </RellyText>
            )}
          </Card>
        </>
      ) : null}

      {/* TAB 4: MATCHUPS */}
      {activeTab === "Matchups" ? (
        !hasMatchups ? (
          <View style={styles.dashedCard}>
            <RellyText variant="display" style={styles.matchupTitle}>
              NO MATCHUP HISTORY YET
            </RellyText>
            <RellyText variant="body" style={styles.matchupDesc}>
              Play doubles with registered players to unlock partner & rival stats.
            </RellyText>
          </View>
        ) : (
          <View style={styles.groupList}>
            {matchups.topChemistryPartners.length > 0 ? (
              <Card style={styles.sectionCard}>
                <RellyText variant="display" style={styles.sectionTitle}>
                  TOP CHEMISTRY PARTNERS
                </RellyText>
                {matchups.topChemistryPartners.slice(0, 5).map((p) => (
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
            ) : null}

            {(matchups.rivals.mostFaced?.length ?? 0) > 0 ? (
              <Card style={styles.sectionCard}>
                <RellyText variant="display" style={styles.sectionTitle}>
                  RIVALS
                </RellyText>
                {(matchups.rivals.mostFaced ?? []).slice(0, 5).map((r) => (
                  <View key={r.accountId} style={styles.matchupRow}>
                    <View style={styles.flex}>
                      <RellyText variant="extrabold" style={styles.groupName}>
                        {r.name}
                      </RellyText>
                      <RellyText variant="body" style={styles.username}>
                        @{r.username} · {r.matchesPlayed} games
                      </RellyText>
                    </View>
                    <RellyText variant="mono" style={styles.streakText}>
                      {r.wins}W–{r.losses}L
                    </RellyText>
                  </View>
                ))}
              </Card>
            ) : null}
          </View>
        )
      ) : null}

      {/* BOTTOM SHEET 1: Edit Profile */}
      <BottomSheet
        visible={editSheetOpen}
        onClose={() => setEditSheetOpen(false)}
        title="EDIT PROFILE"
        footer={
          <Button
            label="Save Changes"
            size="lg"
            loading={updateProfile.isPending}
            disabled={!editName.trim()}
            onPress={() =>
              updateProfile.mutate({
                name: editName.trim(),
                gender: editGender,
                avatarColor: editColor,
              })
            }
          />
        }
      >
        <TextField
          label="Display name"
          value={editName}
          onChangeText={setEditName}
          placeholder="Your name"
        />

        <View style={styles.sheetGroup}>
          <RellyText variant="bold" style={styles.sheetLabel}>
            Gender
          </RellyText>
          <View style={styles.genderRow}>
            {(["male", "female"] as const).map((g) => (
              <Pressable key={g} style={styles.flex} onPress={() => setEditGender(g)}>
                <View style={[styles.genderChip, editGender === g && styles.genderChipActive]}>
                  <RellyText
                    variant="bold"
                    style={[styles.genderText, editGender === g && styles.genderTextActive]}
                  >
                    {g === "male" ? "Male" : "Female"}
                  </RellyText>
                </View>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.sheetGroup}>
          <RellyText variant="bold" style={styles.sheetLabel}>
            Avatar Color
          </RellyText>
          <View style={styles.swatchRow}>
            {AVATAR_SWATCHES.map((hex) => (
              <Pressable key={hex} onPress={() => setEditColor(hex)}>
                <View
                  style={[
                    styles.swatch,
                    { backgroundColor: hex },
                    editColor === hex && styles.swatchActive,
                  ]}
                />
              </Pressable>
            ))}
          </View>
        </View>
      </BottomSheet>

      {/* BOTTOM SHEET 2: Account Settings (`···` Menu) */}
      <BottomSheet
        visible={settingsSheetOpen}
        onClose={() => setSettingsSheetOpen(false)}
        title="ACCOUNT SETTINGS"
      >
        {account ? (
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
              disabled={updateProfile.isPending}
              onValueChange={(next) => updateProfile.mutate({ isPublic: next })}
              trackColor={{ false: colors.divider, true: colors.ink }}
              thumbColor={account.isPublic ? colors.accent : colors.white}
            />
          </View>
        ) : null}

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

        <Button
          label="Sign Out"
          variant="secondary"
          onPress={() => {
            setSettingsSheetOpen(false);
            void signOut();
          }}
        />
        <Button
          label="Delete Account"
          variant="danger"
          loading={deleting}
          onPress={confirmDeleteAccount}
        />
      </BottomSheet>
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
  heroButtons: { flexDirection: "row", alignItems: "center", gap: 8 },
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
  partnerSpotlightRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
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
  streakPill: {
    backgroundColor: colors.accentSoft,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  streakText: { fontSize: 11, color: colors.ink },
  formRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  formChip: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  formWin: { backgroundColor: colors.accent },
  formLoss: { backgroundColor: "#FECACA" },
  formText: { fontSize: 12, color: colors.ink },
  deltaPill: {
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  deltaPos: { backgroundColor: colors.accent },
  deltaNeg: { backgroundColor: "#FECACA" },
  deltaText: { fontSize: 12, color: colors.ink },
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
  rangeItem: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 6 },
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
  matchupRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  sheetGroup: { gap: 8 },
  sheetLabel: { fontSize: 14, color: colors.ink },
  genderRow: { flexDirection: "row", gap: 8 },
  genderChip: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  genderChipActive: { backgroundColor: colors.ink },
  genderText: { fontSize: 14, color: colors.ink },
  genderTextActive: { color: colors.accent },
  swatchRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: borders.default,
    borderColor: colors.ink,
  },
  swatchActive: { borderWidth: 3.5 },
  privacyRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  privacyTitle: { fontSize: 15, color: colors.ink },
});
