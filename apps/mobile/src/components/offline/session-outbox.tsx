import { StyleSheet, View } from "react-native";

import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { RellyText } from "@/components/ui";
import { isRefused, isWaiting, type SessionSaves } from "@/hooks/use-offline-scores";
import { QueuedScoreLines, RefusedScoreList } from "./refused-score-list";

/** On a session's screen: what was entered here and hasn't reached Relly, or was refused. */
export function SessionOutbox({ saves: { entries, isOnline } }: { readonly saves: SessionSaves }) {
  const waiting = entries.filter(isWaiting);
  const games = waiting.filter(({ write }) => write.kind === "game");
  const refused = entries.filter(isRefused);
  if (isOnline && entries.length === 0) return null;

  const scores = waiting.reduce((total, entry) => total + entry.scores.length, 0);
  const waitingLabel =
    scores > 0 ? `${scores} ${scores === 1 ? "score" : "scores"} waiting to send.` : "Your finished round is waiting to send.";
  const notice = !isOnline
    ? `You're offline. ${waiting.length > 0 ? waitingLabel : "Scores you enter are saved on this phone and sent later."}`
    : waiting.length > 0
      ? waitingLabel
      : null;

  return (
    <View style={styles.stack}>
      {notice ? (
        <View style={styles.notice} accessibilityLiveRegion="polite">
          <RellyText variant="bold" style={styles.noticeText}>{notice}</RellyText>
          {games.map((entry) => <QueuedScoreLines key={entry.id} entry={entry} />)}
        </View>
      ) : null}
      <RefusedScoreList entries={refused} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  notice: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.warningSoft,
  },
  noticeText: { fontSize: 13, lineHeight: 18, color: colors.ink },
});
