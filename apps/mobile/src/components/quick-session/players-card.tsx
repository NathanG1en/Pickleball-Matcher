import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";

import { MAX_QUICK_PLAYERS, quickCourtSummary } from "@relly/core/temporary/session";
import type { TemporaryGroupState } from "@relly/core/temporary/types";
import { borders, colors, radii, spacing, typography } from "@relly/design-tokens";
import { PressBox, RellyText } from "@/components/ui";
import { QuickSection } from "./section-card";

/** Who is playing, and a box for anyone who turns up late. */
export function QuickPlayersCard({
  session,
  onAdd,
}: {
  readonly session: TemporaryGroupState;
  readonly onAdd: (name: string) => string | null;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const isFull = session.players.length >= MAX_QUICK_PLAYERS;

  const add = () => {
    if (!name.trim()) return;
    const problem = onAdd(name);
    setError(problem);
    if (!problem) setName("");
  };

  return (
    <QuickSection title="Players" count={`${session.players.length} total`}>
      <View style={styles.players}>
        {session.players.map((player) => (
          <View key={player.id} style={styles.player}>
            <RellyText variant="bold" style={styles.playerName}>{player.name}</RellyText>
          </View>
        ))}
      </View>
      <View style={styles.addRow}>
        <TextInput
          value={name}
          onChangeText={(text) => {
            setName(text);
            setError(null);
          }}
          onSubmitEditing={add}
          submitBehavior="submit"
          returnKeyType="done"
          editable={!isFull}
          maxLength={60}
          autoCapitalize="words"
          autoCorrect={false}
          placeholder="Add a player…"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Add player name"
          style={styles.input}
        />
        <PressBox disabled={!name.trim() || isFull} onPress={add} style={styles.addButton}>
          <RellyText variant="bold" style={styles.addText}>Add Player</RellyText>
        </PressBox>
      </View>
      {error ? <RellyText variant="bold" accessibilityRole="alert" style={styles.error}>{error}</RellyText> : null}
      <RellyText variant="bold" style={styles.summary}>{quickCourtSummary(session)}</RellyText>
    </QuickSection>
  );
}

const styles = StyleSheet.create({
  players: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  player: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: colors.team1,
  },
  playerName: { fontSize: 14, lineHeight: 19, color: colors.ink },
  addRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: colors.white,
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  addButton: { minHeight: 44, paddingHorizontal: 14 },
  addText: { fontSize: 14, color: colors.ink },
  error: { fontSize: 12, lineHeight: 17, color: colors.dangerText },
  summary: { fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
});
