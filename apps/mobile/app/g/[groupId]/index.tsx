import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Defs, Pattern, Rect } from "react-native-svg";

import type { RosterPlayerSummary } from "@relly/api-client";
import { borders, colors, radii, spacing, typography } from "@relly/design-tokens";
import {
  AddPlayerSheet,
  ImportPlayersSheet,
  PlayerPreviewSheet,
  RosterPlayerMenuSheet,
} from "@/components/groups/roster-sheets";
import {
  BackButton,
  BoltIcon,
  BottomSheet,
  Button,
  CalendarIcon,
  Card,
  ChevronRightIcon,
  GroupPaddleBadgeIcon,
  GroupsIcon,
  PlayCircleIcon,
  PlayerAvatar,
  RellyText,
  SettingsIcon,
  ShareIcon,
  TrainingIcon,
  TrophyIcon,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

type GroupTab = "roster" | "activity" | "polls" | "leaderboard";

/**
 * 1:1 match of `apps/web/src/app/(app)/g/[groupId]/page.tsx` (`10-group-dashboard.png`,
 * `12-group-activity.png`, `13-group-leaderboard.png`, `14-group-polls.png`):
 * - Top bar: `< Groups`, `[ ↑ Share ]`, `[ ⚙ ]`
 * - White identity card with paddle badge, group name, `Public/Private Group · N players`
 * - Full-width lime `▶ Start New Session` + white `+ Create a Poll`
 * - Horizontal pill tabs: `Roster (N)` | `Activity` | `Polls` | `Leaderboard`
 * - Yellow Roster container with Import/Add, search, filters, Host/Organizer legend, white rows
 * - Activity tab with Weekly Training, Tournaments, Past Sessions
 * - Polls tab & Leaderboard tab matching web
 */
export default function GroupDashboardScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { api } = useAuth();
  const [tab, setTab] = useState<GroupTab>("roster");
  const [rosterSearch, setRosterSearch] = useState("");
  const [addPlayerSheetOpen, setAddPlayerSheetOpen] = useState(false);
  const [importSheetOpen, setImportSheetOpen] = useState(false);
  const [startSessionSheetOpen, setStartSessionSheetOpen] = useState(false);
  const [pollSheetOpen, setPollSheetOpen] = useState(false);
  const [settingsSheetOpen, setSettingsSheetOpen] = useState(false);
  const [groupSettingsTab, setGroupSettingsTab] = useState<"General" | "Permissions" | "Info">("General");
  const [previewPlayer, setPreviewPlayer] = useState<RosterPlayerSummary | null>(null);
  const [memberMenuPlayer, setMemberMenuPlayer] = useState<RosterPlayerSummary | null>(null);
  const [sessionMenuId, setSessionMenuId] = useState<string | null>(null);

  const dashboardQuery = useQuery({
    queryKey: ["group", groupId],
    queryFn: () => api.groups.get(groupId),
    enabled: Boolean(groupId),
  });

  const tournamentsQuery = useQuery({
    queryKey: ["group-tournaments", groupId],
    queryFn: () => api.tournaments.list(groupId),
    enabled: Boolean(groupId) && tab === "activity",
  });

  const pollsQuery = useQuery({
    queryKey: ["group-polls", groupId],
    queryFn: () => api.polls.list(groupId),
    enabled: Boolean(groupId) && tab === "polls",
  });

  const togglePinMutation = useMutation({
    mutationFn: (player: RosterPlayerSummary) =>
      api.groups.updatePlayer(groupId, player.id, { pinned: !player.pinned }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["group", groupId] }),
  });

  const toggleOrganizerMutation = useMutation({
    mutationFn: (player: RosterPlayerSummary) =>
      api.groups.updatePlayer(groupId, player.id, {
        organizerAction: player.isOrganizer ? "demote" : "promote",
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["group", groupId] }),
    onError: (err) =>
      Alert.alert("Could not update role", err instanceof Error ? err.message : "Please try again."),
  });

  const removePlayerMutation = useMutation({
    mutationFn: (playerId: string) => api.groups.removePlayer(groupId, playerId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["group", groupId] }),
    onError: (err) =>
      Alert.alert("Could not remove player", err instanceof Error ? err.message : "Please try again."),
  });

  function confirmRemovePlayer(player: RosterPlayerSummary) {
    Alert.alert(
      `Remove ${player.name}?`,
      "They will be removed from this group's roster. Past match history is preserved.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => removePlayerMutation.mutate(player.id),
        },
      ],
    );
  }

  const startOpenPlay = useMutation({
    mutationFn: async () => {
      const res = await api.openPlay.start(groupId, {});
      return (res.session as { id: string }).id;
    },
    onSuccess: (sessionId) => {
      setStartSessionSheetOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      void queryClient.invalidateQueries({ queryKey: ["groups"] });
      router.push({
        pathname: "/g/[groupId]/sessions/[sessionId]",
        params: { groupId, sessionId },
      });
    },
    onError: () => {
      Alert.alert("Could not start Open Play", "Please try again.");
    },
  });

  const data = dashboardQuery.data;

  const filteredRoster = useMemo(() => {
    const list = data?.roster ?? [];
    const q = rosterSearch.trim().toLowerCase();
    return list
      .filter((p) =>
        q
          ? p.name.toLowerCase().includes(q) || (p.username ?? "").toLowerCase().includes(q)
          : true,
      )
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  }, [data?.roster, rosterSearch]);

  const existingAccountIds = useMemo(
    () =>
      new Set(
        (data?.roster ?? [])
          .map((p) => p.accountId)
          .filter((id): id is string => Boolean(id)),
      ),
    [data?.roster],
  );

  const qualifiedLeaderboard = useMemo(() => {
    return [...(data?.roster ?? [])]
      .filter((p) => p.ratedGamesPlayed >= 5)
      .sort((a, b) => Number(b.dupr) - Number(a.dupr));
  }, [data?.roster]);

  const tabs: readonly { readonly id: GroupTab; readonly label: string }[] = [
    { id: "roster", label: `Roster (${data?.roster.length ?? 0})` },
    { id: "activity", label: "Activity" },
    { id: "polls", label: "Polls" },
    { id: "leaderboard", label: "Leaderboard" },
  ];

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs>
            <Pattern id="groupCanvasDots" width="20" height="20" patternUnits="userSpaceOnUse">
              <Circle cx="2" cy="2" r="1" fill="#000000" fillOpacity={0.07} />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#groupCanvasDots)" />
        </Svg>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={dashboardQuery.isRefetching}
            onRefresh={() => void dashboardQuery.refetch()}
          />
        }
      >
        {/* Top bar: < Groups  |  [Share] [Settings] */}
        <View style={styles.topBar}>
          <BackButton label="Groups" onPress={() => router.back()} />
          <View style={styles.topActions}>
            {data ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Share group invite"
                onPress={() =>
                  void Share.share({
                    message: `Join ${data.group.name} on Relly: https://relly.app/g/${groupId}/join`,
                  })
                }
              >
                {({ pressed }) => (
                  <View
                    style={[
                      styles.shareBtn,
                      {
                        boxShadow: pressed ? "1px 1px 0px #000000" : "2px 2px 0px #000000",
                        transform: pressed
                          ? [{ translateX: 1 }, { translateY: 1 }]
                          : [{ translateX: 0 }, { translateY: 0 }],
                      },
                    ]}
                  >
                    <ShareIcon size={16} color={colors.ink} />
                    <RellyText variant="bold" style={styles.shareText}>
                      Share
                    </RellyText>
                  </View>
                )}
              </Pressable>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Group settings"
              onPress={() => setSettingsSheetOpen(true)}
            >
              {({ pressed }) => (
                <View
                  style={[
                    styles.iconBtn,
                    {
                      boxShadow: pressed ? "1px 1px 0px #000000" : "2px 2px 0px #000000",
                      transform: pressed
                        ? [{ translateX: 1 }, { translateY: 1 }]
                        : [{ translateX: 0 }, { translateY: 0 }],
                    },
                  ]}
                >
                  <SettingsIcon size={18} color={colors.ink} />
                </View>
              )}
            </Pressable>
          </View>
        </View>

        {dashboardQuery.isLoading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.ink} />
          </View>
        ) : null}

        {data ? (
          <>
            {/* Group Identity Card */}
            <Card style={styles.identityCard}>
              <View style={styles.identityRow}>
                <View style={styles.paddleBox}>
                  <GroupPaddleBadgeIcon size={34} />
                </View>
                <View style={styles.flex}>
                  <RellyText variant="display" style={styles.groupTitle}>
                    {data.group.name}
                  </RellyText>
                  <View style={styles.groupMetaRow}>
                    <View style={styles.visibilityChip}>
                      <RellyText variant="bold" style={styles.visibilityText}>
                        {data.group.isPublic ? "Public Group" : "Private Group"}
                      </RellyText>
                    </View>
                    <RellyText variant="body" style={styles.meta}>
                      · {data.roster.length} {data.roster.length === 1 ? "player" : "players"}
                    </RellyText>
                  </View>
                </View>
              </View>
            </Card>

            {/* Active Session Banner OR Primary CTA Stack */}
            {data.activeSession ? (
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  router.push({
                    pathname: "/g/[groupId]/sessions/[sessionId]",
                    params: { groupId, sessionId: data.activeSession!.id },
                  })
                }
              >
                {({ pressed }) => (
                  <View
                    style={[
                      styles.liveBanner,
                      {
                        boxShadow: pressed ? "1px 1px 0px #000000" : "3px 3px 0px #000000",
                        transform: pressed
                          ? [{ translateX: 1.5 }, { translateY: 1.5 }]
                          : [{ translateX: 0 }, { translateY: 0 }],
                      },
                    ]}
                  >
                    <View style={styles.flex}>
                      <View style={styles.liveEyebrowRow}>
                        <View style={styles.liveDot} />
                        <RellyText variant="extrabold" style={styles.liveEyebrow}>
                          {data.activeSession!.type === "open_play"
                            ? "OPEN PLAY LIVE"
                            : `ROUND ${data.activeSession!.currentRoundNumber} LIVE`}
                        </RellyText>
                      </View>
                      <RellyText variant="display" style={styles.liveTitle}>
                        {data.activeSession!.name || "Active Session"}
                      </RellyText>
                    </View>
                    <View style={styles.viewPill}>
                      <RellyText variant="bold" style={styles.viewPillText}>
                        View →
                      </RellyText>
                    </View>
                  </View>
                )}
              </Pressable>
            ) : data.permissions.canStartSession ? (
              <View style={styles.ctaStack}>
                {data.permissions.canOrganize ? (
                  <Button
                    label="Start New Session"
                    size="lg"
                    leftIcon={<PlayCircleIcon size={22} color={colors.ink} />}
                    onPress={() => setStartSessionSheetOpen(true)}
                  />
                ) : (
                  <Button
                    label="Start Open Play"
                    size="lg"
                    loading={startOpenPlay.isPending}
                    leftIcon={<PlayCircleIcon size={22} color={colors.ink} />}
                    onPress={() => startOpenPlay.mutate()}
                  />
                )}
                <Button
                  label="+ Create a Poll"
                  variant="secondary"
                  size="lg"
                  onPress={() => setPollSheetOpen(true)}
                />
              </View>
            ) : null}

            {/* Horizontal Pill Tabs */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tabStrip}
            >
              {tabs.map((item) => {
                const active = tab === item.id;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setTab(item.id)}
                    accessibilityRole="tab"
                  >
                    <View style={[styles.tabPill, active && styles.tabPillActive]}>
                      <RellyText
                        variant="bold"
                        style={[styles.tabPillText, active && styles.tabPillTextActive]}
                      >
                        {item.label}
                      </RellyText>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* TAB 1: ROSTER (Yellow Neobrutalist Container) */}
            {tab === "roster" ? (
              <View style={styles.rosterContainer}>
                <View style={styles.rosterHeader}>
                  <RellyText variant="display" style={styles.rosterTitle}>
                    ROSTER ({data.roster.length})
                  </RellyText>
                  <View style={styles.rosterHeaderBtns}>
                    {data.permissions.canManageRoster ? (
                      <>
                        <Button
                          label="Import"
                          variant="secondary"
                          size="sm"
                          onPress={() => setImportSheetOpen(true)}
                        />
                        <Button
                          label="+ Add"
                          variant="secondary"
                          size="sm"
                          onPress={() => setAddPlayerSheetOpen(true)}
                        />
                      </>
                    ) : null}
                  </View>
                </View>

                <View style={styles.rosterSearchBox}>
                  <TextInput
                    value={rosterSearch}
                    onChangeText={setRosterSearch}
                    placeholder="Search name or username"
                    placeholderTextColor={colors.muted}
                    autoCapitalize="none"
                    style={styles.rosterSearchInput}
                  />
                </View>

                <View style={styles.legendRow}>
                  <View style={styles.legendItem}>
                    <View style={styles.hostBadgeDot}>
                      <RellyText variant="extrabold" style={styles.badgeEmoji}>
                        ★
                      </RellyText>
                    </View>
                    <RellyText variant="bold" style={styles.legendText}>
                      Host
                    </RellyText>
                  </View>
                  <View style={styles.legendItem}>
                    <View style={styles.orgBadgeDot}>
                      <RellyText variant="extrabold" style={styles.badgeEmoji}>
                        ★
                      </RellyText>
                    </View>
                    <RellyText variant="bold" style={styles.legendText}>
                      Organizer
                    </RellyText>
                  </View>
                </View>

                <View style={styles.rosterWhiteList}>
                  {filteredRoster.map((player, idx) => {
                    const role = player.isHost
                      ? "host"
                      : player.isOrganizer
                        ? "organizer"
                        : null;
                    const rowBg =
                      role === "host"
                        ? { backgroundColor: "#FEF9C3" }
                        : role === "organizer"
                          ? { backgroundColor: "#EEF2FF" }
                          : null;
                    return (
                      <Pressable
                        key={player.id}
                        onPress={() => setPreviewPlayer(player)}
                        accessibilityRole="button"
                      >
                        <View
                          style={[
                            styles.rosterRow,
                            rowBg,
                            idx > 0 && styles.rosterRowBorder,
                          ]}
                        >
                          <PlayerAvatar
                            name={player.name}
                            color={player.avatarColor}
                            avatarIcon={player.avatarIcon}
                            size={40}
                            isPinned={player.pinned}
                            role={role}
                          />
                          <View style={styles.flex}>
                            <RellyText variant="extrabold" style={styles.playerName}>
                              {player.name}
                            </RellyText>
                            <RellyText variant="body" style={styles.subMeta}>
                              {player.username ? `@${player.username} · ${player.dupr}` : player.dupr}
                            </RellyText>
                          </View>
                          {data.permissions.canManageRoster ? (
                            <Pressable
                              onPress={(e) => {
                                e.stopPropagation();
                                setMemberMenuPlayer(player);
                              }}
                              hitSlop={8}
                              accessibilityRole="button"
                              accessibilityLabel={`Options for ${player.name}`}
                            >
                              <View style={styles.rowMoreBtn}>
                                <RellyText variant="extrabold" style={styles.moreDots}>
                                  ···
                                </RellyText>
                              </View>
                            </Pressable>
                          ) : player.username ? (
                            <ChevronRightIcon size={18} color={colors.ink} />
                          ) : null}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {/* TAB 2: ACTIVITY (Weekly Training + Tournaments + Past Sessions) */}
            {tab === "activity" ? (
              <View style={styles.stack}>
                <Card style={styles.sectionCard}>
                  <View style={styles.iconTitleRow}>
                    <View style={styles.limeIconBox}>
                      <TrainingIcon size={18} color={colors.ink} />
                    </View>
                    <RellyText variant="display" style={styles.sectionTitle}>
                      WEEKLY TRAINING
                    </RellyText>
                  </View>
                  <RellyText variant="body" style={styles.meta}>
                    Publish a plan for your group to work towards.
                  </RellyText>
                  <Button
                    label="Create Weekly Plan →"
                    variant="secondary"
                    onPress={() => router.push("/(tabs)/training")}
                  />
                </Card>

                <Card style={styles.sectionCard}>
                  <View style={styles.cardHeaderRow}>
                    <RellyText variant="display" style={styles.sectionTitle}>
                      TOURNAMENTS
                    </RellyText>
                    <Button
                      label="+ Create Tournament"
                      size="sm"
                      onPress={() =>
                        Alert.alert("Tournaments", "Tournament creation is available on Relly web.")
                      }
                    />
                  </View>
                  {(tournamentsQuery.data?.tournaments ?? []).length === 0 ? (
                    <View style={styles.emptyInline}>
                      <TrophyIcon size={18} color={colors.mutedStrong} />
                      <RellyText variant="body" style={styles.meta}>
                        No tournaments yet.
                      </RellyText>
                    </View>
                  ) : (
                    (tournamentsQuery.data?.tournaments as Array<{ id: string; name: string; status: string }> ?? []).map((t) => (
                      <View key={t.id} style={styles.inlineRow}>
                        <RellyText variant="bold" style={styles.playerName}>
                          {t.name}
                        </RellyText>
                        <RellyText variant="body" style={styles.subMeta}>
                          {t.status}
                        </RellyText>
                      </View>
                    ))
                  )}
                </Card>

                <Card style={styles.sectionCard}>
                  <RellyText variant="display" style={styles.sectionTitle}>
                    PAST SESSIONS
                  </RellyText>
                  {data.recentSessions.length === 0 ? (
                    <RellyText variant="body" style={styles.meta}>
                      No sessions played yet.
                    </RellyText>
                  ) : (
                    <View style={styles.sessionList}>
                      {data.recentSessions.map((session) => (
                        <Pressable
                          key={session.id}
                          accessibilityRole="button"
                          onPress={() =>
                            router.push({
                              pathname: "/g/[groupId]/sessions/[sessionId]",
                              params: { groupId, sessionId: session.id },
                            })
                          }
                        >
                          {({ pressed }) => (
                            <View
                              style={[
                                styles.sessionRow,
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
                                <RellyText variant="extrabold" style={styles.playerName}>
                                  {session.name ||
                                    (session.type === "open_play"
                                      ? "Open Play"
                                      : "Structured Session")}
                                </RellyText>
                                <RellyText variant="body" style={styles.subMeta}>
                                  {session.status === "active"
                                    ? "Live now"
                                    : new Date(session.startedAt).toLocaleDateString()}
                                  {session.type === "open_play"
                                    ? " · Open Play"
                                    : ` · ${session.currentRoundNumber} rounds`}
                                </RellyText>
                              </View>
                              <View style={styles.sessionRowRight}>
                                <Pressable
                                  onPress={(e) => {
                                    e.stopPropagation();
                                    setSessionMenuId(session.id);
                                  }}
                                  hitSlop={8}
                                  accessibilityRole="button"
                                  accessibilityLabel="Session options"
                                >
                                  <View style={styles.rowMoreBtn}>
                                    <RellyText variant="extrabold" style={styles.moreDots}>
                                      ···
                                    </RellyText>
                                  </View>
                                </Pressable>
                                <ChevronRightIcon size={18} color={colors.ink} />
                              </View>
                            </View>
                          )}
                        </Pressable>
                      ))}
                    </View>
                  )}
                </Card>
              </View>
            ) : null}

            {/* TAB 3: POLLS */}
            {tab === "polls" ? (
              <Card style={styles.sectionCard}>
                <View style={styles.cardHeaderRow}>
                  <RellyText variant="display" style={styles.sectionTitle}>
                    POLLS
                  </RellyText>
                  <Button
                    label="+ New Poll"
                    size="sm"
                    onPress={() => setPollSheetOpen(true)}
                  />
                </View>
                {(pollsQuery.data?.polls ?? []).length === 0 ? (
                  <RellyText variant="body" style={styles.meta}>
                    Create a court poll or open signup before your next session.
                  </RellyText>
                ) : (
                  <View style={styles.sessionList}>
                    {(pollsQuery.data?.polls ?? []).map((poll) => (
                      <Pressable
                        key={poll.id}
                        accessibilityRole="button"
                        onPress={() =>
                          router.push({
                            pathname: "/g/[groupId]/polls/[pollId]",
                            params: { groupId, pollId: poll.id },
                          })
                        }
                      >
                        {({ pressed }) => (
                          <View
                            style={[
                              styles.sessionRow,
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
                              <RellyText variant="extrabold" style={styles.playerName}>
                                {poll.title ||
                                  (poll.pollType === "open_signup" ? "Open Signup" : "Court Poll")}
                              </RellyText>
                              <RellyText variant="body" style={styles.subMeta}>
                                {poll.status.toUpperCase()} ·{" "}
                                {new Date(poll.playAt).toLocaleDateString()}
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
            ) : null}

            {/* TAB 4: LEADERBOARD */}
            {tab === "leaderboard" ? (
              <Card style={styles.sectionCard}>
                {qualifiedLeaderboard.length === 0 ? (
                  <View style={styles.emptyCenter}>
                    <RellyText variant="extrabold" style={styles.emptyTitle}>
                      No players on the leaderboard yet.
                    </RellyText>
                    <RellyText variant="body" style={styles.emptyDesc}>
                      Play at least 5 games to qualify for the leaderboard.
                    </RellyText>
                  </View>
                ) : (
                  qualifiedLeaderboard.map((player, idx) => (
                    <View
                      key={player.id}
                      style={[styles.rosterRow, idx > 0 && styles.rosterRowBorder]}
                    >
                      <View style={[styles.rankBadge, idx === 0 && styles.rankFirst]}>
                        <RellyText variant="mono" style={styles.rankText}>
                          {idx + 1}
                        </RellyText>
                      </View>
                      <PlayerAvatar
                        name={player.name}
                        color={player.avatarColor}
                        size={36}
                      />
                      <View style={styles.flex}>
                        <RellyText variant="extrabold" style={styles.playerName}>
                          {player.name}
                        </RellyText>
                        <RellyText variant="body" style={styles.subMeta}>
                          {player.ratedGamesPlayed} games
                        </RellyText>
                      </View>
                      <View style={styles.ratingPill}>
                        <RellyText variant="mono" style={styles.ratingPillText}>
                          {player.dupr}
                        </RellyText>
                      </View>
                    </View>
                  ))
                )}
              </Card>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      {/* BOTTOM SHEET 0: Start New Session (2-format sheet for hosts/organizers) */}
      <BottomSheet
        visible={startSessionSheetOpen}
        onClose={() => setStartSessionSheetOpen(false)}
        title="CHOOSE SESSION FORMAT"
      >
        <Card style={styles.sectionCard}>
          <View style={styles.iconTitleRow}>
            <View style={styles.limeIconBox}>
              <BoltIcon size={18} color={colors.ink} strokeWidth={2.4} />
            </View>
            <RellyText variant="display" style={styles.sectionTitle}>
              PREDETERMINED MATCHMAKING
            </RellyText>
          </View>
          <RellyText variant="body" style={styles.meta}>
            Auto-paired rounds with fair sit-outs.
          </RellyText>
          <Button
            label="Start Matchmaking →"
            variant="dark"
            size="lg"
            onPress={() => {
              setStartSessionSheetOpen(false);
              router.push({
                pathname: "/g/[groupId]/sessions/new",
                params: { groupId, step: "2" },
              });
            }}
          />
        </Card>

        <Card style={styles.sectionCard}>
          <View style={styles.iconTitleRow}>
            <View style={[styles.limeIconBox, { backgroundColor: colors.sky }]}>
              <GroupsIcon size={18} color={colors.ink} strokeWidth={2.4} />
            </View>
            <RellyText variant="display" style={styles.sectionTitle}>
              OPEN PLAY
            </RellyText>
          </View>
          <RellyText variant="body" style={styles.meta}>
            Pick your own teams and log games.
          </RellyText>
          <View style={styles.openPlayDateRow}>
            <CalendarIcon size={16} color={colors.ink} />
            <RellyText variant="bold" style={styles.playerName}>
              Today ({new Date().toLocaleDateString()})
            </RellyText>
          </View>
          <Button
            label="Start Open Play →"
            variant="dark"
            size="lg"
            loading={startOpenPlay.isPending}
            onPress={() => startOpenPlay.mutate()}
          />
        </Card>
      </BottomSheet>

      {/* BOTTOM SHEET 1: Player Preview (`player-preview-sheet.tsx`) */}
      <PlayerPreviewSheet
        player={previewPlayer}
        onClose={() => setPreviewPlayer(null)}
        groupId={groupId}
        canManage={Boolean(data?.permissions.canManageRoster)}
        isHost={Boolean(data?.permissions.isHost)}
        onTogglePin={(p) => togglePinMutation.mutate(p)}
        onRemove={confirmRemovePlayer}
      />

      {/* BOTTOM SHEET 2: Add Player (`add-player-sheet.tsx`) */}
      <AddPlayerSheet
        visible={addPlayerSheetOpen}
        onClose={() => setAddPlayerSheetOpen(false)}
        groupId={groupId}
        existingAccountIds={existingAccountIds}
      />

      {/* BOTTOM SHEET 2B: Import Players (`import-players-panel.tsx`) */}
      <ImportPlayersSheet
        visible={importSheetOpen}
        onClose={() => setImportSheetOpen(false)}
        groupId={groupId}
      />

      {/* BOTTOM SHEET 3: New Poll (Court Vote vs Open Signup) */}
      <BottomSheet
        visible={pollSheetOpen}
        onClose={() => setPollSheetOpen(false)}
        title="CREATE A POLL"
        subtitle="Choose how your group picks courts and times."
      >
        <Card style={styles.sectionCard}>
          <RellyText variant="display" style={styles.sectionTitle}>
            VOTE ON A COURT
          </RellyText>
          <RellyText variant="body" style={styles.meta}>
            Propose a date/time with 2+ court options and confirm the winning venue.
          </RellyText>
          <Button
            label="Court Vote →"
            size="md"
            onPress={() => {
              setPollSheetOpen(false);
              router.push({
                pathname: "/g/[groupId]/polls/new",
                params: { groupId, type: "vote" },
              });
            }}
          />
        </Card>
        <Card style={styles.sectionCard}>
          <RellyText variant="display" style={styles.sectionTitle}>
            OPEN SIGNUP
          </RellyText>
          <RellyText variant="body" style={styles.meta}>
            Post court & time slots so group members can claim spots right away.
          </RellyText>
          <Button
            label="Open Signup →"
            variant="secondary"
            size="md"
            onPress={() => {
              setPollSheetOpen(false);
              router.push({
                pathname: "/g/[groupId]/polls/new",
                params: { groupId, type: "open_signup" },
              });
            }}
          />
        </Card>
      </BottomSheet>

      {/* BOTTOM SHEET 4: Tabbed Group Settings (`General` | `Permissions` | `Info`) */}
      <BottomSheet
        visible={settingsSheetOpen}
        onClose={() => setSettingsSheetOpen(false)}
        title="GROUP SETTINGS"
        subtitle={data?.group.name}
      >
        <View style={styles.underlineTabs}>
          {(["General", "Permissions", "Info"] as const).map((t) => {
            const active = groupSettingsTab === t;
            return (
              <Pressable
                key={t}
                style={styles.flex}
                onPress={() => setGroupSettingsTab(t)}
                accessibilityRole="tab"
              >
                <View style={[styles.underlineTab, active && styles.underlineTabActive]}>
                  <RellyText
                    variant={active ? "extrabold" : "bold"}
                    style={[styles.underlineText, !active && styles.underlineTextMuted]}
                  >
                    {t}
                  </RellyText>
                </View>
              </Pressable>
            );
          })}
        </View>

        {groupSettingsTab === "General" && data ? (
          <View style={styles.sheetStack}>
            <RellyText variant="bold" style={styles.playerName}>
              {data.group.name}
            </RellyText>
            <RellyText variant="body" style={styles.meta}>
              Visibility: {data.group.isPublic ? "Public Group" : "Private Group"} ·{" "}
              {data.roster.length} players
            </RellyText>
            <Button
              label="Share Group Invite Link"
              variant="secondary"
              onPress={() => {
                setSettingsSheetOpen(false);
                void Share.share({
                  message: `Join ${data.group.name} on Relly: https://relly.app/g/${groupId}/join`,
                });
              }}
            />
          </View>
        ) : null}

        {groupSettingsTab === "Permissions" && data ? (
          <View style={styles.sheetStack}>
            <RellyText variant="body" style={styles.meta}>
              Your role: {data.permissions.isHost ? "Host" : data.permissions.canOrganize ? "Organizer" : "Member"}
            </RellyText>
            <RellyText variant="body" style={styles.meta}>
              Can manage roster: {data.permissions.canManageRoster ? "Yes" : "No"}
            </RellyText>
            <RellyText variant="body" style={styles.meta}>
              Can start sessions: {data.permissions.canStartSession ? "Yes" : "No"}
            </RellyText>
          </View>
        ) : null}

        {groupSettingsTab === "Info" && data ? (
          <View style={styles.sheetStack}>
            <RellyText variant="body" style={styles.meta}>
              Group ID: {data.group.id}
            </RellyText>
            <RellyText variant="body" style={styles.meta}>
              Recent sessions recorded: {data.recentSessions.length}
            </RellyText>
          </View>
        ) : null}
      </BottomSheet>

      {/* BOTTOM SHEET 5: Roster Member `···` Overflow Menu (`roster-player-menu.tsx`) */}
      <RosterPlayerMenuSheet
        player={memberMenuPlayer}
        onClose={() => setMemberMenuPlayer(null)}
        groupId={groupId}
        isHost={Boolean(data?.permissions.isHost)}
        onTogglePin={(p) => togglePinMutation.mutate(p)}
        onToggleOrganizer={(p) => toggleOrganizerMutation.mutate(p)}
        onRemove={confirmRemovePlayer}
      />

      {/* BOTTOM SHEET 6: Past Session `···` Overflow Menu */}
      <BottomSheet
        visible={sessionMenuId !== null}
        onClose={() => setSessionMenuId(null)}
        title="SESSION OPTIONS"
      >
        {sessionMenuId ? (
          <>
            <Button
              label="Open Session Summary"
              onPress={() => {
                const sid = sessionMenuId;
                setSessionMenuId(null);
                router.push({
                  pathname: "/g/[groupId]/sessions/[sessionId]",
                  params: { groupId, sessionId: sid },
                });
              }}
            />
            <Button
              label="Share Session Link"
              variant="secondary"
              onPress={() => {
                const sid = sessionMenuId;
                setSessionMenuId(null);
                void Share.share({
                  message: `View session summary on Relly: https://relly.app/g/${groupId}/sessions/${sid}`,
                });
              }}
            />
          </>
        ) : null}
      </BottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: spacing.lg, gap: 14, paddingBottom: spacing.xxl },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  topActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  shareBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  shareText: { fontSize: 15, color: colors.ink },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  center: { paddingVertical: spacing.xxl, alignItems: "center" },
  identityCard: { borderRadius: 20, paddingVertical: 14 },
  identityRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  paddleBox: {
    width: 52,
    height: 52,
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: "#ECFDF5",
    alignItems: "center",
    justifyContent: "center",
  },
  groupTitle: { fontSize: 28, lineHeight: 30, color: colors.ink },
  groupMetaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  visibilityChip: {
    backgroundColor: "#F3F4F6",
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  visibilityText: { fontSize: 12, color: colors.ink },
  meta: { fontSize: 13, color: colors.mutedStrong },
  ctaStack: { gap: 10 },
  liveBanner: {
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 18,
    padding: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  liveEyebrowRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.ink,
  },
  liveEyebrow: { fontSize: 11, letterSpacing: 0.7, color: colors.ink },
  liveTitle: { fontSize: 22, lineHeight: 24, color: colors.ink },
  viewPill: {
    backgroundColor: colors.ink,
    borderRadius: radii.control,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  viewPillText: { fontSize: 13, color: colors.accent },
  tabStrip: { gap: 8, paddingVertical: 2 },
  tabPill: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: "#D4D4D4",
    backgroundColor: colors.white,
  },
  tabPillActive: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  tabPillText: { fontSize: 13, color: colors.ink },
  tabPillTextActive: { color: colors.white },
  rosterContainer: {
    backgroundColor: "#FEF08A",
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 20,
    padding: 14,
    gap: 12,
  },
  rosterHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  rosterTitle: { fontSize: 22, color: colors.ink },
  rosterHeaderBtns: { flexDirection: "row", gap: 8 },
  addCard: { gap: spacing.md },
  genderRow: { flexDirection: "row", gap: spacing.sm },
  genderChip: {
    minHeight: 40,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  genderChipActive: { backgroundColor: colors.ink },
  genderText: { fontSize: 14, color: colors.ink },
  genderTextActive: { color: colors.accent },
  rosterSearchBox: {
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 44,
    justifyContent: "center",
  },
  rosterSearchInput: {
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  legendRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  hostBadgeDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#FACC15",
    borderWidth: 1.5,
    borderColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  orgBadgeDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#60A5FA",
    borderWidth: 1.5,
    borderColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeEmoji: { fontSize: 10, color: colors.ink },
  legendText: { fontSize: 12, color: colors.ink },
  rosterWhiteList: {
    backgroundColor: colors.white,
    borderRadius: 16,
    overflow: "hidden",
  },
  rosterRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  rosterRowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  flex: { flex: 1 },
  playerName: { fontSize: 15, color: colors.ink },
  subMeta: { fontSize: 12, color: colors.mutedStrong, marginTop: 2 },
  rowMoreBtn: {
    width: 34,
    height: 30,
    borderRadius: 8,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  moreDots: { fontSize: 14, color: colors.ink },
  stack: { gap: 14 },
  sectionCard: { gap: 12, borderRadius: 20 },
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
  sectionTitle: { fontSize: 22, color: colors.ink },
  emptyInline: { flexDirection: "row", alignItems: "center", gap: 8 },
  inlineRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  sessionList: { gap: 10 },
  sessionRow: {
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
  emptyCenter: { alignItems: "center", paddingVertical: spacing.md, gap: 6 },
  emptyTitle: { fontSize: 16, color: colors.ink, textAlign: "center" },
  emptyDesc: { fontSize: 13, color: colors.mutedStrong, textAlign: "center" },
  rankBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.canvas,
    alignItems: "center",
    justifyContent: "center",
  },
  rankFirst: { backgroundColor: colors.warning },
  rankText: { fontSize: 13, color: colors.ink },
  ratingPill: {
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  ratingPillText: { fontSize: 13, color: colors.ink },
  previewContent: { gap: 12 },
  sessionRowRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  underlineTabs: {
    flexDirection: "row",
    borderBottomWidth: 1.5,
    borderBottomColor: colors.divider,
  },
  underlineTab: {
    paddingVertical: 10,
    alignItems: "center",
    borderBottomWidth: 3,
    borderBottomColor: "transparent",
  },
  underlineTabActive: { borderBottomColor: colors.ink },
  underlineText: { fontSize: 14, color: colors.ink },
  underlineTextMuted: { color: colors.mutedStrong },
  sheetStack: { gap: 12, paddingTop: 4 },
  openPlayDateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.divider,
    backgroundColor: colors.canvas,
  },
});
