import { StyleSheet, TextInput, View } from "react-native";

import { isQuickRoundScored, quickCourtFormat, quickPlayerName } from "@relly/core/temporary/session";
import type { TemporaryCourt, TemporaryGroupState, TemporaryRound } from "@relly/core/temporary/types";
import { borders, colors, radii, spacing, tones } from "@relly/design-tokens";
import { ShuffleIcon } from "@/components/sessions/session-icons";
import { Button, PressBox, RellyText } from "@/components/ui";
import { QuickSection } from "./section-card";

const teamNames = (players: TemporaryGroupState["players"], ids: readonly string[]) =>
  ids.map((id) => quickPlayerName(players, id)).join(" & ");

/** The round being played, with a score box for each team. */
export function QuickRoundCard({
  round,
  players,
  onScore,
  onReshuffle,
  onSave,
}: {
  readonly round: TemporaryRound;
  readonly players: TemporaryGroupState["players"];
  readonly onScore: (courtIndex: number, team: 1 | 2, text: string) => void;
  readonly onReshuffle: () => void;
  readonly onSave: () => void;
}) {
  const isScored = isQuickRoundScored(round);
  return (
    <QuickSection title={`Round ${round.roundNumber}`} style={styles.round}>
      <PressBox onPress={onReshuffle} accessibilityLabel="Reshuffle matchups" outerStyle={styles.reshuffle} style={styles.reshuffleBox}>
        <ShuffleIcon size={14} color={colors.ink} />
        <RellyText variant="bold" style={styles.reshuffleText}>Reshuffle</RellyText>
      </PressBox>
      {round.courts.map((court, index) => (
        <View key={court.courtNumber} style={styles.court}>
          <View style={styles.courtHeading}>
            <RellyText variant="display" style={styles.courtTitle}>COURT {court.courtNumber}</RellyText>
            <RellyText variant="bold" style={styles.format}>{quickCourtFormat(court)}</RellyText>
          </View>
          <TeamScore court={court} team={1} players={players} onChange={(text) => onScore(index, 1, text)} />
          <TeamScore court={court} team={2} players={players} onChange={(text) => onScore(index, 2, text)} />
        </View>
      ))}
      <View style={styles.sitting}>
        <RellyText variant="bold" style={styles.sittingText}>
          Sitting: {teamNames(players, round.sitting).replaceAll(" & ", ", ") || "Nobody"}
        </RellyText>
      </View>
      {isScored ? null : (
        <RellyText variant="bold" style={styles.note}>
          Enter a whole, non-tied score for every court to save this round.
        </RellyText>
      )}
      <Button label="Save Round" variant="dark" size="lg" disabled={!isScored} onPress={onSave} />
    </QuickSection>
  );
}

function TeamScore({
  court,
  team,
  players,
  onChange,
}: {
  readonly court: TemporaryCourt;
  readonly team: 1 | 2;
  readonly players: TemporaryGroupState["players"];
  readonly onChange: (text: string) => void;
}) {
  const score = team === 1 ? court.team1Score : court.team2Score;
  return (
    <View style={[styles.team, { backgroundColor: team === 1 ? colors.team1 : colors.team2 }]}>
      <RellyText variant="extrabold" style={styles.teamNames}>
        {teamNames(players, team === 1 ? court.team1 : court.team2)}
      </RellyText>
      <TextInput
        value={score === null ? "" : String(score)}
        onChangeText={(text) => onChange(text.replace(/[^0-9]/g, "").slice(0, 2))}
        keyboardType="number-pad"
        placeholder="0"
        placeholderTextColor={colors.muted}
        accessibilityLabel={`Court ${court.courtNumber} team ${team} score`}
        style={styles.score}
      />
    </View>
  );
}

/** Rounds already saved on this phone, oldest first. */
export function QuickCompletedRounds({ session: { rounds, players } }: { readonly session: TemporaryGroupState }) {
  return (
    <QuickSection title="Completed Rounds" count={`${rounds.length} saved`}>
      {rounds.length === 0 ? (
        <View style={styles.empty}>
          <RellyText variant="bold" style={styles.emptyText}>
            No completed rounds yet. Generate a round to begin play.
          </RellyText>
        </View>
      ) : (
        rounds.map((round) => (
          <View key={round.roundNumber} style={styles.done}>
            <RellyText variant="display" style={styles.doneTitle}>ROUND {round.roundNumber}</RellyText>
            {round.courts.map((court) => (
              <View key={court.courtNumber} style={styles.result}>
                <RellyText variant="bold" style={styles.resultCourt}>Court {court.courtNumber}</RellyText>
                <ResultLine names={teamNames(players, court.team1)} score={court.team1Score} won={(court.team1Score ?? 0) > (court.team2Score ?? 0)} />
                <ResultLine names={teamNames(players, court.team2)} score={court.team2Score} won={(court.team2Score ?? 0) > (court.team1Score ?? 0)} />
              </View>
            ))}
            {round.sitting.length > 0 ? (
              <RellyText variant="bold" style={styles.resultCourt}>
                Sat out: {round.sitting.map((id) => quickPlayerName(players, id)).join(", ")}
              </RellyText>
            ) : null}
          </View>
        ))
      )}
    </QuickSection>
  );
}

function ResultLine({ names, score, won }: { readonly names: string; readonly score: number | null; readonly won: boolean }) {
  return (
    <View style={styles.resultLine}>
      <RellyText variant={won ? "extrabold" : "bold"} style={[styles.resultNames, !won && styles.resultLost]}>{names}</RellyText>
      <RellyText variant="display" style={[styles.resultScore, !won && styles.resultLost]}>{score}</RellyText>
    </View>
  );
}

const styles = StyleSheet.create({
  round: { backgroundColor: colors.accent },
  reshuffle: { alignSelf: "flex-start" },
  reshuffleBox: { gap: 6, minHeight: 40, paddingHorizontal: 12 },
  reshuffleText: { fontSize: 14, color: colors.ink },
  court: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  courtHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  courtTitle: { fontSize: 20, lineHeight: 26, color: colors.ink },
  format: { fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
  team: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: 10,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
  },
  teamNames: { flex: 1, fontSize: 14, lineHeight: 19, color: colors.ink },
  score: {
    width: 64,
    height: 44,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 8,
    backgroundColor: colors.white,
    fontFamily: "BarlowCondensed_900Black",
    fontSize: 20,
    textAlign: "center",
    color: colors.ink,
  },
  sitting: {
    padding: spacing.md,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: colors.surface,
  },
  sittingText: { fontSize: 12, lineHeight: 17, color: colors.ink },
  note: { fontSize: 12, lineHeight: 17, color: colors.ink },
  empty: {
    padding: spacing.xl,
    borderWidth: borders.default,
    borderStyle: "dashed",
    borderColor: tones.neutral300,
    borderRadius: radii.card,
  },
  emptyText: { fontSize: 12, lineHeight: 17, textAlign: "center", color: colors.mutedStrong },
  done: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.card,
    backgroundColor: colors.white,
  },
  doneTitle: { fontSize: 18, lineHeight: 24, color: colors.ink },
  result: { gap: 2, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.divider },
  resultCourt: { fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
  resultLine: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  resultNames: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.ink },
  resultScore: { fontSize: 18, lineHeight: 22, color: colors.ink },
  resultLost: { color: colors.mutedStrong },
});
