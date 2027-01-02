import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Defs, Pattern, Rect } from "react-native-svg";

import type { GroupSummary } from "@relly/api-client";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { Button, Card, RellyMascot, RellyText, TextField } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

function liveSessionLabel(live: NonNullable<GroupSummary["activeSession"]>): string {
  if (live.type === "open_play") return "Open play running";
  return live.currentRoundNumber > 0
    ? `Round ${live.currentRoundNumber} in play`
    : "Lineup being set";
}

/**
 * Mirrors `apps/web/src/components/home/your-groups-home.tsx`:
 * 1. Relly mascot + lowercase wordmark header + New Group CTA
 * 2. Grouped `LIVE NOW (N)` white banner with black/lime `Court →` pill
 * 3. Cream `Your groups` card with white interactive rows and yellow `Open →` pills
 */
export default function GroupsHomeScreen() {
  const { api } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [groupName, setGroupName] = useState("");

  const groupsQuery = useQuery({
    queryKey: ["groups"],
    queryFn: () => api.groups.list(),
  });

  const createGroup = useMutation({
    mutationFn: (name: string) => api.groups.create({ name }),
    onSuccess: () => {
      setGroupName("");
      setShowCreate(false);
      void queryClient.invalidateQueries({ queryKey: ["groups"] });
    },
  });

  const groups = groupsQuery.data?.groups ?? [];
  const liveGroups = groups.filter((g) => g.activeSession !== null);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs>
            <Pattern id="homeDots" width="20" height="20" patternUnits="userSpaceOnUse">
              <Circle cx="2" cy="2" r="1" fill="#000000" fillOpacity={0.07} />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#homeDots)" />
        </Svg>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={groupsQuery.isRefetching}
            onRefresh={() => void groupsQuery.refetch()}
          />
        }
      >
        <View style={styles.headerRow}>
          <View style={styles.brandRow}>
            <RellyMascot pose="wave" size="xs" />
            <RellyText variant="wordmark" style={styles.wordmark}>
              relly
            </RellyText>
          </View>
          <Button
            label={showCreate ? "Cancel" : "+ New Group"}
            variant={showCreate ? "secondary" : "primary"}
            size="sm"
            onPress={() => setShowCreate((v) => !v)}
          />
        </View>

        {showCreate ? (
          <Card style={styles.createCard}>
            <TextField
              label="Group name"
              value={groupName}
              onChangeText={setGroupName}
              placeholder="Tuesday Night Courts"
            />
            <Button
              label="Create Group"
              loading={createGroup.isPending}
              disabled={!groupName.trim()}
              onPress={() => createGroup.mutate(groupName.trim())}
            />
          </Card>
        ) : null}

        {liveGroups.length > 0 ? (
          <View style={styles.liveCard}>
            <View style={styles.liveHeader}>
              <View style={styles.liveDot} />
              <RellyText variant="extrabold" style={styles.liveHeaderText}>
                LIVE NOW ({liveGroups.length})
              </RellyText>
            </View>
            {liveGroups.map((group, idx) => (
              <Pressable
                key={group.id}
                accessibilityRole="button"
                onPress={() =>
                  router.push({
                    pathname: "/g/[groupId]/sessions/[sessionId]",
                    params: { groupId: group.id, sessionId: group.activeSession!.id },
                  })
                }
                style={[styles.liveRow, idx > 0 && styles.liveRowBorder]}
              >
                <View style={styles.flex}>
                  <RellyText variant="display" style={styles.liveGroupName}>
                    {group.name}
                  </RellyText>
                  <RellyText variant="body" style={styles.liveSubtext}>
                    {liveSessionLabel(group.activeSession!)}
                  </RellyText>
                </View>
                <View style={styles.courtPill}>
                  <RellyText variant="bold" style={styles.courtPillText}>
                    Court →
                  </RellyText>
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}

        {groups.length === 0 && !groupsQuery.isLoading ? (
          <Card style={styles.emptyCard}>
            <RellyMascot pose="peek" size="sm" />
            <RellyText variant="display" style={styles.emptyTitle}>
              NO GROUPS YET
            </RellyText>
            <RellyText variant="body" style={styles.emptyBody}>
              Create your first group to start running rounds.
            </RellyText>
          </Card>
        ) : null}

        {groups.length > 0 ? (
          <Card style={styles.yourGroupsCard}>
            <View style={styles.sectionHeader}>
              <RellyText variant="extrabold" style={styles.sectionTitle}>
                Your groups
              </RellyText>
              <RellyText variant="bold" style={styles.sectionCount}>
                {groups.length} {groups.length === 1 ? "group" : "groups"}
              </RellyText>
            </View>

            <View style={styles.groupList}>
              {groups.map((group) => (
                <Pressable
                  key={group.id}
                  accessibilityRole="button"
                  onPress={() =>
                    router.push({ pathname: "/g/[groupId]", params: { groupId: group.id } })
                  }
                  style={({ pressed }) => [
                    styles.groupRow,
                    {
                      boxShadow: pressed ? "1px 1px 0px #000000" : "2px 2px 0px #000000",
                      transform: pressed
                        ? [{ translateX: 1.5 }, { translateY: 1.5 }]
                        : [{ translateX: 0 }, { translateY: 0 }],
                    },
                  ]}
                >
                  <View style={styles.flex}>
                    <RellyText variant="display" style={styles.groupName}>
                      {group.name}
                    </RellyText>
                    <RellyText variant="body" style={styles.groupMeta}>
                      {group.playerCount} {group.playerCount === 1 ? "player" : "players"}
                      {group.isHost ? " · Host" : ""}
                    </RellyText>
                  </View>
                  <View style={styles.openPill}>
                    <RellyText variant="bold" style={styles.openPillText}>
                      Open →
                    </RellyText>
                  </View>
                </Pressable>
              ))}
            </View>
          </Card>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  wordmark: { fontSize: 32, color: colors.ink },
  createCard: { gap: spacing.md },
  liveCard: {
    borderRadius: radii.card,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    overflow: "hidden",
  },
  liveHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  liveDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: colors.ink,
  },
  liveHeaderText: {
    fontSize: 11,
    letterSpacing: 0.8,
    color: colors.mutedStrong,
  },
  liveRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: colors.white,
  },
  liveRowBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  liveGroupName: { fontSize: 22, lineHeight: 24, color: colors.ink },
  liveSubtext: { fontSize: 12, color: colors.mutedStrong, marginTop: 2 },
  courtPill: {
    backgroundColor: colors.ink,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  courtPillText: { fontSize: 12, color: colors.accent },
  emptyCard: { alignItems: "center", gap: spacing.xs, paddingVertical: spacing.xl },
  emptyTitle: { fontSize: 24, color: colors.ink },
  emptyBody: { fontSize: 14, color: colors.mutedStrong, textAlign: "center" },
  yourGroupsCard: { gap: spacing.md },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: { fontSize: 15, color: colors.ink },
  sectionCount: { fontSize: 12, color: colors.mutedStrong },
  groupList: { gap: 10 },
  groupRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  flex: { flex: 1 },
  groupName: { fontSize: 22, lineHeight: 24, color: colors.ink },
  groupMeta: { fontSize: 12, color: colors.mutedStrong, marginTop: 2 },
  openPill: {
    backgroundColor: colors.warning,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    paddingHorizontal: 12,
    paddingVertical: 6,
    boxShadow: "2px 2px 0px #000000",
  },
  openPillText: { fontSize: 13, color: colors.ink },
});
