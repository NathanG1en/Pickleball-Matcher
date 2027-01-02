import { StyleSheet, View } from "react-native";

import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { Button, RellyText } from "@/components/ui";
import { useRefusedScores } from "@/hooks/use-offline-scores";
import type { QueueEntry } from "@/lib/offline-queue";

/** The typed scores of a queued entry, one line per game. */
export function QueuedScoreLines({ entry }: { readonly entry: QueueEntry }) {
  return entry.scores.map((score, index) => (
    <View key={index} style={styles.score}>
      <RellyText variant="bold" style={styles.teams}>
        {score.team1} vs {score.team2}
      </RellyText>
      <RellyText variant="display" style={styles.numbers}>
        {score.team1Score}–{score.team2Score}
      </RellyText>
    </View>
  ));
}

/** Scores the server refused, each with the reason and what the person can do about it. */
export function RefusedScoreList({
  entries,
  showSession = false,
  onOpenSession,
}: {
  readonly entries: readonly QueueEntry[];
  readonly showSession?: boolean;
  /** Left out on the session's own screen. */
  readonly onOpenSession?: (entry: QueueEntry) => void;
}) {
  const { retry, discard } = useRefusedScores();
  return entries.map((entry) => (
    <View key={entry.id} style={styles.card} accessibilityRole="alert">
      <View style={styles.heading}>
        <RellyText variant="extrabold" style={styles.title}>{entry.title}</RellyText>
        {showSession ? <RellyText variant="bold" style={styles.session}>{entry.sessionName}</RellyText> : null}
      </View>
      <QueuedScoreLines entry={entry} />
      <RellyText variant="bold" style={styles.reason}>{entry.refusal}</RellyText>
      <View style={styles.actions}>
        <Button
          label="Discard"
          variant="ghost"
          size="sm"
          accessibilityLabel={`Discard ${entry.title}`}
          onPress={() => discard(entry)}
        />
        {/* A round is finished again from its session, where the lineup is up to date. */}
        {entry.write.kind !== "round" ? (
          <Button
            label="Try Again"
            variant="secondary"
            size="sm"
            accessibilityLabel={`Try again: ${entry.title}`}
            onPress={() => retry(entry)}
          />
        ) : onOpenSession ? (
          <Button label="Open Session" variant="secondary" size="sm" onPress={() => onOpenSession(entry)} />
        ) : null}
      </View>
    </View>
  ));
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  heading: { gap: 2 },
  title: { fontSize: 14, lineHeight: 19, color: colors.ink },
  session: { fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
  score: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  teams: { flex: 1, fontSize: 14, lineHeight: 19, color: colors.ink },
  numbers: { fontSize: 20, lineHeight: 24, color: colors.ink },
  reason: { fontSize: 13, lineHeight: 18, color: colors.dangerText },
  actions: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: spacing.sm },
});
