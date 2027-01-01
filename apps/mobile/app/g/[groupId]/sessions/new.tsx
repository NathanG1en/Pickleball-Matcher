import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { RellyText as Text } from "@/components/ui/relly-text";

import { ApiClientError } from "@relly/api-client";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { BackButton, Button, Card, Screen, SegmentedTabs, TextField } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

type SessionMode = "structured" | "open_play";

export default function NewSessionScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const router = useRouter();
  const { api } = useAuth();
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<SessionMode>("structured");
  const [name, setName] = useState("");
  const [courtCount, setCourtCount] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const dashboardQuery = useQuery({
    queryKey: ["group", groupId],
    queryFn: () => api.groups.get(groupId),
    enabled: Boolean(groupId),
  });

  const roster = dashboardQuery.data?.roster ?? [];

  useEffect(() => {
    if (roster.length > 0 && selectedIds.length === 0) {
      setSelectedIds(roster.map((p) => p.id));
      setCourtCount(Math.max(1, Math.min(6, Math.floor(roster.length / 4))));
    }
  }, [roster, selectedIds.length]);

  const startMutation = useMutation({
    mutationFn: async () => {
      if (mode === "open_play") {
        const res = await api.openPlay.start(groupId, {
          name: name.trim() || undefined,
        });
        return (res.session as { id: string }).id;
      }
      const res = await api.sessions.start(groupId, {
        name: name.trim() || undefined,
        courtCount,
        playerIds: selectedIds,
      });
      return (res.session as { id: string }).id;
    },
    onSuccess: (sessionId) => {
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      void queryClient.invalidateQueries({ queryKey: ["groups"] });
      router.replace({
        pathname: "/g/[groupId]/sessions/[sessionId]",
        params: { groupId, sessionId },
      });
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Could not start session.");
    },
  });

  function togglePlayer(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  return (
    <Screen>
      <BackButton label="Group" />
      <Text style={styles.title}>Start Session</Text>

      <SegmentedTabs
        value={mode}
        onChange={setMode}
        options={[
          { value: "structured", label: "Structured" },
          { value: "open_play", label: "Open Play" },
        ]}
      />

      <Card style={styles.card}>
        <TextField
          label="Session name (optional)"
          value={name}
          onChangeText={setName}
          placeholder="Tuesday Night Courts"
        />

        {mode === "structured" ? (
          <>
            <View style={styles.section}>
              <Text style={styles.label}>Courts</Text>
              <View style={styles.courtRow}>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <Pressable
                    key={n}
                    onPress={() => setCourtCount(n)}
                    style={[styles.courtChip, courtCount === n && styles.courtChipActive]}
                  >
                    <Text
                      style={[
                        styles.courtChipText,
                        courtCount === n && styles.courtChipTextActive,
                      ]}
                    >
                      {n}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.label}>
                Players Present ({selectedIds.length}/{roster.length})
              </Text>
              <View style={styles.playerGrid}>
                {roster.map((player) => {
                  const active = selectedIds.includes(player.id);
                  return (
                    <Pressable
                      key={player.id}
                      onPress={() => togglePlayer(player.id)}
                      style={[styles.playerChip, active && styles.playerChipActive]}
                    >
                      <Text
                        style={[
                          styles.playerChipText,
                          active && styles.playerChipTextActive,
                        ]}
                      >
                        {player.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </>
        ) : (
          <Text style={styles.hint}>
            Log games freely as players rotate on and off courts.
          </Text>
        )}

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Button
          label={mode === "open_play" ? "Start Open Play" : "Start Session"}
          loading={startMutation.isPending}
          disabled={mode === "structured" && selectedIds.length < 2}
          onPress={() => {
            setError(null);
            startMutation.mutate();
          }}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 28, fontFamily: "BarlowCondensed_800ExtraBold", color: colors.ink },
  card: { gap: spacing.lg },
  section: { gap: spacing.sm },
  label: { fontSize: 13, fontFamily: "PlusJakartaSans_800ExtraBold", color: colors.ink },
  courtRow: { flexDirection: "row", gap: spacing.sm },
  courtChip: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  courtChipActive: { backgroundColor: colors.ink },
  courtChipText: { fontSize: 16, fontFamily: "PlusJakartaSans_800ExtraBold", color: colors.ink },
  courtChipTextActive: { color: colors.accent },
  playerGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  playerChip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  playerChipActive: { backgroundColor: colors.ink },
  playerChipText: { fontSize: 14, fontFamily: "PlusJakartaSans_700Bold", color: colors.ink },
  playerChipTextActive: { color: colors.white },
  hint: { fontSize: 14, fontFamily: "PlusJakartaSans_600SemiBold", color: colors.mutedStrong },
  error: { fontSize: 14, fontFamily: "PlusJakartaSans_700Bold", color: colors.dangerText },
});
