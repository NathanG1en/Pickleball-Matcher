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
import { RellyText as Text } from "@/components/ui/relly-text";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiClientError } from "@relly/api-client";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { BackButton, Button, Card, SegmentedTabs, TextField } from "@/components/ui";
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

        {dashboardQuery.isLoading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.ink} />
          </View>
        ) : null}

        {data ? (
          <>
            <View style={styles.headerRow}>
              <View style={styles.headerBlock}>
                <Text style={styles.title}>{data.group.name}</Text>
                <Text style={styles.meta}>
                  {data.roster.length} {data.roster.length === 1 ? "player" : "players"}
                  {data.group.isPublic ? " · Public" : " · Private"}
                </Text>
              </View>
              <Button
                label="Share"
                variant="secondary"
                size="sm"
                onPress={() =>
                  void Share.share({
                    message: `Join ${data.group.name} on Relly: https://relly.app/g/${groupId}/join`,
                  })
                }
              />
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
                style={({ pressed }) => [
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
                  <Text style={styles.liveEyebrow}>
                    {data.activeSession.type === "open_play" ? "OPEN PLAY LIVE" : `ROUND ${data.activeSession.currentRoundNumber} LIVE`}
                  </Text>
                  <Text style={styles.liveTitle}>
                    {data.activeSession.name || "Active Session"}
                  </Text>
                </View>
                <View style={styles.viewPill}>
                  <Text style={styles.viewPillText}>View</Text>
                </View>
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
                    <Text style={styles.rank}>{index + 1}</Text>
                    <Text style={styles.playerName} numberOfLines={1}>
                      {player.name}
                    </Text>
                    <Text style={styles.rating}>{player.dupr}</Text>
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
                      label="Add Guest Player"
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
                      <Text style={styles.playerName} numberOfLines={1}>
                        {player.name}
                      </Text>
                      <Text style={styles.subMeta}>
                        {player.accountId ? "Member" : "Guest"} · {player.dupr}
                      </Text>
                    </View>
                  ))}
                </Card>
              </View>
            ) : null}

            {tab === "sessions" ? (
              <View style={styles.sectionGap}>
                {data.recentSessions.length === 0 ? (
                  <Card>
                    <Text style={styles.subMeta}>No sessions played yet.</Text>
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
                      style={({ pressed }) => [
                        styles.sessionRow,
                        {
                          boxShadow: pressed ? "1px 1px 0px #000000" : "2px 2px 0px #000000",
                        },
                      ]}
                    >
                      <View style={styles.flex}>
                        <Text style={styles.playerName}>
                          {session.name ||
                            (session.type === "open_play" ? "Open Play" : "Structured Session")}
                        </Text>
                        <Text style={styles.subMeta}>
                          {session.status === "active"
                            ? "Live now"
                            : new Date(session.startedAt).toLocaleDateString()}
                        </Text>
                      </View>
                      <Text style={styles.chevron}>›</Text>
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
  content: { padding: spacing.lg, gap: spacing.md },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  center: { paddingVertical: spacing.xxl, alignItems: "center" },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  headerBlock: { flex: 1, gap: 2 },
  title: { fontSize: 28, fontFamily: "BarlowCondensed_800ExtraBold", color: colors.ink },
  meta: { fontSize: 14, fontFamily: "PlusJakartaSans_600SemiBold", color: colors.mutedStrong },
  liveBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.accentSoft,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.card,
    padding: spacing.lg,
    gap: spacing.md,
  },
  liveBannerCopy: { flex: 1, gap: 2 },
  liveEyebrow: { fontSize: 11, fontFamily: "PlusJakartaSans_800ExtraBold", color: colors.ink, letterSpacing: 0.6 },
  liveTitle: { fontSize: 18, fontFamily: "PlusJakartaSans_800ExtraBold", color: colors.ink },
  viewPill: {
    backgroundColor: colors.ink,
    borderRadius: radii.control,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  viewPillText: { fontSize: 14, fontFamily: "PlusJakartaSans_800ExtraBold", color: colors.white },
  listCard: { paddingVertical: spacing.xs },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  rank: { width: 24, fontSize: 14, fontFamily: "PlusJakartaSans_800ExtraBold", color: colors.mutedStrong },
  playerName: { flex: 1, fontSize: 16, fontFamily: "PlusJakartaSans_700Bold", color: colors.ink },
  rating: { fontSize: 16, fontFamily: "JetBrainsMono_700Bold", color: colors.ink },
  subMeta: { fontSize: 14, fontFamily: "PlusJakartaSans_600SemiBold", color: colors.mutedStrong },
  sectionGap: { gap: spacing.md },
  formCard: { gap: spacing.md },
  formActions: { flexDirection: "row", gap: spacing.sm },
  flex: { flex: 1 },
  sessionRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.card,
    padding: spacing.md,
  },
  chevron: { fontSize: 22, fontFamily: "PlusJakartaSans_800ExtraBold", color: colors.ink },
});
