import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { RellyText as Text } from "@/components/ui/relly-text";

import { colors, spacing } from "@relly/design-tokens";
import { Button, Card, Screen } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { registerForPushNotificationsAsync } from "@/lib/push-notifications";

export default function ProfileScreen() {
  const router = useRouter();
  const { account, api, signOut } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const [pushStatus, setPushStatus] = useState<string | null>(null);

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
      <Text style={styles.title}>Profile</Text>

      {account ? (
        <Card style={styles.card}>
          <Text style={styles.name}>{account.name}</Text>
          <Text style={styles.username}>@{account.username}</Text>
          <View style={styles.ratingBox}>
            <Text style={styles.ratingLabel}>DUPR</Text>
            <Text style={styles.ratingValue}>{account.dupr}</Text>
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
        {pushStatus ? <Text style={styles.username}>{pushStatus}</Text> : null}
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
  title: {
    fontSize: 28,
    fontFamily: "BarlowCondensed_800ExtraBold",
    color: colors.ink,
  },
  card: {
    gap: spacing.md,
  },
  name: {
    fontSize: 22,
    fontFamily: "PlusJakartaSans_800ExtraBold",
    color: colors.ink,
  },
  username: {
    fontSize: 15,
    fontFamily: "PlusJakartaSans_600SemiBold",
    color: colors.mutedStrong,
  },
  ratingBox: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.ink,
  },
  ratingLabel: {
    fontSize: 13,
    fontFamily: "PlusJakartaSans_800ExtraBold",
    color: colors.ink,
  },
  ratingValue: {
    fontSize: 24,
    fontFamily: "JetBrainsMono_700Bold",
    color: colors.ink,
  },
});
