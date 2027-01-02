import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";

import type { TournamentMatch, TournamentParticipant } from "@relly/core";
import { borders, colors, radii } from "@relly/design-tokens";
import { AlertBanner, Button, Dialog, RellyText, SelectField } from "@/components/ui";
import { hardShadow } from "@/lib/hard-shadow";
import { parseBracketScores, type ScoreDraft } from "@/lib/tournament-view";
import { shared } from "./styles";

export interface MatchEdit {
  readonly participant1Id: string | null;
  readonly participant2Id: string | null;
  readonly scores: readonly [number, number] | null;
}

/** Changes who plays a match, its score, or both. Mount it when a match is opened for editing. */
export function EditMatchDialog({
  match,
  participants,
  initialScores,
  pending,
  error,
  onError,
  onSave,
  onClose,
}: {
  readonly match: TournamentMatch;
  readonly participants: readonly TournamentParticipant[];
  readonly initialScores: ScoreDraft;
  readonly pending: boolean;
  readonly error: string | null;
  readonly onError: (message: string) => void;
  readonly onSave: (edit: MatchEdit) => void;
  readonly onClose: () => void;
}) {
  const [sides, setSides] = useState([match.participant1Id ?? "", match.participant2Id ?? ""]);
  const [scores, setScores] = useState(initialScores);
  const options = [
    { value: "", label: "(None / Empty)" },
    ...[...participants]
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))
      .map(({ id, name }) => ({ value: id, label: name })),
  ];

  function submit() {
    const parsed = parseBracketScores(scores);
    if (!parsed.ok) return onError(parsed.error);
    onSave({ participant1Id: sides[0] || null, participant2Id: sides[1] || null, scores: parsed.scores });
  }

  return (
    <Dialog visible onClose={onClose} title={`Edit Match ${match.matchNumber}`}>
      <RellyText variant="bold" style={shared.meta}>
        Easily change participants or enter match scores.
      </RellyText>
      {error ? <AlertBanner message={error} /> : null}
      {[0, 1].map((index) => (
        <View key={index} style={styles.field}>
          <RellyText variant="bold" style={shared.fieldLabel}>
            Participant {index + 1}
          </RellyText>
          <SelectField
            accessibilityLabel={`Participant ${index + 1}`}
            options={options}
            value={sides[index]!}
            onChange={(id) => setSides((old) => old.map((side, i) => (i === index ? id : side)))}
          />
        </View>
      ))}
      <View style={[styles.scores, shared.rule]}>
        {(["s1", "s2"] as const).map((key, index) => (
          <View key={key} style={[styles.field, shared.flex]}>
            <RellyText variant="bold" style={shared.fieldLabel}>
              Score {index + 1}
            </RellyText>
            <TextInput
              accessibilityLabel={`Score ${index + 1}`}
              value={scores[key]}
              onChangeText={(text) => setScores({ ...scores, [key]: text })}
              keyboardType="number-pad"
              maxLength={2}
              placeholder="0"
              placeholderTextColor={colors.muted}
              style={styles.input}
            />
          </View>
        ))}
      </View>
      <View style={styles.actions}>
        <Button label="Cancel" size="sm" variant="secondary" onPress={onClose} style={styles.button} />
        <Button label={pending ? "Saving…" : "Save Matchup"} size="sm" disabled={pending} onPress={submit} style={styles.button} />
      </View>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  field: { gap: 4 },
  scores: { flexDirection: "row", gap: 12, paddingTop: 8 },
  input: {
    width: "100%",
    height: 46,
    textAlign: "center",
    fontFamily: "BarlowCondensed_700Bold",
    fontSize: 18,
    color: colors.ink,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    boxShadow: hardShadow(2),
  },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8, paddingTop: 16 },
  button: { paddingHorizontal: 12 },
});
