import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Defs, Pattern, Rect } from "react-native-svg";

import { ApiClientError } from "@relly/api-client";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import {
  BackButton,
  Button,
  Card,
  ChevronRightIcon,
  PlayerAvatar,
  RellyText,
  SegmentedTabs,
  ShareIcon,
  TextField,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

type DashboardTab = "leaderboard" | "roster" | "sessions";

export default function GroupDashboardScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const router = useRouter();
  const { api } = useAuth();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<DashboardTab>("leaderboard");
  const [showAddGuest, setShowAddGuest] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [guestError, setGuestError] = useState<string | null>(null);

  const dashboardQuery = useQuery({
    queryKey: ["group", groupId],
    queryFn: () => api.groups.get(groupId),
    enabled: Boolean(groupId),
  });

  const addGuest = useMutation({
    mutationFn: (name: string) => api.groups.addPlayer(groupId, { name }),
    onSuccess: () => {
      setGuestName("");
      setGuestError(null);
      setShowAddGuest(false);
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      void queryClient.invalidateQueries({ queryKey: ["groups"] });
    },
    onError: (err) => {
      setGuestError(err instanceof ApiClientError ? err.message : "Could not add player.");
    },
  });

  const data = dashboardQuery.data;

  const sortedLeaderboard = useMemo(() => {
    if (!data) return [];
    return [...data.roster].sort((a, b) => b.rating - a.rating);
  }, [data]);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs>
            <Pattern id="groupDots" width="20" height="20" patternUnits="userSpaceOnUse">
              <Circle cx="2" cy="2" r="1" fill="#000000" fillOpacity={0.07} />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#groupDots)" />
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
        <View style={styles.topRow}>
          <BackButton label="Groups" />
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
                      styles.iconBtn,
                      {
                        boxShadow: pressed ? "1px 1px 0px #000000" : "2px 2px 0px #000000",
                        transform: pressed
                          ? [{ translateX: 1 }, { translateY: 1 }]
                          : [{ translateX: 0 }, { translateY: 0 }],
                      },
                    ]}
                  >
                    <ShareIcon size={17} color={colors.ink} />
                  </View>
                )}
              </Pressable>
            ) : null}

            {data?.permissions.canStartSession && !data.activeSession ? (
              <Button
                label="Start Session"
                size="sm"
                onPress={() =>
                  router.push({
                    pathname: "/g/[groupId]/sessions/new",
                    params: { groupId },
                  })
                }
              />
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
            <View style={styles.headerBlock}>
              <RellyText variant="display" style={styles.title}>
                {data.group.name.toUpperCase()}
              </RellyText>
              <RellyText variant="body" style={styles.meta}>
                {data.roster.length} {data.roster.length === 1 ? "player" : "players"}
                {data.group.isPublic ? " · Public" : " · Private"}
              </RellyText>
            </View>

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
                    <View style={styles.liveBannerCopy}>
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
            ) : null}

            <SegmentedTabs
              value={tab}
              onChange={setTab}
              options={[
                { value: "leaderboard", label: "Ratings" },
                { value: "roster", label: "Roster" },
                { value: "sessions", label: "Sessions" },
              ]}
            />

            {tab === "leaderboard" ? (
              <Card style={styles.listCard}>
                {sortedLeaderboard.map((player, index) => (
                  <View
                    key={player.id}
                    style={[styles.row, index > 0 && styles.rowBorder]}
                  >
                    <View
                      style={[
                        styles.rankBadge,
                        index === 0 && styles.rankBadgeTop,
                      ]}
                    >
                      <RellyText variant="mono" style={styles.rankText}>
                        {index + 1}
                      </RellyText>
                    </View>
                    <PlayerAvatar
                      name={player.name}
                      color={player.avatarColor}
                      size={36}
                    />
                    <View style={styles.flex}>
                      <RellyText variant="bold" style={styles.playerName} numberOfLines={1}>
                        {player.name}
                      </RellyText>
                      <RellyText variant="body" style={styles.subMeta}>
                        {player.ratedGamesPlayed}{" "}
                        {player.ratedGamesPlayed === 1 ? "game" : "games"}
                      </RellyText>
                    </View>
                    <View
                      style={[
                        styles.duprPill,
                        index === 0 && styles.duprPillTop,
                      ]}
                    >
                      <RellyText variant="mono" style={styles.duprText}>
                        {player.dupr}
                      </RellyText>
                    </View>
                  </View>
                ))}
              </Card>
            ) : null}

            {tab === "roster" ? (
              <View style={styles.sectionGap}>
                {data.permissions.canManageRoster ? (
                  showAddGuest ? (
                    <Card style={styles.formCard}>
                      <TextField
                        label="Guest player name"
                        value={guestName}
                        onChangeText={setGuestName}
                        placeholder="Jordan"
                        error={guestError}
                      />
                      <View style={styles.formActions}>
                        <Button
                          label="Cancel"
                          variant="secondary"
                          size="sm"
                          onPress={() => setShowAddGuest(false)}
                          style={styles.flex}
                        />
                        <Button
                          label="Add Guest"
                          size="sm"
                          loading={addGuest.isPending}
                          disabled={!guestName.trim()}
                          onPress={() => addGuest.mutate(guestName.trim())}
                          style={styles.flex}
                        />
                      </View>
                    </Card>
                  ) : (
                    <Button
                      label="+ Add Guest Player"
                      variant="secondary"
                      size="sm"
                      onPress={() => setShowAddGuest(true)}
                    />
                  )
                ) : null}

                <Card style={styles.listCard}>
                  {data.roster.map((player, index) => (
                    <View
                      key={player.id}
                      style={[styles.row, index > 0 && styles.rowBorder]}
                    >
                      <PlayerAvatar
                        name={player.name}
                        color={player.avatarColor}
                        size={36}
                      />
                      <View style={styles.flex}>
                        <RellyText variant="bold" style={styles.playerName} numberOfLines={1}>
                          {player.name}
                        </RellyText>
                        <RellyText variant="body" style={styles.subMeta}>
                          {player.accountId ? "Member" : "Guest"}
                        </RellyText>
                      </View>
                      <View style={styles.duprPill}>
                        <RellyText variant="mono" style={styles.duprText}>
                          {player.dupr}
                        </RellyText>
                      </View>
                    </View>
                  ))}
                </Card>
              </View>
            ) : null}

            {tab === "sessions" ? (
              <View style={styles.sectionGap}>
                {data.recentSessions.length === 0 ? (
                  <Card>
                    <RellyText variant="body" style={styles.subMeta}>
                      No sessions played yet.
                    </RellyText>
                  </Card>
                ) : (
                  data.recentSessions.map((session) => (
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
                              boxShadow: pressed ? "1px 1px 0px #000000" : "2px 2px 0px #000000",
                              transform: pressed
                                ? [{ translateX: 1 }, { translateY: 1 }]
                                : [{ translateX: 0 }, { translateY: 0 }],
                            },
                          ]}
                        >
                          <View style={styles.flex}>
                            <RellyText variant="display" style={styles.sessionTitle}>
                              {session.name ||
                                (session.type === "open_play" ? "Open Play" : "Structured Session")}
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
                          <ChevronRightIcon size={18} color={colors.ink} />
                        </View>
                      )}
                    </Pressable>
                  ))
                )}
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  topActions: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  center: { paddingVertical: spacing.xxl, alignItems: "center" },
  headerBlock: { gap: 2 },
  title: { fontSize: 34, lineHeight: 36, color: colors.ink },
  meta: { fontSize: 13, color: colors.mutedStrong },
  liveBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.accentSoft,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.card,
    padding: spacing.md,
    gap: spacing.md,
  },
  liveBannerCopy: { flex: 1, gap: 2 },
  liveEyebrowRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: colors.ink,
  },
  liveEyebrow: { fontSize: 11, color: colors.ink, letterSpacing: 0.6 },
  liveTitle: { fontSize: 22, lineHeight: 24, color: colors.ink },
  viewPill: {
    backgroundColor: colors.ink,
    borderRadius: radii.control,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  viewPillText: { fontSize: 13, color: colors.accent },
  listCard: { paddingVertical: spacing.xs },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: 10,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  rankBadge: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  rankBadgeTop: {
    backgroundColor: colors.warning,
  },
  rankText: { fontSize: 12, color: colors.ink },
  playerName: { fontSize: 15, color: colors.ink },
  subMeta: { fontSize: 12, color: colors.mutedStrong },
  duprPill: {
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  duprPillTop: {
    backgroundColor: colors.accent,
  },
  duprText: { fontSize: 14, color: colors.ink },
  sectionGap: { gap: spacing.sm },
  formCard: { gap: spacing.md },
  formActions: { flexDirection: "row", gap: spacing.sm },
  flex: { flex: 1 },
  sessionRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: spacing.sm,
  },
  sessionTitle: { fontSize: 20, lineHeight: 22, color: colors.ink },
});
