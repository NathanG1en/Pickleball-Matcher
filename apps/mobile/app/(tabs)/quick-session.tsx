import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { RellyText as Text } from "@/components/ui/relly-text";

import { generateRound, type MatchmakingPlayer } from "@relly/core";
import { colors, spacing } from "@relly/design-tokens";
import { Button, Card, Screen, TextField } from "@/components/ui";

/**
 * Offline-first Quick Session powered directly by `@relly/core` matchmaking
 * (works with zero cell service at the courts).
 */
export default function QuickSessionScreen() {
  const [nameInput, setNameInput] = useState("");
  const [players, setPlayers] = useState<string[]>([
    "Player 1",
    "Player 2",
    "Player 3",
    "Player 4",
  ]);
  const [seed, setSeed] = useState(1);

  const round = useMemo(() => {
    if (players.length < 4) return null;
    const matchmakingPlayers: MatchmakingPlayer[] = players.map((name, idx) => ({
      id: `tmp_${idx}`,
      name,
      rating: 1000,
      gamesPlayed: 0,
      eligibleRounds: 0,
      satPreviousRound: false,
    }));
    const courtCount = Math.max(1, Math.floor(players.length / 4));
    const result = generateRound({
      players: matchmakingPlayers,
      courts: courtCount,
      pairHistory: [],
      seed,
    });
    return result.ok ? result.value : null;
  }, [players, seed]);

  function addPlayer() {
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    setPlayers((prev) => [...prev, trimmed]);
    setNameInput("");
  }

  return (
    <Screen>
      <Text style={styles.title}>Quick Play (Offline)</Text>

      <Card style={styles.card}>
        <TextField
          label="Add player"
          value={nameInput}
          onChangeText={setNameInput}
          placeholder="Player name"
          onSubmitEditing={addPlayer}
        />
        <View style={styles.row}>
          <Button
            label="Add Player"
            variant="secondary"
            size="sm"
            onPress={addPlayer}
            disabled={!nameInput.trim()}
            style={styles.flex}
          />
          <Button
            label="Shuffle Courts"
            variant="primary"
            size="sm"
            onPress={() => setSeed((s) => s + 1)}
            disabled={players.length < 4}
            style={styles.flex}
          />
        </View>
      </Card>

      {round?.courts.map((court) => (
        <Card key={court.courtNumber} style={styles.card}>
          <Text style={styles.courtTitle}>Court {court.courtNumber}</Text>
          <Text style={styles.matchup}>
            {court.team1.map((id) => players[Number(id.replace("tmp_", ""))]).join(" & ")}
            {"  vs  "}
            {court.team2.map((id) => players[Number(id.replace("tmp_", ""))]).join(" & ")}
          </Text>
        </Card>
      ))}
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
  row: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  flex: {
    flex: 1,
  },
  courtTitle: {
    fontSize: 16,
    fontFamily: "PlusJakartaSans_800ExtraBold",
    color: colors.ink,
  },
  matchup: {
    fontSize: 16,
    fontFamily: "PlusJakartaSans_700Bold",
    color: colors.ink,
  },
});
