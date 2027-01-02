import { Pressable, StyleSheet, View } from "react-native";

import type { GameSlot, OpenPlayMatchType } from "@relly/core/open-play/game-slots";
import { borders, colors, radii, tints } from "@relly/design-tokens";
import { RellyText } from "@/components/ui";
import { formatTime } from "../session-data";
import { ScoreInput, SessionErrorBox, SmallButton } from "../session-parts";
import { PlayerSelect } from "./player-select";
import type { GameEdit } from "./use-game-edit";

const FORMATS: readonly { readonly value: OpenPlayMatchType; readonly label: string }[] = [
  { value: "doubles", label: "Doubles" },
  { value: "singles", label: "Singles" },
  { value: "2v1", label: "2v1" },
];

/** A recorded game opened for editing: its format, players and scores. */
export function GameEditForm({
  edit,
  fields,
  gameNumber,
  isSaving,
  error,
  onSave,
  onCancel,
}: {
  readonly edit: GameEdit;
  readonly fields: NonNullable<GameEdit["fields"]>;
  readonly gameNumber: number;
  readonly isSaving: boolean;
  readonly error: string | null;
  readonly onSave: () => void;
  readonly onCancel: () => void;
}) {
  const isSingles = fields.matchType === "singles";
  const team = (number: 1 | 2, slots: readonly GameSlot[]) => {
    const name = `${isSingles ? "Player" : "Team"} ${number}`;
    return (
      <View style={[styles.team, { backgroundColor: number === 1 ? tints.teamOne : tints.teamTwo }]}>
        <RellyText variant="bold" style={styles.label}>{name}</RellyText>
        {slots.map((slot, index) => (
          <PlayerSelect
            key={slot}
            label={isSingles ? `Edit ${name}` : `Edit ${name} Player ${index + 1}`}
            placeholder={`Select Player ${isSingles ? number : index + 1}...`}
            value={fields.slots[slot]}
            options={edit.optionsFor(slot)}
            onChange={(playerId) => edit.selectPlayer(slot, playerId)}
          />
        ))}
        <RellyText variant="bold" style={styles.label}>Score</RellyText>
        <ScoreInput
          accessibilityLabel={`Edit ${name} Score`}
          value={number === 1 ? fields.t1Score : fields.t2Score}
          onChangeText={number === 1 ? edit.setT1Score : edit.setT2Score}
        />
      </View>
    );
  };

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <RellyText variant="bold" style={styles.label}>
          Edit Game {gameNumber}
          {fields.game.completedAt ? (
            <RellyText variant="bold" style={styles.time}> • {formatTime(fields.game.completedAt)}</RellyText>
          ) : null}
        </RellyText>
        <View style={styles.formats}>
          {FORMATS.map((format, index) => {
            const active = format.value === fields.matchType;
            return (
              <Pressable
                key={format.value}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                hitSlop={{ top: 8, bottom: 8 }}
                onPress={() => edit.changeMatchType(format.value)}
              >
                <View style={[styles.format, index > 0 && styles.formatDivider, active && styles.formatActive]}>
                  <RellyText variant="bold" style={[styles.formatText, active && styles.formatTextActive]}>
                    {format.label}
                  </RellyText>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
      {team(1, fields.hasT1P2 ? ["t1p1", "t1p2"] : ["t1p1"])}
      {team(2, fields.hasT2P2 ? ["t2p1", "t2p2"] : ["t2p1"])}
      <SessionErrorBox message={error} />
      <View style={styles.actions}>
        <SmallButton label="Cancel" disabled={isSaving} onPress={onCancel} />
        <SmallButton label={isSaving ? "Saving..." : "Save Changes"} tone="ink" disabled={isSaving} onPress={onSave} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 12,
    padding: 16,
    borderRadius: radii.card,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
  },
  top: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  label: { fontSize: 12, lineHeight: 17, color: colors.ink },
  time: { fontSize: 12, color: colors.mutedStrong },
  formats: {
    flexDirection: "row",
    overflow: "hidden",
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  format: { paddingHorizontal: 8, paddingVertical: 3 },
  formatDivider: { borderLeftWidth: borders.default, borderLeftColor: colors.ink },
  formatActive: { backgroundColor: colors.accent },
  formatText: { fontSize: 12, lineHeight: 16, color: colors.mutedStrong },
  formatTextActive: { color: colors.ink },
  team: { gap: 8, padding: 12, borderRadius: radii.control, borderWidth: borders.default, borderColor: colors.ink },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
});
