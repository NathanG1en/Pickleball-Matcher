import { StyleSheet, TextInput, View } from "react-native";

import {
  courtSpots,
  defaultCourtSizes,
  draftWithNames,
  MAX_QUICK_PLAYERS,
  maxCourtsFor,
  parsePlayerNames,
  type CourtSize,
  type QuickSessionDraft,
} from "@relly/core/temporary/session";
import { borders, colors, radii, spacing, typography } from "@relly/design-tokens";
import { Button, Card, RellyText, SelectField } from "@/components/ui";

const SIZE_OPTIONS = [
  { value: "4", label: "4 players · 2v2" },
  { value: "3", label: "3 players · 2v1" },
  { value: "2", label: "2 players · 1v1" },
];

/** Names, courts and how many play on each: all a quick session needs to start. */
export function QuickSetupForm({
  draft,
  onChange,
  onStart,
}: {
  readonly draft: QuickSessionDraft;
  readonly onChange: (draft: QuickSessionDraft) => void;
  readonly onStart: () => void;
}) {
  const playerCount = parsePlayerNames(draft.playerNames).length;
  const sizes = draft.courtSizes.slice(0, draft.courtCount);
  const sittingOut = playerCount - courtSpots(sizes);
  const canStart = playerCount >= 2 && playerCount <= MAX_QUICK_PLAYERS && sittingOut >= 0;

  return (
    <Card style={styles.card}>
      <View style={styles.field}>
        <RellyText variant="bold" style={styles.label}>Player names · one per line</RellyText>
        <TextInput
          value={draft.playerNames}
          onChangeText={(text) => onChange(draftWithNames(text))}
          accessibilityLabel="Player names, one per line"
          placeholder={"Alex\nJamie\nMorgan\nRiley"}
          placeholderTextColor={colors.muted}
          multiline
          textAlignVertical="top"
          autoCapitalize="words"
          autoCorrect={false}
          style={styles.names}
        />
        <RellyText variant="bold" style={styles.hint}>
          {playerCount} {playerCount === 1 ? "name" : "names"} entered · at least 2 players
        </RellyText>
      </View>

      <View style={styles.field}>
        <RellyText variant="bold" style={styles.label}>Number of courts</RellyText>
        <SelectField
          accessibilityLabel="Number of courts"
          value={String(draft.courtCount)}
          options={Array.from({ length: maxCourtsFor(playerCount) }, (_, index) => ({
            value: String(index + 1),
            label: `${index + 1} ${index === 0 ? "court" : "courts"}`,
          }))}
          onChange={(value) => {
            const courtCount = Number(value);
            onChange({ ...draft, courtCount, courtSizes: defaultCourtSizes(playerCount, courtCount) });
          }}
        />
      </View>

      <View style={styles.courts}>
        {sizes.map((size, index) => (
          <View key={index} style={styles.court}>
            <RellyText variant="extrabold" style={styles.courtName}>Court {index + 1}</RellyText>
            <View style={styles.courtSize}>
              <SelectField
                accessibilityLabel={`Court ${index + 1} players`}
                value={String(size)}
                options={SIZE_OPTIONS}
                onChange={(value) =>
                  onChange({
                    ...draft,
                    courtSizes: draft.courtSizes.map((current, at) => (at === index ? (Number(value) as CourtSize) : current)),
                  })
                }
              />
            </View>
          </View>
        ))}
      </View>

      {playerCount > 0 && sittingOut < 0 ? (
        <View style={styles.problem} accessibilityRole="alert">
          <RellyText variant="bold" style={styles.problemText}>Court sizes exceed the number of players.</RellyText>
        </View>
      ) : playerCount >= 2 ? (
        <RellyText variant="bold" style={styles.hint}>
          {sittingOut === 0
            ? "Nobody sits out."
            : `${sittingOut} ${sittingOut === 1 ? "player sits" : "players sit"} out each round.`}
        </RellyText>
      ) : null}

      <Button label="Start Quick Session" size="lg" disabled={!canStart} onPress={onStart} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.lg, padding: spacing.xl, borderWidth: borders.heavy, borderRadius: radii.sheet },
  field: { gap: 6 },
  label: { fontSize: 12, lineHeight: 16, color: colors.ink },
  names: {
    minHeight: 168,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: colors.white,
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: typography.minInputFontSize,
    lineHeight: 24,
    color: colors.ink,
  },
  hint: { fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
  courts: { gap: spacing.sm },
  court: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: colors.white,
  },
  courtName: { fontSize: 14, color: colors.ink },
  courtSize: { width: 160 },
  problem: {
    padding: spacing.md,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: colors.dangerSoft,
  },
  problemText: { fontSize: 14, lineHeight: 20, color: colors.dangerText },
});
