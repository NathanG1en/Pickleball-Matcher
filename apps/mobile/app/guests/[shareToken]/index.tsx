import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Share, StyleSheet, View } from "react-native";
import Svg, { Line, Polyline } from "react-native-svg";

import { ApiClientError } from "@relly/api-client";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import {
  BackButton,
  Button,
  ChevronRightIcon,
  LockIcon,
  RellyText,
  Screen,
  ShareIcon,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { hardShadow } from "@/lib/hard-shadow";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

/**
 * 1:1 match of `apps/web/src/app/guests/[shareToken]/page.tsx`:
 * Muted neutral guest profile with overall stats, locked chemistry/rating/activity previews,
 * shared groups, "Add to your group" card (for organizers), and "Claim this profile" card
 * (both signed-out and signed-in flows).
 */
export default function GuestProfileScreen() {
  const { shareToken, claim, fromGroup } = useLocalSearchParams<{
    shareToken: string;
    claim?: string;
    fromGroup?: string;
  }>();
  const router = useRouter();
  const { api, account } = useAuth();
  const queryClient = useQueryClient();

  const [selectedGroupId, setSelectedGroupId] = useState<string>("");
  const [addedGroupId, setAddedGroupId] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  const [confirmingClaim, setConfirmingClaim] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);

  useEffect(() => {
    if (claim === "1" && shareToken) {
      router.replace(`/guests/${encodeURIComponent(shareToken)}/claim` as never);
    }
  }, [claim, shareToken, router]);

  const profileQuery = useQuery({
    queryKey: ["guest-profile", shareToken, account?.id ?? "anon"],
    queryFn: () => api.guests.get(shareToken),
    enabled: Boolean(shareToken) && claim !== "1",
  });

  const data = profileQuery.data;
  const effectiveSelectedGroupId = selectedGroupId || data?.organizableGroups[0]?.id || "";

  const addToGroupMutation = useMutation({
    mutationFn: () => {
      if (!data || !effectiveSelectedGroupId) {
        throw new Error("Select a group.");
      }
      return api.groups.addPlayer(effectiveSelectedGroupId, {
        guestAccountId: data.guest.guestAccountId,
        shareToken: data.guest.shareToken,
      });
    },
    onSuccess: () => {
      setAddError(null);
      setAddedGroupId(effectiveSelectedGroupId);
      void queryClient.invalidateQueries({ queryKey: ["group", effectiveSelectedGroupId] });
      void queryClient.invalidateQueries({ queryKey: ["guest-profile", shareToken] });
    },
    onError: (err) => {
      setAddError(err instanceof ApiClientError ? err.message : "Could not add guest.");
    },
  });

  const claimMutation = useMutation({
    mutationFn: () => api.guests.claim(shareToken),
    onSuccess: () => {
      setClaimError(null);
      void queryClient.invalidateQueries({ queryKey: ["profile"] });
      void queryClient.invalidateQueries({ queryKey: ["groups"] });
      void queryClient.invalidateQueries({ queryKey: ["groups-discover"] });
      router.replace("/(tabs)/profile");
    },
    onError: (err) => {
      setClaimError(err instanceof ApiClientError ? err.message : "Could not claim profile.");
    },
  });

  const claimReturnPath = `/guests/${shareToken}/claim`;
  const canReturnToFromGroup = Boolean(
    fromGroup && data?.sharedGroups.some((g) => g.id === fromGroup),
  );

  return (
    <Screen>
      {account ? (
        <BackButton
          label={canReturnToFromGroup ? "Group" : "Back"}
          onPress={() => {
            if (canReturnToFromGroup && fromGroup) {
              router.push({ pathname: "/g/[groupId]", params: { groupId: fromGroup } });
            } else if (router.canGoBack()) {
              router.back();
            } else {
              router.replace("/(tabs)/players");
            }
          }}
        />
      ) : null}

      {profileQuery.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.ink} />
        </View>
      ) : profileQuery.isError || !data ? (
        <View style={styles.neutralCard}>
          <RellyText variant="display" style={styles.guestName}>
            Guest profile not found
          </RellyText>
          <RellyText variant="body" style={styles.meta}>
            {profileQuery.error instanceof ApiClientError
              ? profileQuery.error.message
              : "This guest profile may have already been claimed."}
          </RellyText>
        </View>
      ) : (
        <>
          {/* Header card */}
          <View style={styles.neutralCard}>
            <View style={styles.headerTopRow}>
              <View style={styles.avatarCircle}>
                <RellyText variant="display" style={styles.avatarText}>
                  {getInitials(data.guest.name)}
                </RellyText>
              </View>
              {data.canShare ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Share ${data.guest.name}'s guest profile`}
                  onPress={() =>
                    void Share.share({
                      message: `View ${data.guest.name}'s guest profile on Relly: https://relly.app/guests/${data.guest.shareToken}`,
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
                      <ShareIcon size={15} color={colors.ink} />
                      <RellyText variant="bold" style={styles.shareText}>
                        Share
                      </RellyText>
                    </View>
                  )}
                </Pressable>
              ) : null}
            </View>

            <View style={styles.nameBlock}>
              <RellyText variant="display" style={styles.guestName} numberOfLines={1}>
                {data.guest.name}
              </RellyText>
              <RellyText variant="bold" style={styles.meta}>
                {[
                  "Guest profile",
                  data.guest.gender === "male"
                    ? "Male"
                    : data.guest.gender === "female"
                      ? "Female"
                      : null,
                  data.guest.groupCount > 0
                    ? `${data.guest.groupCount} ${data.guest.groupCount === 1 ? "group" : "groups"}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </RellyText>
            </View>

            <View style={styles.headerFooter}>
              <View style={styles.headerStatPair}>
                <RellyText variant="bold" style={styles.microLabel}>
                  SKILL TIER
                </RellyText>
                <RellyText variant="extrabold" style={styles.tierVal}>
                  {data.guest.skillTier}
                </RellyText>
              </View>
              <View style={styles.headerStatPair}>
                <RellyText variant="bold" style={styles.microLabel}>
                  RATING
                </RellyText>
                <View style={styles.ratingPill}>
                  <RellyText variant="mono" style={styles.ratingPillText}>
                    {data.guest.dupr}
                  </RellyText>
                </View>
              </View>
            </View>
          </View>

          {/* Overall Stats Card (matches OverallStatsCard neutral tone) */}
          <View style={styles.statsCard}>
            <View style={styles.statsTopRow}>
              <View style={styles.statCol}>
                <RellyText variant="display" style={styles.statNum}>
                  {data.stats.sessionCount}
                </RellyText>
                <RellyText variant="bold" style={styles.statCaption}>
                  Sessions
                </RellyText>
              </View>
              <View style={[styles.statCol, styles.statColBorder]}>
                <RellyText variant="display" style={styles.statNum}>
                  {data.stats.wins}
                </RellyText>
                <RellyText variant="bold" style={styles.statCaption}>
                  Wins
                </RellyText>
              </View>
              <View style={[styles.statCol, styles.statColBorder]}>
                <RellyText variant="display" style={styles.statNum}>
                  {data.stats.losses}
                </RellyText>
                <RellyText variant="bold" style={styles.statCaption}>
                  Losses
                </RellyText>
              </View>
            </View>
            <View style={styles.winRateBarRow}>
              <RellyText variant="mono" style={styles.winRateLabel}>
                {data.stats.winRatePercent}% WIN RATE
              </RellyText>
              <View style={styles.winRateTrack}>
                {data.stats.winRatePercent > 0 ? (
                  <View
                    style={[styles.winRateFill, { width: `${data.stats.winRatePercent}%` }]}
                  />
                ) : null}
              </View>
            </View>
          </View>

          {/* Locked Partner Chemistry Spotlight */}
          <View style={styles.lockedCard}>
            <View style={styles.lockedBgPreview}>
              <RellyText variant="extrabold" style={styles.fadedText}>
                Chemistry Spotlight
              </RellyText>
              <RellyText variant="display" style={styles.fadedDisplay}>
                BEST PARTNER · +14%
              </RellyText>
            </View>
            <View style={styles.lockedOverlay}>
              <View style={styles.lockTitleRow}>
                <LockIcon size={15} color={colors.ink} />
                <RellyText variant="extrabold" style={styles.lockTitle}>
                  Partner Chemistry
                </RellyText>
              </View>
              <RellyText variant="bold" style={styles.lockSub}>
                Link this guest to an account to unlock Partner Chemistry.
              </RellyText>
            </View>
          </View>

          {/* Shared Groups */}
          <View style={styles.neutralCard}>
            <RellyText variant="extrabold" style={styles.sectionSubHeading}>
              SHARED GROUPS
            </RellyText>
            {data.sharedGroups.length === 0 ? (
              <RellyText variant="bold" style={styles.smallMeta}>
                {data.viewerUsername
                  ? "You don't share any active groups with this guest yet."
                  : "Sign in to see groups you share with this guest."}
              </RellyText>
            ) : (
              <View style={styles.groupList}>
                {data.sharedGroups.map((group) => (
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
                          styles.sharedGroupRow,
                          {
                            boxShadow: pressed ? hardShadow(1) : hardShadow(2),
                            transform: pressed
                              ? [{ translateX: 1 }, { translateY: 1 }]
                              : [{ translateX: 0 }, { translateY: 0 }],
                          },
                        ]}
                      >
                        <RellyText variant="extrabold" style={styles.rowName} numberOfLines={1}>
                          {group.name}
                        </RellyText>
                        <ChevronRightIcon size={16} color={colors.ink} />
                      </View>
                    )}
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          {/* Add to your group (for organizers who have groups without this guest) */}
          {data.organizableGroups.length > 0 ? (
            <View style={styles.neutralCard}>
              <View style={styles.claimHeader}>
                <RellyText variant="extrabold" style={styles.cardHeading}>
                  Add to your group
                </RellyText>
                <RellyText variant="bold" style={styles.smallMeta}>
                  Sync {data.guest.name}&apos;s rating into another group you organize.
                </RellyText>
              </View>

              {addedGroupId ? (
                <View style={styles.addedRow}>
                  <RellyText variant="extrabold" style={styles.addedText}>
                    Added {data.guest.name} to your roster.
                  </RellyText>
                  <Button
                    label="Open Group →"
                    variant="secondary"
                    size="sm"
                    onPress={() =>
                      router.push({ pathname: "/g/[groupId]", params: { groupId: addedGroupId } })
                    }
                  />
                </View>
              ) : (
                <View style={styles.groupList}>
                  {data.organizableGroups.map((g) => {
                    const selected = effectiveSelectedGroupId === g.id;
                    return (
                      <Pressable
                        key={g.id}
                        accessibilityRole="radio"
                        onPress={() => setSelectedGroupId(g.id)}
                      >
                        <View
                          style={[
                            styles.groupPickRow,
                            selected && styles.groupPickRowSelected,
                          ]}
                        >
                          <RellyText variant="bold" style={styles.rowName}>
                            {g.name}
                          </RellyText>
                        </View>
                      </Pressable>
                    );
                  })}
                  <Button
                    label={addToGroupMutation.isPending ? "Adding…" : "Add to Group"}
                    variant="dark"
                    loading={addToGroupMutation.isPending}
                    onPress={() => addToGroupMutation.mutate()}
                  />
                </View>
              )}

              {addError ? (
                <View style={styles.errorBox}>
                  <RellyText variant="bold" style={styles.errorText}>
                    {addError}
                  </RellyText>
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Claim this profile */}
          <View style={styles.neutralCard}>
            <View style={styles.claimHeader}>
              <RellyText variant="extrabold" style={styles.sectionSubHeading}>
                CLAIM THIS PROFILE
              </RellyText>
              <RellyText variant="bold" style={styles.smallMeta}>
                {data.viewerUsername
                  ? `Merge ${data.guest.name}'s games and group memberships into @${data.viewerUsername}.`
                  : `Sign in or create an account to claim ${data.guest.name}'s profile.`}
              </RellyText>
            </View>

            {!data.viewerUsername ? (
              <View style={styles.claimActions}>
                <Button
                  label="Create Account & Claim"
                  variant="dark"
                  onPress={() =>
                    router.push({
                      pathname: "/(auth)/signup",
                      params: { next: claimReturnPath },
                    })
                  }
                />
                <Button
                  label="Already have an account? Sign in to claim"
                  variant="secondary"
                  size="sm"
                  onPress={() =>
                    router.push({
                      pathname: "/(auth)/login",
                      params: { next: claimReturnPath },
                    })
                  }
                />
              </View>
            ) : confirmingClaim ? (
              <View style={styles.confirmRow}>
                <View style={styles.flex}>
                  <Button
                    label={claimMutation.isPending ? "Claiming…" : "Confirm Claim"}
                    variant="dark"
                    loading={claimMutation.isPending}
                    onPress={() => claimMutation.mutate()}
                  />
                </View>
                <Button
                  label="Cancel"
                  variant="secondary"
                  disabled={claimMutation.isPending}
                  onPress={() => {
                    setConfirmingClaim(false);
                    setClaimError(null);
                  }}
                />
              </View>
            ) : (
              <Button
                label="Claim Profile"
                variant="dark"
                onPress={() => setConfirmingClaim(true)}
              />
            )}

            {claimError ? (
              <View style={styles.errorBox}>
                <RellyText variant="bold" style={styles.errorText}>
                  {claimError}
                </RellyText>
              </View>
            ) : null}
          </View>

          {/* Locked Rating Trend */}
          <View style={styles.lockedCard}>
            <View style={styles.lockedBgPreview}>
              <RellyText variant="extrabold" style={styles.fadedText}>
                Rating Trend
              </RellyText>
              <Svg width="100%" height={76} viewBox="0 0 360 110">
                <Line x1={0} y1={25} x2={360} y2={25} stroke={colors.divider} strokeWidth={1} />
                <Line x1={0} y1={60} x2={360} y2={60} stroke={colors.divider} strokeWidth={1} />
                <Line x1={0} y1={95} x2={360} y2={95} stroke={colors.divider} strokeWidth={1} />
                <Polyline
                  points="10,85 75,72 140,76 205,54 270,42 345,28"
                  fill="none"
                  stroke={colors.muted}
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </View>
            <View style={styles.lockedOverlay}>
              <View style={styles.lockTitleRow}>
                <LockIcon size={15} color={colors.ink} />
                <RellyText variant="extrabold" style={styles.lockTitle}>
                  Rating History
                </RellyText>
              </View>
              <RellyText variant="bold" style={styles.lockSub}>
                Match-by-match rating charts unlock when linked to a registered account.
              </RellyText>
            </View>
          </View>

          {/* Locked Recent Activity */}
          <View style={styles.lockedCard}>
            <View style={styles.lockedBgPreview}>
              <RellyText variant="extrabold" style={styles.fadedText}>
                Recent Activity
              </RellyText>
              <View style={styles.skeletonBar} />
              <View style={styles.skeletonBar} />
            </View>
            <View style={styles.lockedOverlay}>
              <View style={styles.lockTitleRow}>
                <LockIcon size={15} color={colors.ink} />
                <RellyText variant="extrabold" style={styles.lockTitle}>
                  Past Sessions
                </RellyText>
              </View>
              <RellyText variant="bold" style={styles.lockSub}>
                Link to an account to unlock past sessions and recaps.
              </RellyText>
            </View>
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { paddingVertical: spacing.xxl, alignItems: "center" },
  flex: { flex: 1 },
  neutralCard: {
    backgroundColor: colors.surfaceSubtle,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 18,
    padding: 18,
    gap: 12,
  },
  headerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  avatarCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.disabledBg,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 22, color: colors.ink },
  shareBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  shareText: { fontSize: 14, color: colors.ink },
  nameBlock: { gap: 4 },
  guestName: { fontSize: 32, lineHeight: 34, color: colors.ink },
  meta: { fontSize: 14, color: colors.mutedStrong },
  smallMeta: { fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
  headerFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 12,
    paddingTop: 12,
    borderTopWidth: borders.default,
    borderTopColor: colors.divider,
  },
  headerStatPair: { flexDirection: "row", alignItems: "center", gap: 8 },
  microLabel: { fontSize: 11, letterSpacing: 0.4, color: colors.mutedStrong },
  tierVal: { fontSize: 15, color: colors.ink },
  ratingPill: {
    borderRadius: radii.pill,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.disabledBg,
    paddingHorizontal: 12,
    paddingVertical: 2,
  },
  ratingPillText: { fontSize: 14, color: colors.ink },
  cardHeading: { fontSize: 15, color: colors.ink },
  sectionSubHeading: { fontSize: 14, letterSpacing: 0.4, color: colors.ink },
  statsCard: {
    backgroundColor: colors.surfaceSubtle,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 18,
    overflow: "hidden",
  },
  statsTopRow: {
    flexDirection: "row",
  },
  statCol: {
    flex: 1,
    paddingVertical: 16,
    alignItems: "center",
    gap: 2,
  },
  statColBorder: {
    borderLeftWidth: 1,
    borderLeftColor: colors.divider,
  },
  statNum: { fontSize: 28, lineHeight: 30, color: colors.ink },
  statCaption: { fontSize: 12, color: colors.mutedStrong },
  winRateBarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  winRateLabel: { fontSize: 11, color: colors.ink },
  winRateTrack: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    overflow: "hidden",
  },
  winRateFill: { height: "100%", backgroundColor: colors.ink },
  lockedCard: {
    position: "relative",
    backgroundColor: colors.surfaceSubtle,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 18,
    padding: 18,
    minHeight: 118,
    overflow: "hidden",
    justifyContent: "center",
  },
  lockedBgPreview: {
    opacity: 0.22,
    gap: 8,
  },
  fadedText: { fontSize: 13, color: colors.mutedStrong },
  fadedDisplay: { fontSize: 24, color: colors.mutedStrong },
  skeletonBar: {
    height: 22,
    borderRadius: 8,
    backgroundColor: colors.disabledBg,
  },
  lockedOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(250, 248, 243, 0.78)",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    gap: 4,
  },
  lockTitleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  lockTitle: { fontSize: 14, color: colors.ink },
  lockSub: { fontSize: 12, color: colors.mutedStrong, textAlign: "center" },
  groupList: { gap: 8 },
  sharedGroupRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rowName: { flex: 1, fontSize: 14, color: colors.ink },
  groupPickRow: {
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  groupPickRowSelected: {
    backgroundColor: colors.accentSoft,
  },
  addedRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderRadius: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.disabledBg,
    padding: 12,
  },
  addedText: { fontSize: 12, color: colors.ink },
  claimHeader: { gap: 4 },
  claimActions: { gap: 8 },
  confirmRow: { flexDirection: "row", gap: 8 },
  errorBox: {
    borderRadius: 12,
    borderWidth: borders.default,
    borderColor: colors.dangerText,
    backgroundColor: colors.white,
    padding: 10,
  },
  errorText: { fontSize: 12, color: colors.dangerText },
});
