import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { ApiClientError } from "@relly/api-client";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { Button, RellyText, Screen, XIcon } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { hardShadow } from "@/lib/hard-shadow";

/**
 * 1:1 match of `apps/web/src/app/g/[groupId]/join/join-group-client.tsx`:
 * - Already a member/organizer: role badge, status copy, `Go to Group Dashboard →`, `Back to Home`
 * - Signed in, not a member: `Group Invitation`, `Join {name}`, player count & privacy,
 *   `Welcome back, {name}!`, lime `Join Group Now`
 * - Signed out: `Group Invitation`, `Join {name}`, `Sign in` + `Create account` with `next` return path
 */
export default function JoinGroupScreen() {
  const { groupId, next } = useLocalSearchParams<{ groupId: string; next?: string }>();
  const router = useRouter();
  const { api, account } = useAuth();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const safeNext =
    typeof next === "string" &&
    next.startsWith(`/g/${groupId}/`) &&
    !next.includes("//") &&
    !next.includes("\\")
      ? next
      : null;
  const destination = safeNext ?? `/g/${groupId}`;
  const joinPath = safeNext
    ? `/g/${groupId}/join?next=${encodeURIComponent(safeNext)}`
    : `/g/${groupId}/join`;

  const inviteQuery = useQuery({
    queryKey: ["group-invite", groupId, account?.id ?? "anon"],
    queryFn: () => api.groups.invite(groupId),
    enabled: Boolean(groupId),
  });

  const joinMutation = useMutation({
    mutationFn: () => api.groups.acceptInvite(groupId),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ["groups"] });
      void queryClient.invalidateQueries({ queryKey: ["groups-discover"] });
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      void queryClient.invalidateQueries({ queryKey: ["group-invite", groupId] });
      router.replace(destination as never);
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Could not join group.");
    },
  });

  const data = inviteQuery.data;

  function renderCard(badge: string, children: React.ReactNode) {
    return (
      <View style={styles.card}>
        <Pressable
          onPress={() => router.replace(account ? "/(tabs)" : "/(auth)/welcome")}
          accessibilityRole="button"
          accessibilityLabel="Return home"
          style={styles.closeWrap}
        >
          {({ pressed }) => (
            <View
              style={[
                styles.closeBtn,
                {
                  boxShadow: pressed ? hardShadow(1) : hardShadow(2),
                  transform: pressed
                    ? [{ translateX: 1 }, { translateY: 1 }]
                    : [{ translateX: 0 }, { translateY: 0 }],
                },
              ]}
            >
              <XIcon size={16} color={colors.ink} />
            </View>
          )}
        </Pressable>
        <View style={styles.badge}>
          <RellyText variant="bold" style={styles.badgeText}>
            {badge}
          </RellyText>
        </View>
        {children}
      </View>
    );
  }

  return (
    <Screen scroll={false}>
      <View style={styles.centerContent}>
      {inviteQuery.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.ink} />
        </View>
      ) : inviteQuery.isError || !data ? (
        renderCard(
          "Group Invitation",
          <>
            <RellyText variant="display" style={styles.title}>
              Group not found
            </RellyText>
            <RellyText variant="bold" style={styles.body}>
              {inviteQuery.error instanceof ApiClientError
                ? inviteQuery.error.message
                : "This invite link may no longer be valid."}
            </RellyText>
            <Button
              label="Back to Home"
              variant="secondary"
              size="lg"
              onPress={() => router.replace(account ? "/(tabs)" : "/(auth)/welcome")}
            />
          </>,
        )
      ) : data.role !== null ? (
        renderCard(
          data.role === "organizer" ? "Group Organizer" : "Already a Member",
          <>
            <View style={styles.textBlock}>
              <RellyText variant="display" style={styles.title}>
                {data.group.name}
              </RellyText>
              <RellyText variant="bold" style={styles.body}>
                {data.account
                  ? `You are already a member as @${data.account.username} (${data.account.name}).`
                  : "You are already a member of this group."}
              </RellyText>
            </View>

            <View style={styles.actions}>
              <Button
                label={safeNext ? "Continue →" : "Go to Group Dashboard →"}
                size="lg"
                onPress={() => router.replace(destination as never)}
              />
              <Pressable
                onPress={() => router.replace("/(tabs)")}
                accessibilityRole="link"
                style={styles.linkBtn}
              >
                <RellyText variant="bold" style={styles.linkText}>
                  Back to Home
                </RellyText>
              </Pressable>
            </View>
          </>,
        )
      ) : data.account ? (
        renderCard(
          "Group Invitation",
          <>
            <View style={styles.textBlock}>
              <RellyText variant="display" style={styles.title}>
                Join {data.group.name}
              </RellyText>
              <RellyText variant="bold" style={styles.subMeta}>
                {data.group.playerCount} active {data.group.playerCount === 1 ? "player" : "players"} •{" "}
                {data.group.isPublic ? "Public Group" : "Private Group"}
              </RellyText>
            </View>

            <RellyText variant="bold" style={styles.welcomeCopy}>
              Welcome back, {data.account.name}!
            </RellyText>

            {error ? (
              <View style={styles.alert}>
                <RellyText variant="extrabold" style={styles.alertText}>
                  {error}
                </RellyText>
              </View>
            ) : null}

            <View style={styles.actions}>
              <Button
                label={joinMutation.isPending ? "Joining Group…" : "Join Group Now"}
                size="lg"
                loading={joinMutation.isPending}
                onPress={() => {
                  setError(null);
                  joinMutation.mutate();
                }}
              />
            </View>
          </>,
        )
      ) : (
        renderCard(
          "Group Invitation",
          <>
            <View style={styles.textBlock}>
              <RellyText variant="display" style={styles.title}>
                Join {data.group.name}
              </RellyText>
              <RellyText variant="bold" style={styles.subMeta}>
                {data.group.playerCount} {data.group.playerCount === 1 ? "player" : "players"} •{" "}
                {data.group.isPublic ? "Public Group" : "Private Group"}
              </RellyText>
            </View>

            <RellyText variant="bold" style={styles.body}>
              Sign in or create an account to join.
            </RellyText>

            <View style={styles.actions}>
              <Button
                label="Sign in"
                size="lg"
                onPress={() =>
                  router.push({ pathname: "/(auth)/login", params: { next: joinPath } })
                }
              />
              <Button
                label="Create account"
                variant="secondary"
                size="lg"
                onPress={() =>
                  router.push({ pathname: "/(auth)/signup", params: { next: joinPath } })
                }
              />
            </View>

            <RellyText variant="body" style={styles.footnote}>
              Player accounts keep track of ratings, matches, and your training progress.
            </RellyText>
          </>,
        )
      )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centerContent: {
    flex: 1,
    justifyContent: "center",
  },
  center: {
    paddingVertical: spacing.xxl,
    alignItems: "center",
  },
  card: {
    position: "relative",
    backgroundColor: colors.surface,
    borderWidth: borders.heavy,
    borderColor: colors.ink,
    borderRadius: 24,
    padding: 24,
    alignItems: "center",
    gap: 18,
  },
  closeWrap: {
    position: "absolute",
    top: 14,
    right: 14,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.pill,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: radii.pill,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
  },
  badgeText: {
    fontSize: 12,
    color: colors.ink,
  },
  textBlock: {
    alignItems: "center",
    gap: 6,
  },
  title: {
    fontSize: 30,
    lineHeight: 33,
    color: colors.ink,
    textAlign: "center",
  },
  subMeta: {
    fontSize: 12,
    color: colors.mutedStrong,
    textAlign: "center",
  },
  welcomeCopy: {
    fontSize: 16,
    color: colors.ink,
    textAlign: "center",
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.mutedStrong,
    textAlign: "center",
  },
  alert: {
    width: "100%",
    backgroundColor: colors.danger,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    padding: 12,
  },
  alertText: {
    fontSize: 13,
    color: colors.ink,
    textAlign: "center",
  },
  actions: {
    width: "100%",
    gap: 10,
  },
  linkBtn: {
    paddingVertical: 6,
    alignItems: "center",
  },
  linkText: {
    fontSize: 14,
    color: colors.mutedStrong,
    textDecorationLine: "underline",
  },
  footnote: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.mutedStrong,
    textAlign: "center",
  },
});
