import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { colors, spacing, tones } from "@relly/design-tokens";
import type { StayTogetherPair } from "@relly/core/matchmaking/types";
import { Card, PressBox, RellyText, SelectMenu } from "@/components/ui";

/** Picks pairs of friends who stay teammates all session. Without `onChange` it only lists them. */
export function StayTogetherEditor({
  players,
  pairs,
  eligibleIds,
  onChange,
  disabled = false,
  flat = false,
}: {
  readonly players: readonly { readonly id: string; readonly name: string }[];
  readonly pairs: readonly StayTogetherPair[];
  readonly eligibleIds: readonly string[];
  readonly onChange?: (pairs: readonly StayTogetherPair[]) => void;
  readonly disabled?: boolean;
  /** Inside a sheet, without its own card. */
  readonly flat?: boolean;
}) {
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const names = new Map(players.map((player) => [player.id, player.name]));
  const paired = new Set(pairs.flat());
  const options = players
    .filter((player) => eligibleIds.includes(player.id) && !paired.has(player.id))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((player) => ({ value: player.id, label: player.name }));
  const free = (id: string) => options.some((option) => option.value === id);
  const canAdd = !disabled && free(first) && free(second) && first !== second;
  const nameOf = (id: string) => names.get(id) ?? "Unavailable player";

  const body = (
    <>
      <View style={styles.heading}>
        <RellyText variant="display" style={flat ? styles.titleFlat : styles.title}>
          {flat ? "STAY TOGETHER" : "Stay Together"}
        </RellyText>
        <RellyText style={styles.optional}>(optional)</RellyText>
      </View>
      {onChange ? (
        <>
          <View style={styles.menus}>
            <View style={styles.flex}>
              <RellyText variant="extrabold" style={styles.menuLabel}>FIRST FRIEND</RellyText>
              <SelectMenu
                label="First friend"
                placeholder="Select player..."
                options={options}
                value={first}
                disabled={disabled}
                onChange={(value) => {
                  setFirst(value);
                  setSecond("");
                }}
              />
            </View>
            <View style={styles.flex}>
              <RellyText variant="extrabold" style={styles.menuLabel}>SECOND FRIEND</RellyText>
              <SelectMenu
                label="Second friend"
                placeholder="Select player..."
                options={options.filter((option) => option.value !== first)}
                value={second}
                disabled={disabled || !first}
                onChange={setSecond}
              />
            </View>
          </View>
          <PressBox
            disabled={!canAdd}
            offset={canAdd ? 2 : 0}
            onPress={() => {
              onChange([...pairs, [first, second]]);
              setFirst("");
              setSecond("");
            }}
            style={styles.addPair}
          >
            <RellyText variant="extrabold" style={styles.addPairText}>+ Add Pair</RellyText>
          </PressBox>
        </>
      ) : null}
      {pairs.length === 0 ? (
        <RellyText style={styles.empty}>No pairs selected. Players rotate normally.</RellyText>
      ) : (
        pairs.map(([a, b]) => (
          <View key={`${a}:${b}`} style={styles.pair}>
            <RellyText variant="bold" style={styles.pairText}>{nameOf(a)} & {nameOf(b)}</RellyText>
            {onChange ? (
              <PressBox
                offset={0}
                disabled={disabled}
                accessibilityLabel={`Remove pairing ${nameOf(a)} and ${nameOf(b)}`}
                onPress={() => onChange(pairs.filter((pair) => pair[0] !== a || pair[1] !== b))}
                style={styles.remove}
              >
                <RellyText variant="bold" style={styles.removeText}>Remove</RellyText>
              </PressBox>
            ) : null}
          </View>
        ))
      )}
    </>
  );

  return flat ? <View style={styles.stack}>{body}</View> : <Card style={styles.card}>{body}</Card>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { gap: spacing.md, padding: 20 },
  stack: { gap: spacing.md },
  heading: { flexDirection: "row", alignItems: "baseline", gap: 6 },
  title: { fontSize: 20, lineHeight: 28, color: colors.ink },
  titleFlat: { fontSize: 16, lineHeight: 24, color: colors.ink },
  optional: { fontSize: 12, color: colors.muted },
  menus: { flexDirection: "row", gap: 10 },
  menuLabel: { fontSize: 12, lineHeight: 16, letterSpacing: 0.5, marginBottom: 4, color: colors.mutedStrong },
  addPair: { minHeight: 44, backgroundColor: colors.accent },
  addPairText: { fontSize: 14, color: colors.ink },
  empty: { fontSize: 12, lineHeight: 16, fontStyle: "italic", color: colors.muted },
  pair: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    borderWidth: 1,
    borderColor: tones.neutral300,
    borderRadius: 12,
    backgroundColor: tones.accentTint,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  pairText: { flex: 1, fontSize: 14, color: colors.ink },
  remove: { minHeight: 32, borderWidth: 1.5, borderRadius: 8, paddingHorizontal: 10 },
  removeText: { fontSize: 12, color: colors.ink },
});
