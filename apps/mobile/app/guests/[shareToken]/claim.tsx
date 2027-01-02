import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { ApiClientError } from "@relly/api-client";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { Button, RellyText, Screen, XIcon } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { hardShadow } from "@/lib/hard-shadow";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

/**
 * 1:1 match of `apps/web/src/app/guests/[shareToken]/claim/claim-guest-client.tsx`:
 * Centered 3px-bordered card with guest initials, summary stats, and signed-in `Confirm Claim`
 * or signed-out `Create Account & Claim` / `Sign in to claim` flow.
 */
export default function ClaimGuestScreen() {
  const { shareToken } = useLocalSearchParams<{ shareToken: string }>();
  const router = useRouter();
  const { api, account } = useAuth();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const profileQuery = useQuery({
    queryKey: ["guest-profile", shareToken, account?.id ?? "anon"],
    queryFn: () => api.guests.get(shareToken),
    enabled: Boolean(shareToken),
  });

  const claimMutation = useMutation({
    mutationFn: () => api.guests.claim(shareToken),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ["profile"] });
      void queryClient.invalidateQueries({ queryKey: ["groups"] });
      void queryClient.invalidateQueries({ queryKey: ["groups-discover"] });
      router.replace("/(tabs)/profile");
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Could not claim profile.");
    },
  });

  const data = profileQuery.data;
  const claimPath = `/guests/${shareToken}/claim`;
  const goBackToGuest = () =>
    router.replace(`/guests/${encodeURIComponent(shareToken)}` as never);

  return (
    <Screen scroll={false}>
      <View style={styles.centerContent}>
      {profileQuery.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.ink} />
        </View>
      ) : profileQuery.isError || !data ? (
        <View style={styles.card}>
          <RellyText variant="display" style={styles.title}>
            Guest profile not found
          </RellyText>
          <RellyText variant="bold" style={styles.body}>
            {profileQuery.error instanceof ApiClientError
              ? profileQuery.error.message
              : "This guest profile may have already been claimed."}
          </RellyText>
          <Button
            label="Back to Home"
            variant="secondary"
            onPress={() => router.replace(account ? "/(tabs)" : "/(auth)/welcome")}
          />
        </View>
      ) : (
        <View style={styles.card}>
          <Pressable
            onPress={goBackToGuest}
            accessibilityRole="button"
            accessibilityLabel="Back to guest profile"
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

          <View style={styles.identityBlock}>
            <View style={styles.avatarCircle}>
              <RellyText variant="display" style={styles.avatarText}>
                {getInitials(data.guest.name)}
              </RellyText>
            </View>
            <RellyText variant="display" style={styles.title}>
              Claim {data.guest.name}
            </RellyText>
            <RellyText variant="bold" style={styles.summary}>
              {[
                `${data.guest.dupr} rating`,
                `${data.stats.wins + data.stats.losses} ${data.stats.wins + data.stats.losses === 1 ? "game" : "games"}`,
                ...(data.guest.groupCount > 0
                  ? [`${data.guest.groupCount} ${data.guest.groupCount === 1 ? "group" : "groups"}`]
                  : []),
              ].join(" · ")}
            </RellyText>
          </View>

          {data.viewerUsername ? (
            <>
              <RellyText variant="bold" style={styles.body}>
                Merge {data.guest.name}&apos;s games and groups into @{data.viewerUsername}?
              </RellyText>

              {error ? (
                <View style={styles.errorBox}>
                  <RellyText variant="bold" style={styles.errorText}>
                    {error}
                  </RellyText>
                </View>
              ) : null}

              <View style={styles.actions}>
                <Button
                  label={claimMutation.isPending ? "Claiming…" : "Confirm Claim"}
                  size="lg"
                  loading={claimMutation.isPending}
                  onPress={() => {
                    setError(null);
                    claimMutation.mutate();
                  }}
                />
                <Pressable onPress={goBackToGuest} accessibilityRole="link" style={styles.linkBtn}>
                  <RellyText variant="bold" style={styles.linkText}>
                    View guest profile
                  </RellyText>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <RellyText variant="bold" style={styles.body}>
                Sign in or create an account to claim {data.guest.name}&apos;s profile.
              </RellyText>

              <View style={styles.actions}>
                <Button
                  label="Create Account & Claim"
                  size="lg"
                  onPress={() =>
                    router.push({ pathname: "/(auth)/signup", params: { next: claimPath } })
                  }
                />
                <Button
                  label="Sign in to claim"
                  variant="secondary"
                  size="lg"
                  onPress={() =>
                    router.push({ pathname: "/(auth)/login", params: { next: claimPath } })
                  }
                />
                <Pressable onPress={goBackToGuest} accessibilityRole="link" style={styles.linkBtn}>
                  <RellyText variant="bold" style={styles.linkText}>
                    View guest profile
                  </RellyText>
                </Pressable>
              </View>
            </>
          )}
        </View>
      )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centerContent: { flex: 1, justifyContent: "center" },
  center: { paddingVertical: spacing.xxl, alignItems: "center" },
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
  closeWrap: { position: "absolute", top: 14, right: 14 },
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
  identityBlock: { alignItems: "center", gap: 8, paddingTop: 4 },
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
  title: { fontSize: 30, lineHeight: 33, color: colors.ink, textAlign: "center" },
  summary: { fontSize: 12, color: colors.mutedStrong, textAlign: "center" },
  body: { fontSize: 14, lineHeight: 20, color: colors.mutedStrong, textAlign: "center" },
  errorBox: {
    width: "100%",
    borderRadius: 12,
    borderWidth: borders.default,
    borderColor: colors.dangerText,
    backgroundColor: colors.white,
    padding: 10,
  },
  errorText: { fontSize: 12, color: colors.dangerText, textAlign: "center" },
  actions: { width: "100%", gap: 10 },
  linkBtn: { paddingVertical: 6, alignItems: "center" },
  linkText: { fontSize: 14, color: colors.mutedStrong, textDecorationLine: "underline" },
});
