import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import { generateRound, type MatchmakingPlayer } from "@relly/core";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { Button, Card, RellyMascot, RellyText, Screen, TextField } from "@/components/ui";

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
      <View style={styles.heroRow}>
        <RellyMascot pose="hyped" size="sm" />
        <View style={styles.flex}>
          <RellyText variant="display" style={styles.title}>
            QUICK PLAY
          </RellyText>
          <RellyText variant="body" style={styles.meta}>
            Offline matchmaking — {players.length} players ready.
          </RellyText>
        </View>
      </View>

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
            label="+ Add Player"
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
        <Card key={court.courtNumber} style={styles.courtCard}>
          <View style={styles.courtBadge}>
            <RellyText variant="display" style={styles.courtBadgeText}>
              COURT {court.courtNumber}
            </RellyText>
          </View>
          <View style={[styles.teamBox, styles.team1Box]}>
            <RellyText variant="bold" style={styles.matchup}>
              {court.team1.map((id) => players[Number(id.replace("tmp_", ""))]).join(" & ")}
            </RellyText>
          </View>
          <View style={[styles.teamBox, styles.team2Box]}>
            <RellyText variant="bold" style={styles.matchup}>
              {court.team2.map((id) => players[Number(id.replace("tmp_", ""))]).join(" & ")}
            </RellyText>
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heroRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  title: { fontSize: 34, lineHeight: 36, color: colors.ink },
  meta: { fontSize: 13, color: colors.mutedStrong },
  card: { gap: spacing.md },
  row: { flexDirection: "row", gap: spacing.sm },
  flex: { flex: 1 },
  courtCard: { gap: spacing.xs },
  courtBadge: {
    alignSelf: "flex-start",
    backgroundColor: colors.ink,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginBottom: 4,
  },
  courtBadgeText: { fontSize: 15, color: colors.accent, letterSpacing: 0.6 },
  teamBox: {
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
  },
  team1Box: { backgroundColor: colors.team1 },
  team2Box: { backgroundColor: colors.team2 },
  matchup: { fontSize: 15, color: colors.ink },
});
