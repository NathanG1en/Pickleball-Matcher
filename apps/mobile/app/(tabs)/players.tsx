import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { colors, spacing } from "@relly/design-tokens";
import { Card, PlayerAvatar, RellyText, Screen, TextField } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

export default function PlayersTabScreen() {
  const { api } = useAuth();
  const [query, setQuery] = useState("");

  const playersQuery = useQuery({
    queryKey: ["players-discover", query.trim()],
    queryFn: () => api.players.discover(query.trim()),
  });

  const players = playersQuery.data?.players ?? [];

  return (
    <Screen>
      <RellyText variant="display" style={styles.title}>
        FIND PLAYERS
      </RellyText>

      <TextField
        label="Search by name or @username"
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        placeholder="e.g. rally_champ"
      />

      <Card style={styles.listCard}>
        {players.length === 0 ? (
          <RellyText variant="body" style={styles.meta}>
            No matching public players.
          </RellyText>
        ) : (
          players.map((player, idx) => (
            <View
              key={player.id}
              style={[styles.row, idx > 0 && styles.rowBorder]}
            >
              <PlayerAvatar name={player.name} color={player.avatarColor} size={36} />
              <View style={styles.flex}>
                <RellyText variant="bold" style={styles.name}>
                  {player.name}
                </RellyText>
                <RellyText variant="body" style={styles.meta}>
                  @{player.username}
                </RellyText>
              </View>
              <View style={styles.duprPill}>
                <RellyText variant="mono" style={styles.dupr}>
                  {player.dupr}
                </RellyText>
              </View>
            </View>
          ))
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 34, lineHeight: 36, color: colors.ink },
  listCard: { paddingVertical: spacing.xs },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    gap: spacing.sm,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  flex: { flex: 1 },
  name: { fontSize: 15, color: colors.ink },
  meta: { fontSize: 12, color: colors.mutedStrong },
  duprPill: {
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  dupr: { fontSize: 14, color: colors.ink },
});
