import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import type { TeamTournamentLine } from "@relly/core";
import { borders, colors, radii, typography } from "@relly/design-tokens";
import { AlertBanner, Button, Dialog, RellyText } from "@/components/ui";
import { shades, shared } from "./styles";

interface LineDialogProps {
  readonly pending: boolean;
  readonly error: string | null;
  readonly onClose: () => void;
}

function DialogActions({
  label,
  disabled,
  onSubmit,
  onClose,
}: {
  readonly label: string;
  readonly disabled: boolean;
  readonly onSubmit: () => void;
  readonly onClose: () => void;
}) {
  return (
    <View style={styles.actions}>
      <View style={shared.flex}>
        <Button label={label} size="sm" variant="dark" disabled={disabled} onPress={onSubmit} style={styles.button} />
      </View>
      <Button label="Cancel" size="sm" variant="ghost" onPress={onClose} style={[styles.button, styles.cancel]} />
    </View>
  );
}

/** Enters or corrects one line's score. A blank side leaves the line live; two blanks clear it. */
export function LineScoreDialog({
  line,
  teamNames,
  pending,
  error,
  onSave,
  onClose,
}: LineDialogProps & {
  readonly line: TeamTournamentLine;
  readonly teamNames: readonly [string, string];
  readonly onSave: (team1Score: number | null, team2Score: number | null) => void;
}) {
  const [scores, setScores] = useState([line.team1Score, line.team2Score].map((score) => (score === null ? "" : String(score))));
  const [inputError, setInputError] = useState<string | null>(null);

  function submit() {
    if (!scores.every((score) => /^\d{0,2}$/.test(score.trim()))) return setInputError("Score must be a positive number.");
    const [first, second] = scores.map((score) => (score.trim() === "" ? null : Number(score)));
    setInputError(null);
    onSave(first!, second!);
  }

  const shownError = inputError ?? error;
  return (
    <Dialog visible onClose={onClose} title={`Score: ${line.name}`}>
      {shownError ? <AlertBanner message={shownError} /> : null}
      <View style={styles.scores}>
        {teamNames.map((name, index) => (
          <View key={index} style={styles.scoreField}>
            <RellyText variant="bold" numberOfLines={1} style={[shared.fieldLabel, { color: index ? shades.team2 : shades.team1 }]}>
              {name} Score
            </RellyText>
            <TextInput
              accessibilityLabel={`${name} score`}
              value={scores[index]}
              onChangeText={(text) => setScores((old) => old.map((score, i) => (i === index ? text : score)))}
              keyboardType="number-pad"
              maxLength={2}
              placeholder={index ? "e.g. 9" : "e.g. 11"}
              placeholderTextColor={colors.muted}
              style={[styles.input, styles.scoreInput]}
            />
          </View>
        ))}
      </View>
      <DialogActions label="Save Score" disabled={pending} onSubmit={submit} onClose={onClose} />
    </Dialog>
  );
}

const LINE_TYPES = [
  { type: "doubles", label: "2v2 Doubles" },
  { type: "singles", label: "1v1 Singles" },
] as const;

/** Adds a deciding line. Its players show as TBD, as on web. */
export function AddLineDialog({
  initialName,
  pending,
  error,
  onSave,
  onClose,
}: LineDialogProps & {
  readonly initialName: string;
  readonly onSave: (name: string, type: "doubles" | "singles") => void;
}) {
  const [name, setName] = useState(initialName);
  const [type, setType] = useState<"doubles" | "singles">("singles");

  return (
    <Dialog visible onClose={onClose} title="Add Match Line / Dreambreaker">
      {error ? <AlertBanner message={error} /> : null}
      <View style={styles.field}>
        <RellyText variant="bold" style={shared.fieldLabel}>
          Line Name
        </RellyText>
        <TextInput
          accessibilityLabel="Line name"
          value={name}
          onChangeText={setName}
          maxLength={50}
          placeholder="e.g. Line 4 - Dreambreaker"
          placeholderTextColor={colors.muted}
          style={styles.input}
        />
      </View>
      <View style={styles.field}>
        <RellyText variant="bold" style={shared.fieldLabel}>
          Line Type
        </RellyText>
        <View style={styles.types}>
          {LINE_TYPES.map((option) => {
            const checked = option.type === type;
            return (
              <Pressable
                key={option.type}
                accessibilityRole="radio"
                accessibilityState={{ checked }}
                hitSlop={10}
                onPress={() => setType(option.type)}
              >
                <View style={shared.row}>
                  <View style={styles.radio}>{checked ? <View style={styles.radioDot} /> : null}</View>
                  <RellyText variant="bold" style={shared.fieldLabel}>
                    {option.label}
                  </RellyText>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
      <DialogActions
        label="Add Line"
        disabled={pending || !name.trim()}
        onSubmit={() => onSave(name.trim(), type)}
        onClose={onClose}
      />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  scores: { flexDirection: "row", gap: 12 },
  scoreField: { flex: 1, gap: 4 },
  field: { gap: 4 },
  input: {
    width: "100%",
    height: 44,
    paddingHorizontal: 12,
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: shades.neutral50,
  },
  scoreInput: { fontFamily: "PlusJakartaSans_800ExtraBold" },
  types: { flexDirection: "row", gap: 16, paddingVertical: 2 },
  radio: {
    width: 16,
    height: 16,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.pill,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  radioDot: { width: 8, height: 8, borderRadius: radii.pill, backgroundColor: colors.ink },
  actions: { flexDirection: "row", gap: 8, paddingTop: 8 },
  button: { minHeight: 42, paddingHorizontal: 16 },
  cancel: { backgroundColor: shades.neutral100 },
});
