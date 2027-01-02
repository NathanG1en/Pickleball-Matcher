import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, StyleSheet, Switch, View } from "react-native";

import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { Button, Card, PlayerAvatar, RellyText, Screen } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { registerForPushNotificationsAsync } from "@/lib/push-notifications";

export default function ProfileScreen() {
  const router = useRouter();
  const { account, api, signOut, refreshAccount } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const [pushStatus, setPushStatus] = useState<string | null>(null);

  const togglePrivacy = useMutation({
    mutationFn: (isPublic: boolean) => api.profile.update({ isPublic }),
    onSuccess: () => void refreshAccount(),
  });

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

  return (
    <Screen>
      <RellyText variant="display" style={styles.pageTitle}>
        PROFILE
      </RellyText>

      {account ? (
        <Card style={styles.heroCard}>
          <View style={styles.heroRow}>
            <PlayerAvatar
              name={account.name}
              color={account.avatarColor}
              size={60}
            />
            <View style={styles.flex}>
              <RellyText variant="display" style={styles.name}>
                {account.name.toUpperCase()}
              </RellyText>
              <RellyText variant="body" style={styles.username}>
                @{account.username}
              </RellyText>
            </View>
          </View>

          <View style={styles.ratingBox}>
            <View>
              <RellyText variant="extrabold" style={styles.ratingLabel}>
                DUPR RATING
              </RellyText>
              <RellyText variant="body" style={styles.ratingSub}>
                {account.ratedGamesPlayed} rated{" "}
                {account.ratedGamesPlayed === 1 ? "game" : "games"}
              </RellyText>
            </View>
            <RellyText variant="mono" style={styles.ratingValue}>
              {account.dupr}
            </RellyText>
          </View>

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
              disabled={togglePrivacy.isPending}
              onValueChange={(next) => togglePrivacy.mutate(next)}
              trackColor={{ false: colors.divider, true: colors.ink }}
              thumbColor={account.isPublic ? colors.accent : colors.white}
            />
          </View>
        </Card>
      ) : null}

      <Card style={styles.card}>
        <Button
          label="Find Players"
          variant="secondary"
          onPress={() => router.push("/players/discover")}
        />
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
        <Button label="Sign Out" variant="secondary" onPress={() => void signOut()} />
        <Button
          label="Delete Account"
          variant="danger"
          loading={deleting}
          onPress={confirmDeleteAccount}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pageTitle: { fontSize: 34, lineHeight: 36, color: colors.ink },
  heroCard: { gap: spacing.md },
  heroRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  flex: { flex: 1 },
  name: { fontSize: 28, lineHeight: 30, color: colors.ink },
  username: { fontSize: 13, color: colors.mutedStrong },
  ratingBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
  },
  ratingLabel: { fontSize: 11, letterSpacing: 0.7, color: colors.ink },
  ratingSub: { fontSize: 12, color: colors.ink, opacity: 0.75, marginTop: 2 },
  ratingValue: { fontSize: 30, color: colors.ink },
  privacyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  privacyTitle: { fontSize: 15, color: colors.ink },
  card: { gap: spacing.sm },
});
