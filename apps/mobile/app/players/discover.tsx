import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { RellyText as Text } from "@/components/ui/relly-text";

import { colors, spacing } from "@relly/design-tokens";
import {
  BackButton,
  Card,
  PageHeader,
  Screen,
  TextField,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

export default function DiscoverPlayersScreen() {
  const router = useRouter();
  const { api } = useAuth();
  const [query, setQuery] = useState("");

  const playersQuery = useQuery({
    queryKey: ["players-discover", query.trim()],
    queryFn: () => api.players.discover(query.trim()),
  });

  const players = playersQuery.data?.players ?? [];

  return (
    <Screen
      scrollHeader={{
        title: "Find Players",
        onBack: () => router.back(),
        backLabel: "Back to profile",
      }}
    >
      <PageHeader>
        <BackButton label="Profile" />
        <Text style={styles.title}>Find Players</Text>
      </PageHeader>

      <TextField
        label="Search by name or username"
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        placeholder="Search Relly players"
      />

      <Card style={styles.listCard}>
        {players.length === 0 ? (
          <Text style={styles.meta}>No matching public players.</Text>
        ) : (
          players.map((player, idx) => (
            <View
              key={player.id}
              style={[styles.row, idx > 0 && styles.rowBorder]}
            >
              <View style={styles.flex}>
                <Text style={styles.name}>{player.name}</Text>
                <Text style={styles.meta}>@{player.username}</Text>
              </View>
              <Text style={styles.dupr}>{player.dupr}</Text>
            </View>
          ))
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 28, fontFamily: "BarlowCondensed_800ExtraBold", color: colors.ink },
  listCard: { paddingVertical: spacing.xs },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: spacing.sm,
    gap: spacing.md,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  flex: { flex: 1 },
  name: { fontSize: 16, fontFamily: "PlusJakartaSans_700Bold", color: colors.ink },
  meta: { fontSize: 13, fontFamily: "PlusJakartaSans_600SemiBold", color: colors.mutedStrong },
  dupr: { fontSize: 16, fontFamily: "JetBrainsMono_700Bold", color: colors.ink },
});
