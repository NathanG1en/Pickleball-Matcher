import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useRef, useState, type ComponentRef } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Defs, Pattern, Rect } from "react-native-svg";

import {
  ApiClientError,
  type PastSessionSummary,
  type RosterPlayerSummary,
} from "@relly/api-client";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { ConfirmGroupNameSheet } from "@/components/groups/confirm-group-name-sheet";
import { GroupRosterSection } from "@/components/groups/group-roster-section";
import { GroupSettingsSheet } from "@/components/groups/group-settings-sheet";
import {
  GroupLeaderboardView,
  GroupPastSessionsView,
  GroupPollsView,
  GroupWeeklyTrainingCard,
} from "@/components/groups/group-tabs-views";
import { EditGuestSheet, LinkGuestSheet } from "@/components/groups/guest-admin-sheets";
import {
  AddPlayerSheet,
  ImportPlayersSheet,
  PlayerPreviewSheet,
  RosterPlayerMenuSheet,
} from "@/components/groups/roster-sheets";
import { SessionOptionsSheet } from "@/components/groups/session-options-sheet";
import { SessionSummarySheet } from "@/components/groups/session-summary-sheet";
import { formatPollDateCommaTime } from "@/components/polls/poll-widgets";
import {
  BackButton,
  BoltIcon,
  BottomSheet,
  Button,
  CalendarIcon,
  Card,
  CheckIcon,
  GroupPaddleBadgeIcon,
  GroupsIcon,
  MobileScrollHeader,
  MobileScrollIconButton,
  MobileScrollStatusPill,
  PlayCircleIcon,
  PlusIcon,
  RellyMascot,
  RellyText,
  SettingsIcon,
  ShareIcon,
  TrophyIcon,
  useScrollHeader,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { hardShadow } from "@/lib/hard-shadow";

type GroupTab = "roster" | "activity" | "polls" | "leaderboard";

/**
 * 1:1 match of `apps/web/src/app/g/[groupId]/(dashboard)/page.tsx`:
 * - Top bar: `< Groups`, `[ Share ]`, `[ Settings ]`
 * - White identity card with paddle badge, group name, emerald Public / neutral Private pill,
 *   and `Last session · {date} | See summary →` strip when a recent session exists
 * - Non-member Join card, OR Active Session banner / Start New Session CTA
 * - Open poll banner(s) with peeking Relly mascot above tabs (hiding `+ Create a Poll`),
 *   or `+ Create a Poll` when no active poll is open
 * - Horizontal pill tabs: `Roster (N)` | `Activity` | `Polls (N)` | `Leaderboard`
 */
export default function GroupDashboardScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { api } = useAuth();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollHeader = useScrollHeader();

  const [tab, setTab] = useState<GroupTab>("roster");
  const [addPlayerSheetOpen, setAddPlayerSheetOpen] = useState(false);
  const [importSheetOpen, setImportSheetOpen] = useState(false);
  const [startSessionSheetOpen, setStartSessionSheetOpen] = useState(false);
  const [pollSheetOpen, setPollSheetOpen] = useState(false);
  const [settingsSheetOpen, setSettingsSheetOpen] = useState(false);

  const [previewPlayer, setPreviewPlayer] = useState<RosterPlayerSummary | null>(null);
  const [memberMenuPlayer, setMemberMenuPlayer] = useState<RosterPlayerSummary | null>(null);
  const [editingGuest, setEditingGuest] = useState<RosterPlayerSummary | null>(null);
  const [linkingGuest, setLinkingGuest] = useState<RosterPlayerSummary | null>(null);
  const [transferTarget, setTransferTarget] = useState<RosterPlayerSummary | null>(null);
  const [transferError, setTransferError] = useState<string | null>(null);

  const [summarySession, setSummarySession] = useState<PastSessionSummary | null>(null);
  const [menuSession, setMenuSession] = useState<PastSessionSummary | null>(null);

  const dashboardQuery = useQuery({
    queryKey: ["group", groupId],
    queryFn: () => api.groups.get(groupId),
    enabled: Boolean(groupId),
  });

  const data = dashboardQuery.data;
  const isPartOfGroup = Boolean(data?.viewer.isPartOfGroup);

  const pollsQuery = useQuery({
    queryKey: ["group-polls", groupId],
    queryFn: () => api.polls.list(groupId),
    enabled: Boolean(groupId) && isPartOfGroup,
  });

  const tournamentsQuery = useQuery({
    queryKey: ["group-tournaments", groupId],
    queryFn: () => api.tournaments.list(groupId),
    enabled: Boolean(groupId) && isPartOfGroup && tab === "activity",
  });

  const joinGroupMutation = useMutation({
    mutationFn: () => api.groups.join(groupId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      void queryClient.invalidateQueries({ queryKey: ["groups"] });
      void queryClient.invalidateQueries({ queryKey: ["groups-discover"] });
    },
    onError: (err) => {
      Alert.alert(
        "Could not join group",
        err instanceof ApiClientError ? err.message : "Please try again.",
      );
    },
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

  const transferHostMutation = useMutation({
    mutationFn: (confirmationName: string) =>
      api.groups.transferHost(groupId, {
        playerId: transferTarget!.id,
        confirmationName,
      }),
    onSuccess: () => {
      setTransferTarget(null);
      setTransferError(null);
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
    },
    onError: (err) => {
      setTransferError(
        err instanceof ApiClientError ? err.message : "Could not transfer host.",
      );
    },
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

  const existingAccountIds = useMemo(
    () =>
      new Set(
        (data?.roster ?? [])
          .map((p) => p.accountId)
          .filter((id): id is string => Boolean(id)),
      ),
    [data?.roster],
  );

  const activePolls = useMemo(() => {
    const all = pollsQuery.data?.polls ?? [];
    const byId = new Map(all.map((p) => [p.id, p]));
    return (pollsQuery.data?.activePollIds ?? [])
      .map((id) => byId.get(id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
  }, [pollsQuery.data]);

  const firstUnvotedOpenPollId =
    activePolls.find((p) => p.status === "published" && p.votingOpen && !p.viewerHasResponded)
      ?.id ?? null;

  const recentSummarySession = data?.recentSessionId
    ? (data.recentSessions.find((s) => s.id === data.recentSessionId) ?? null)
    : null;

  const tabs: readonly { readonly id: GroupTab; readonly label: string }[] = [
    { id: "roster", label: `Roster (${data?.roster.length ?? 0})` },
    ...(isPartOfGroup
      ? [
          { id: "activity" as const, label: "Activity" },
          {
            id: "polls" as const,
            label: activePolls.length > 0 ? `Polls (${activePolls.length})` : "Polls",
          },
        ]
      : []),
    { id: "leaderboard", label: "Leaderboard" },
  ];

  const activeTab: GroupTab = tabs.some((t) => t.id === tab) ? tab : "roster";

  function handleNewPollPress() {
    if (data?.permissions.canOrganize) {
      setPollSheetOpen(true);
    } else {
      router.push({
        pathname: "/g/[groupId]/polls/new",
        params: { groupId, type: "open_signup" },
      });
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs>
            <Pattern id="groupCanvasDots" width="20" height="20" patternUnits="userSpaceOnUse">
              <Circle cx="2" cy="2" r="1" fill={colors.ink} fillOpacity={0.07} />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#groupCanvasDots)" />
        </Svg>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        scrollEventThrottle={16}
        onScroll={scrollHeader.onScroll}
        refreshControl={
          <RefreshControl
            refreshing={dashboardQuery.isRefetching}
            onRefresh={() => {
              void dashboardQuery.refetch();
              if (isPartOfGroup) void pollsQuery.refetch();
            }}
          />
        }
      >
        {/* Top bar */}
        <View style={styles.topBar}>
          <BackButton
            label="Groups"
            onPress={() => {
              if (router.canGoBack()) router.back();
              else router.replace("/(tabs)/groups");
            }}
          />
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
                        boxShadow: pressed ? hardShadow(1) : hardShadow(2),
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

            {data && (data.permissions.canOrganize || isPartOfGroup) ? (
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
                        boxShadow: pressed ? hardShadow(1) : hardShadow(2),
                        transform: pressed
                          ? [{ translateX: 1 }, { translateY: 1 }]
                          : [{ translateX: 0 }, { translateY: 0 }],
                      },
                    ]}
                  >
                    {data.permissions.canOrganize ? (
                      <SettingsIcon size={18} color={colors.ink} />
                    ) : (
                      <RellyText variant="extrabold" style={styles.moreTopDots}>
                        ···
                      </RellyText>
                    )}
                  </View>
                )}
              </Pressable>
            ) : null}
          </View>
        </View>

        {dashboardQuery.isLoading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.ink} />
          </View>
        ) : null}

        {data ? (
          <>
            {/* Group Identity Card + Last Session Strip */}
            <Card style={styles.identityCard} onLayout={scrollHeader.onHeaderLayout}>
              <View style={styles.identityRow}>
                <View style={styles.paddleBox}>
                  <GroupPaddleBadgeIcon size={34} />
                </View>
                <View style={styles.flex}>
                  <RellyText variant="display" style={styles.groupTitle} numberOfLines={1}>
                    {data.group.name}
                  </RellyText>
                  <View style={styles.groupMetaRow}>
                    <View
                      style={[
                        styles.visibilityChip,
                        data.group.isPublic
                          ? styles.visibilityPublic
                          : styles.visibilityPrivate,
                      ]}
                    >
                      <RellyText
                        variant="bold"
                        style={[
                          styles.visibilityText,
                          data.group.isPublic && styles.visibilityPublicText,
                        ]}
                      >
                        {data.group.isPublic ? "Public Group" : "Private Group"}
                      </RellyText>
                    </View>
                    <RellyText variant="bold" style={styles.meta}>
                      · {data.roster.length} {data.roster.length === 1 ? "player" : "players"}
                    </RellyText>
                  </View>
                </View>
              </View>

              {recentSummarySession ? (
                <Pressable
                  onPress={() => setSummarySession(recentSummarySession)}
                  accessibilityRole="button"
                >
                  <View style={styles.recentStrip}>
                    <View style={styles.recentStripLeft}>
                      <View style={styles.recentDot} />
                      <RellyText variant="bold" style={styles.recentText} numberOfLines={1}>
                        Last session ·{" "}
                        {new Date(recentSummarySession.startedAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })}
                      </RellyText>
                    </View>
                    <RellyText variant="extrabold" style={styles.seeSummaryText}>
                      See summary →
                    </RellyText>
                  </View>
                </Pressable>
              ) : null}
            </Card>

            {/* Primary Action / Non-member Join Card / Active Session */}
            {!isPartOfGroup ? (
              <View style={styles.joinCard}>
                <View style={styles.joinHeader}>
                  <RellyText variant="display" style={styles.joinTitle}>
                    Join {data.group.name}
                  </RellyText>
                  <RellyText variant="bold" style={styles.meta}>
                    Join this public group to participate!
                  </RellyText>
                </View>
                <Button
                  label={joinGroupMutation.isPending ? "Joining…" : "Join Group Now"}
                  size="lg"
                  loading={joinGroupMutation.isPending}
                  onPress={() => joinGroupMutation.mutate()}
                />
              </View>
            ) : data.activeSession ? (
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
                        boxShadow: pressed ? hardShadow(1) : hardShadow(3),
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
            ) : data.permissions.canOrganize ? (
              <Button
                label="Start New Session"
                size="lg"
                leftIcon={<PlayCircleIcon size={22} color={colors.ink} />}
                onPress={() => setStartSessionSheetOpen(true)}
              />
            ) : data.permissions.canStartSession ? (
              <Button
                label="Start Open Play"
                size="lg"
                loading={startOpenPlay.isPending}
                leftIcon={<PlayCircleIcon size={22} color={colors.ink} />}
                onPress={() => startOpenPlay.mutate()}
              />
            ) : (
              <Card style={styles.sectionCard}>
                <RellyText variant="display" style={styles.sectionTitle}>
                  NO ACTIVE SESSION
                </RellyText>
                <RellyText variant="bold" style={styles.meta}>
                  Live matchups appear when an organizer starts a session.
                </RellyText>
              </Card>
            )}

            {/* Open Poll Banner(s) above tabs — hides `+ Create a Poll` when any active poll exists */}
            {isPartOfGroup && activePolls.length > 0 ? (
              <View style={styles.activePollsStack}>
                {activePolls.map((poll) => {
                  const isOpenSignup = poll.pollType === "open_signup";
                  const confirmedOpt = poll.confirmedOptionId
                    ? poll.options.find((o) => o.id === poll.confirmedOptionId)
                    : null;
                  const isConfirmed = poll.status === "confirmed";
                  const isOpen = poll.status === "published" && poll.votingOpen;
                  const ctaLabel =
                    isOpen && !poll.viewerHasResponded
                      ? isOpenSignup
                        ? "Join →"
                        : "Vote →"
                      : "View →";
                  const bgStyle = isConfirmed
                    ? styles.pollBannerConfirmed
                    : isOpen
                      ? styles.pollBannerOpen
                      : styles.pollBannerClosed;

                  const subParts: string[] = [];
                  if (isOpenSignup) {
                    subParts.push(
                      `${poll.options.length} ${poll.options.length === 1 ? "slot" : "slots"}`,
                    );
                    subParts.push(`${poll.totalResponded}/${poll.audienceCount} responded`);
                    if (poll.viewerHasResponded) subParts.push("Signed up");
                  } else if (isConfirmed) {
                    subParts.push(`Confirmed: ${confirmedOpt?.courtName ?? "Venue set"}`);
                    subParts.push(`${poll.totalResponded}/${poll.audienceCount} voted`);
                  } else if (isOpen) {
                    subParts.push(`${poll.totalResponded}/${poll.audienceCount} voted`);
                    if (poll.viewerHasResponded) subParts.push("Voted");
                  } else {
                    subParts.push("Voting closed");
                    subParts.push(`${poll.totalResponded}/${poll.audienceCount} voted`);
                  }

                  const showPeek = poll.id === firstUnvotedOpenPollId;

                  return (
                    <View key={poll.id} style={styles.pollBannerWrap}>
                      {showPeek ? (
                        <View pointerEvents="none" style={styles.peekMascot}>
                          <RellyMascot pose="peek" size="sm" />
                        </View>
                      ) : null}
                      <Pressable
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
                              styles.pollBannerCard,
                              bgStyle,
                              {
                                boxShadow: pressed ? hardShadow(1) : hardShadow(3),
                                transform: pressed
                                  ? [{ translateX: 1.5 }, { translateY: 1.5 }]
                                  : [{ translateX: 0 }, { translateY: 0 }],
                              },
                            ]}
                          >
                            <View style={styles.pollBannerTop}>
                              <View style={styles.flex}>
                                <RellyText
                                  variant="extrabold"
                                  style={styles.pollBannerTitle}
                                  numberOfLines={2}
                                >
                                  {poll.title ? `${poll.title} · ` : ""}
                                  {formatPollDateCommaTime(poll.playAt)}
                                </RellyText>
                                <RellyText
                                  variant="bold"
                                  style={styles.pollBannerSub}
                                  numberOfLines={1}
                                >
                                  {subParts.join(" · ")}
                                </RellyText>
                              </View>
                              <View style={styles.pollBannerCta}>
                                <RellyText variant="bold" style={styles.pollBannerCtaText}>
                                  {ctaLabel}
                                </RellyText>
                              </View>
                            </View>

                            {!isOpenSignup && !isConfirmed && isOpen ? (
                              <View style={styles.pollBannerFooter}>
                                <RellyText variant="bold" style={styles.pollBannerSub}>
                                  Poll ends{" "}
                                  <RellyText variant="extrabold" style={styles.pollBannerEndTime}>
                                    {formatPollDateCommaTime(poll.votingDeadline)}
                                  </RellyText>
                                </RellyText>
                              </View>
                            ) : null}
                          </View>
                        )}
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            ) : isPartOfGroup && data.viewer.accountId ? (
              <Button
                label="+ Create a Poll"
                variant="secondary"
                size="lg"
                onPress={handleNewPollPress}
              />
            ) : null}

            {/* Horizontal Pill Tabs */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tabStrip}
            >
              {tabs.map((item) => {
                const active = activeTab === item.id;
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

            {/* TAB 1: ROSTER */}
            {activeTab === "roster" ? (
              <GroupRosterSection
                roster={data.roster}
                canManageRoster={data.permissions.canManageRoster}
                onOpenImport={() => setImportSheetOpen(true)}
                onOpenAdd={() => setAddPlayerSheetOpen(true)}
                onSelectPlayer={setPreviewPlayer}
                onOpenPlayerMenu={setMemberMenuPlayer}
              />
            ) : null}

            {/* TAB 2: ACTIVITY (Weekly Training + Tournaments + Past Sessions) */}
            {activeTab === "activity" ? (
              <View style={styles.stack}>
                <GroupWeeklyTrainingCard
                  groupId={groupId}
                  isOrganizer={data.permissions.canOrganize}
                  plan={data.weeklyPlan}
                />

                {/* Tournaments section: navigation handlers kept intact for Tournaments branch */}
                <Card style={styles.sectionCard}>
                  <View style={[styles.cardHeaderRow, styles.wrapRow]}>
                    <RellyText variant="display" style={styles.sectionTitle}>
                      TOURNAMENTS
                    </RellyText>
                    {data.permissions.canOrganize ? (
                      <Button
                        label="+ Create Tournament"
                        size="sm"
                        onPress={() => router.push(`/g/${groupId}/tournaments/new`)}
                      />
                    ) : null}
                  </View>
                  {(tournamentsQuery.data?.tournaments ?? []).length === 0 ? (
                    <View style={styles.emptyInline}>
                      <TrophyIcon size={18} color={colors.mutedStrong} />
                      <RellyText variant="body" style={styles.meta}>
                        No tournaments yet.
                      </RellyText>
                    </View>
                  ) : (
                    (tournamentsQuery.data?.tournaments ?? []).map((t) => (
                      <Pressable
                        key={t.id}
                        accessibilityRole="button"
                        onPress={() => router.push(`/g/${groupId}/tournaments/${t.id}`)}
                      >
                        <View style={styles.inlineRow}>
                          <RellyText variant="bold" style={styles.playerName}>
                            {t.name}
                          </RellyText>
                          <RellyText variant="body" style={styles.subMeta}>
                            {t.status}
                          </RellyText>
                        </View>
                      </Pressable>
                    ))
                  )}
                </Card>

                <GroupPastSessionsView
                  sessions={data.recentSessions}
                  canOrganize={data.permissions.canOrganize}
                  onSelectSummary={setSummarySession}
                  onOpenMenu={setMenuSession}
                />
              </View>
            ) : null}

            {/* TAB 3: POLLS */}
            {activeTab === "polls" ? (
              <GroupPollsView
                groupId={groupId}
                groupName={data.group.name}
                polls={pollsQuery.data?.polls ?? []}
                canCreatePoll={Boolean(data.viewer.accountId && isPartOfGroup)}
                onNewPoll={handleNewPollPress}
              />
            ) : null}

            {/* TAB 4: LEADERBOARD */}
            {activeTab === "leaderboard" ? (
              <GroupLeaderboardView roster={data.roster} onSelectPlayer={setPreviewPlayer} />
            ) : null}
          </>
        ) : null}
      </ScrollView>

      {data ? (
        <MobileScrollHeader
          visible={scrollHeader.visible}
          align="center"
          onBack={() => {
            if (router.canGoBack()) router.back();
            else router.replace("/(tabs)/groups");
          }}
          backLabel="Back to groups"
          title={data.group.name}
          onTapTitle={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
          rightSlot={
            data.activeSession && isPartOfGroup ? (
              <MobileScrollStatusPill
                label="Live"
                tone="live-soft"
                onPress={() =>
                  router.push({
                    pathname: "/g/[groupId]/sessions/[sessionId]",
                    params: { groupId, sessionId: data.activeSession!.id },
                  })
                }
              />
            ) : isPartOfGroup && data.permissions.canStartSession ? (
              <MobileScrollIconButton
                variant="accent"
                accessibilityLabel="Start session"
                onPress={() =>
                  data.permissions.canOrganize
                    ? setStartSessionSheetOpen(true)
                    : startOpenPlay.mutate()
                }
              >
                <PlusIcon size={16} color={colors.ink} strokeWidth={2.6} />
              </MobileScrollIconButton>
            ) : undefined
          }
        />
      ) : null}

      {/* Start New Session Format Sheet */}
      <BottomSheet
        visible={startSessionSheetOpen}
        onClose={() => setStartSessionSheetOpen(false)}
        title="START NEW SESSION"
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
            <View style={[styles.limeIconBox, styles.skyIconBox]}>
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

      {/* New Poll Type Sheet */}
      <BottomSheet
        visible={pollSheetOpen}
        onClose={() => setPollSheetOpen(false)}
        title="NEW POLL"
      >
        <Card style={styles.sectionCard}>
          <View style={styles.iconTitleRow}>
            <View style={styles.limeIconBox}>
              <CheckIcon size={16} color={colors.ink} strokeWidth={2.6} />
            </View>
            <RellyText variant="display" style={styles.sectionTitle}>
              COURT VOTE
            </RellyText>
          </View>
          <RellyText variant="body" style={styles.meta}>
            Vote on a court for one play time.
          </RellyText>
          <Button
            label="Court Vote →"
            variant="dark"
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
          <View style={styles.iconTitleRow}>
            <View style={[styles.limeIconBox, styles.skyIconBox]}>
              <GroupsIcon size={16} color={colors.ink} strokeWidth={2.4} />
            </View>
            <RellyText variant="display" style={styles.sectionTitle}>
              OPEN SIGNUP
            </RellyText>
          </View>
          <RellyText variant="body" style={styles.meta}>
            Post court & time slots anyone can join.
          </RellyText>
          <Button
            label="Open Signup →"
            variant="dark"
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

      {/* Player Preview Sheet */}
      <PlayerPreviewSheet
        player={previewPlayer}
        onClose={() => setPreviewPlayer(null)}
        groupId={groupId}
        canManage={Boolean(data?.permissions.canManageRoster)}
        isHost={Boolean(data?.permissions.isHost)}
        onTogglePin={(p) => togglePinMutation.mutate(p)}
        onEditGuest={setEditingGuest}
        onLinkGuest={setLinkingGuest}
        onRemove={confirmRemovePlayer}
      />

      {/* Add & Import Sheets */}
      <AddPlayerSheet
        visible={addPlayerSheetOpen}
        onClose={() => setAddPlayerSheetOpen(false)}
        groupId={groupId}
        existingAccountIds={existingAccountIds}
      />

      <ImportPlayersSheet
        visible={importSheetOpen}
        onClose={() => setImportSheetOpen(false)}
        groupId={groupId}
      />

      {/* Group Settings Sheet */}
      {data ? (
        <GroupSettingsSheet
          visible={settingsSheetOpen}
          onClose={() => setSettingsSheetOpen(false)}
          dashboard={data}
        />
      ) : null}

      {/* Roster Member Menu */}
      <RosterPlayerMenuSheet
        player={memberMenuPlayer}
        onClose={() => setMemberMenuPlayer(null)}
        groupId={groupId}
        isHost={Boolean(data?.permissions.isHost)}
        onTogglePin={(p) => togglePinMutation.mutate(p)}
        onEditGuest={setEditingGuest}
        onLinkGuest={setLinkingGuest}
        onToggleOrganizer={(p) => toggleOrganizerMutation.mutate(p)}
        onTransferHost={(p) => {
          setTransferError(null);
          setTransferTarget(p);
        }}
        onRemove={confirmRemovePlayer}
      />

      {/* Edit & Link Guest Sheets */}
      <EditGuestSheet
        guest={editingGuest}
        groupId={groupId}
        onClose={() => setEditingGuest(null)}
      />

      <LinkGuestSheet
        guest={linkingGuest}
        groupId={groupId}
        allPlayers={data?.roster ?? []}
        onClose={() => setLinkingGuest(null)}
      />

      {/* Transfer Host Confirmation */}
      <ConfirmGroupNameSheet
        visible={transferTarget !== null}
        onClose={() => setTransferTarget(null)}
        onConfirm={(val) => transferHostMutation.mutate(val)}
        title="Transfer Host"
        description={
          transferTarget
            ? `Transfer host privileges to ${transferTarget.name}? Enter the group name to continue.`
            : ""
        }
        groupName={data?.group.name ?? ""}
        confirmLabel="Transfer Host"
        pendingLabel="Transferring…"
        isPending={transferHostMutation.isPending}
        error={transferError}
        onClearError={() => setTransferError(null)}
      />

      {/* Session Summary Sheet */}
      <SessionSummarySheet
        session={summarySession}
        groupId={groupId}
        onClose={() => setSummarySession(null)}
      />

      {/* Past Session Options Sheet */}
      <SessionOptionsSheet
        session={menuSession}
        groupId={groupId}
        onClose={() => setMenuSession(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: spacing.lg, gap: 14, paddingBottom: spacing.xxl },
  flex: { flex: 1 },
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
  moreTopDots: { fontSize: 18, color: colors.ink },
  center: { paddingVertical: spacing.xxl, alignItems: "center" },
  identityCard: { borderRadius: 20, paddingVertical: 14, gap: 12 },
  identityRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  paddleBox: {
    width: 52,
    height: 52,
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  groupTitle: { fontSize: 28, lineHeight: 30, color: colors.ink },
  groupMetaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  visibilityChip: {
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  visibilityPublic: { backgroundColor: colors.accentSoft },
  visibilityPrivate: { backgroundColor: colors.disabledBg },
  visibilityText: { fontSize: 12, color: colors.ink },
  visibilityPublicText: { color: colors.ink },
  meta: { fontSize: 13, color: colors.mutedStrong },
  recentStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingTop: 12,
    borderTopWidth: borders.default,
    borderTopColor: colors.divider,
  },
  recentStripLeft: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1 },
  recentDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
  },
  recentText: { fontSize: 13, color: colors.mutedStrong },
  seeSummaryText: { fontSize: 13, color: colors.ink },

  joinCard: {
    borderRadius: 24,
    borderWidth: borders.heavy,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
    padding: 20,
    gap: 14,
  },
  joinHeader: { gap: 4 },
  joinTitle: { fontSize: 26, lineHeight: 28, color: colors.ink },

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
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.ink },
  liveEyebrow: { fontSize: 11, letterSpacing: 0.7, color: colors.ink },
  liveTitle: { fontSize: 22, lineHeight: 24, color: colors.ink },
  viewPill: {
    backgroundColor: colors.ink,
    borderRadius: radii.control,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  viewPillText: { fontSize: 13, color: colors.accent },

  activePollsStack: { gap: 10 },
  pollBannerWrap: { position: "relative" },
  peekMascot: {
    position: "absolute",
    top: -64,
    right: 16,
    zIndex: 10,
  },
  pollBannerCard: {
    borderRadius: 18,
    borderWidth: borders.default,
    borderColor: colors.ink,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 10,
  },
  pollBannerOpen: { backgroundColor: colors.hostRow },
  pollBannerConfirmed: { backgroundColor: colors.accentSoft },
  pollBannerClosed: { backgroundColor: colors.surface },
  pollBannerTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  pollBannerTitle: { fontSize: 16, color: colors.ink },
  pollBannerSub: { fontSize: 12, color: colors.mutedStrong, marginTop: 2 },
  pollBannerCta: {
    backgroundColor: colors.ink,
    borderRadius: radii.control,
    paddingHorizontal: 14,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  pollBannerCtaText: { fontSize: 13, color: colors.white },
  pollBannerFooter: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  pollBannerEndTime: { fontSize: 12, color: colors.ink },

  tabStrip: { gap: 8, paddingVertical: 2 },
  tabPill: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: colors.divider,
    backgroundColor: colors.white,
  },
  tabPillActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  tabPillText: { fontSize: 13, color: colors.ink },
  tabPillTextActive: { color: colors.white },

  stack: { gap: 14 },
  sectionCard: { gap: 12, borderRadius: 20 },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  wrapRow: { flexWrap: "wrap", rowGap: 8 },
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
  skyIconBox: { backgroundColor: colors.sky },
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
  playerName: { fontSize: 15, color: colors.ink },
  subMeta: { fontSize: 12, color: colors.mutedStrong, marginTop: 2 },
  openPlayDateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radii.control,
    borderWidth: 1.5,
    borderColor: colors.divider,
    backgroundColor: colors.canvas,
  },
});
