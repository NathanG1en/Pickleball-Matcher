import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useRef, type ComponentRef } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Defs, Pattern, Rect } from "react-native-svg";

import type { GroupSummary } from "@relly/api-client";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import {
  BoltIcon,
  Card,
  ChevronRightIcon,
  GroupsIcon,
  MobileScrollHeader,
  PlayersIcon,
  RellyMascot,
  RellyText,
  useScrollHeader,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

function liveSessionLabel(live: NonNullable<GroupSummary["activeSession"]>): string {
  if (live.type === "open_play") return "Open play running";
  return live.currentRoundNumber > 0
    ? `Round ${live.currentRoundNumber} in play`
    : "Lineup being set";
}

/**
 * 1:1 port of `apps/web/src/app/(home)/page.tsx` (signed-in mobile PWA view):
 * 1. Contextual MobileScrollHeader (appears once the hero scrolls past)
 * 2. Grouped `LIVE NOW (N)` banner (if any group has an active session)
 * 3. Centered Hero Card (large Relly mascot + prompt + `Playing as @username` + lime `View Profile →`)
 * 4. `Your groups` cream card with white rows & yellow `Open →` pills
 * 5. 3 Main Action Cards (`FIND GROUPS`, `FIND PLAYERS`, `CREATE A GROUP`)
 */
export default function HomeScreen() {
  const { api, account } = useAuth();
  const router = useRouter();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollHeader = useScrollHeader();

  const groupsQuery = useQuery({
    queryKey: ["groups"],
    queryFn: () => api.groups.list(),
  });

  const groups = groupsQuery.data?.groups ?? [];
  const liveGroups = groups.filter((g) => g.activeSession !== null);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs>
            <Pattern id="homeCanvasDots" width="20" height="20" patternUnits="userSpaceOnUse">
              <Circle cx="2" cy="2" r="1" fill="#000000" fillOpacity={0.07} />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#homeCanvasDots)" />
        </Svg>
      </View>

      <MobileScrollHeader
        visible={scrollHeader.visible}
        align="left"
        isWordmark
        leading={<RellyMascot pose="peek" size="xs" hideExclamation playbackMode="hover" />}
        title="relly"
        onTapTitle={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
      />

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        scrollEventThrottle={16}
        onScroll={scrollHeader.onScroll}
        refreshControl={
          <RefreshControl
            refreshing={groupsQuery.isRefetching}
            onRefresh={() => void groupsQuery.refetch()}
          />
        }
      >
        {/* Measured together: the banner loads late and pushes the hero down without resizing it. */}
        <View style={styles.pageHeader} onLayout={scrollHeader.onHeaderLayout}>
          {/* 1. LIVE NOW grouped banner */}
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

          {/* 2. Centered Relly Hero Card with compact account status footer */}
          <View style={styles.heroCard}>
            <View style={styles.heroCenter}>
              <RellyMascot pose="wave" size="lg" idleLoopSegment={[45, 96]} />
              <RellyText variant="bold" style={styles.heroPrompt}>
                Fair rounds. Fresh partners.
              </RellyText>
            </View>

            {account ? (
              <View style={styles.accountFooter}>
                <View style={styles.accountIdentity}>
                  <View style={styles.initialCircle}>
                    <RellyText variant="display" style={styles.initialLetter}>
                      {account.username.charAt(0).toUpperCase()}
                    </RellyText>
                  </View>
                  <View style={styles.flex}>
                    <RellyText variant="bold" style={styles.playingAsLabel}>
                      Playing as
                    </RellyText>
                    <RellyText variant="bold" style={styles.usernameText} numberOfLines={1}>
                      @{account.username}
                    </RellyText>
                  </View>
                </View>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push("/(tabs)/profile")}
                >
                  {({ pressed }) => (
                    <View
                      style={[
                        styles.viewProfileBtn,
                        {
                          boxShadow: pressed ? "1px 1px 0px #000000" : "2.5px 2.5px 0px #000000",
                          transform: pressed
                            ? [{ translateX: 1.5 }, { translateY: 1.5 }]
                            : [{ translateX: 0 }, { translateY: 0 }],
                        },
                      ]}
                    >
                      <RellyText variant="bold" style={styles.viewProfileText}>
                        View Profile →
                      </RellyText>
                    </View>
                  )}
                </Pressable>
              </View>
            ) : null}
          </View>
        </View>

        {/* 3. Your Groups Card */}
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
                >
                  {({ pressed }) => (
                    <View
                      style={[
                        styles.groupRow,
                        {
                          boxShadow: pressed ? "1px 1px 0px #000000" : "2px 2px 0px #000000",
                          transform: pressed
                            ? [{ translateX: 1.5 }, { translateY: 1.5 }]
                            : [{ translateX: 0 }, { translateY: 0 }],
                        },
                      ]}
                    >
                      <RellyText variant="display" style={styles.groupName} numberOfLines={2}>
                        {group.name}
                      </RellyText>
                      <View style={styles.openPill}>
                        <RellyText variant="bold" style={styles.openPillText}>
                          Open →
                        </RellyText>
                      </View>
                    </View>
                  )}
                </Pressable>
              ))}
            </View>
          </Card>
        ) : null}

        {/* 4. Main 3 Action Cards (Find Groups, Find Players, Create A Group) */}
        <View style={styles.actionStack}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/(tabs)/groups")}
          >
            {({ pressed }) => (
              <View
                style={[
                  styles.actionCard,
                  {
                    boxShadow: pressed ? "1px 1px 0px #000000" : "3px 3px 0px #000000",
                    transform: pressed
                      ? [{ translateX: 1.5 }, { translateY: 1.5 }]
                      : [{ translateX: 0 }, { translateY: 0 }],
                  },
                ]}
              >
                <View style={styles.actionTopRow}>
                  <View style={styles.actionTitleRow}>
                    <View style={[styles.actionIconBox, { backgroundColor: colors.warning }]}>
                      <GroupsIcon size={20} color={colors.ink} strokeWidth={2.4} />
                    </View>
                    <RellyText variant="display" style={styles.actionTitle}>
                      FIND GROUPS
                    </RellyText>
                  </View>
                  <ChevronRightIcon size={20} color={colors.ink} />
                </View>
                <RellyText variant="body" style={styles.actionDesc}>
                  Discover recurring pickleball groups and join rosters.
                </RellyText>
              </View>
            )}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/(tabs)/players")}
          >
            {({ pressed }) => (
              <View
                style={[
                  styles.actionCard,
                  {
                    boxShadow: pressed ? "1px 1px 0px #000000" : "3px 3px 0px #000000",
                    transform: pressed
                      ? [{ translateX: 1.5 }, { translateY: 1.5 }]
                      : [{ translateX: 0 }, { translateY: 0 }],
                  },
                ]}
              >
                <View style={styles.actionTopRow}>
                  <View style={styles.actionTitleRow}>
                    <View style={[styles.actionIconBox, { backgroundColor: colors.accent }]}>
                      <PlayersIcon size={20} color={colors.ink} strokeWidth={2.4} />
                    </View>
                    <RellyText variant="display" style={styles.actionTitle}>
                      FIND PLAYERS
                    </RellyText>
                  </View>
                  <ChevronRightIcon size={20} color={colors.ink} />
                </View>
                <RellyText variant="body" style={styles.actionDesc}>
                  Search players by name or @username.
                </RellyText>
              </View>
            )}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/(tabs)/groups")}
          >
            {({ pressed }) => (
              <View
                style={[
                  styles.actionCard,
                  {
                    boxShadow: pressed ? "1px 1px 0px #000000" : "3px 3px 0px #000000",
                    transform: pressed
                      ? [{ translateX: 1.5 }, { translateY: 1.5 }]
                      : [{ translateX: 0 }, { translateY: 0 }],
                  },
                ]}
              >
                <View style={styles.actionTopRow}>
                  <View style={styles.actionTitleRow}>
                    <View style={[styles.actionIconBox, { backgroundColor: colors.sky }]}>
                      <BoltIcon size={20} color={colors.ink} strokeWidth={2.4} />
                    </View>
                    <RellyText variant="display" style={styles.actionTitle}>
                      CREATE A GROUP
                    </RellyText>
                  </View>
                  <ChevronRightIcon size={20} color={colors.ink} />
                </View>
                <RellyText variant="body" style={styles.actionDesc}>
                  Invite members and track your sessions.
                </RellyText>
              </View>
            )}
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  stickyBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    backgroundColor: colors.surface,
    borderBottomWidth: borders.default,
    borderBottomColor: colors.ink,
  },
  stickyInner: {
    height: 48,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  stickyWordmark: { fontSize: 22, color: colors.ink },
  content: { padding: spacing.lg, gap: 20, paddingBottom: spacing.xxl },
  pageHeader: { gap: 20 },
  liveCard: {
    borderRadius: radii.card,
    borderWidth: 1.5,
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
    borderWidth: 1,
    borderColor: colors.ink,
  },
  liveHeaderText: { fontSize: 11, letterSpacing: 0.8, color: colors.mutedStrong },
  liveRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: colors.white,
  },
  liveRowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  liveGroupName: { fontSize: 22, lineHeight: 24, color: colors.ink },
  liveSubtext: { fontSize: 12, color: colors.mutedStrong, marginTop: 2 },
  courtPill: {
    backgroundColor: colors.ink,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  courtPillText: { fontSize: 12, color: colors.accent },
  heroCard: {
    borderRadius: radii.sheet,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
    padding: 20,
    gap: 16,
  },
  heroCenter: {
    alignItems: "center",
    gap: 6,
  },
  heroPrompt: {
    fontSize: 14,
    color: colors.mutedStrong,
    textAlign: "center",
  },
  accountFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingTop: 4,
  },
  accountIdentity: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  initialCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  initialLetter: { fontSize: 16, color: colors.ink },
  playingAsLabel: { fontSize: 11, color: colors.mutedStrong, lineHeight: 13 },
  usernameText: { fontSize: 14, color: colors.ink, marginTop: 1 },
  viewProfileBtn: {
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  viewProfileText: { fontSize: 13, color: colors.ink },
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
  groupName: { flex: 1, fontSize: 20, lineHeight: 22, color: colors.ink },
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
  actionStack: { gap: 14 },
  actionCard: {
    backgroundColor: colors.surface,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.card,
    padding: 18,
    gap: 10,
  },
  actionTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  actionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  actionIconBox: {
    width: 40,
    height: 40,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  actionTitle: { fontSize: 24, lineHeight: 26, color: colors.ink },
  actionDesc: { fontSize: 12, lineHeight: 18, color: colors.mutedStrong },
});
