import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";

import { colors, spacing } from "@relly/design-tokens";
import { Button, Card, Screen } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

export default function ProfileScreen() {
  const { account, api, signOut } = useAuth();
  const [deleting, setDeleting] = useState(false);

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
    fontWeight: "800",
    color: colors.ink,
  },
  card: {
    gap: spacing.md,
  },
  name: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.ink,
  },
  username: {
    fontSize: 15,
    fontWeight: "600",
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
    fontWeight: "800",
    color: colors.ink,
  },
  ratingValue: {
    fontSize: 24,
    fontWeight: "800",
    color: colors.ink,
  },
});
