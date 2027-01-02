import { Pressable, StyleSheet, View } from "react-native";

import { toTitleCase } from "@relly/core";
import type { NumberedGame, OpenPlayGame } from "@relly/core/open-play/open-play-games";
import { borders, colors, radii, tints } from "@relly/design-tokens";
import { PencilIcon, RellyText } from "@/components/ui";
import { formatTime } from "../session-data";
import { MatchTeamRow, SmallButton } from "../session-parts";

/** One recorded game, with edit and delete for those allowed and a duplicate warning for organizers. */
export function GameCard({
  game: { match, gameNumber },
  viewerPlayerId,
  canEdit,
  duplicateOf,
  onDismissDuplicate,
  onEdit,
  onDelete,
}: {
  readonly game: NumberedGame;
  readonly viewerPlayerId: string | null;
  readonly canEdit: boolean;
  /** Number of the game this one repeats, when the warning should show. */
  readonly duplicateOf: number | null;
  readonly onDismissDuplicate: () => void;
  readonly onEdit: (match: OpenPlayGame) => void;
  readonly onDelete: (matchId: string) => void;
}) {
  const isCompleted = match.status === "completed";
  const team1Score = match.team1Score ?? 0;
  const team2Score = match.team2Score ?? 0;
  const named = (ids: readonly string[], names: readonly string[]) =>
    ids.map((id, index) => ({ id, name: toTitleCase(names[index] ?? id) }));

  return (
    <View style={styles.card}>
      {duplicateOf !== null ? (
        <View accessibilityRole="alert" style={styles.warning}>
          <RellyText variant="bold" style={styles.warningText}>⚠️</RellyText>
          <RellyText variant="bold" style={styles.warningText}>
            <RellyText variant="extrabold" style={styles.warningText}>Potential duplicate:</RellyText> Matches Game{" "}
            {duplicateOf} with the same players and score.
          </RellyText>
          <View style={styles.dismiss}>
            <SmallButton label="Dismiss" onPress={onDismissDuplicate} />
          </View>
        </View>
      ) : null}
      <View style={styles.top}>
        <RellyText variant="extrabold" style={styles.number}>Game {gameNumber}</RellyText>
        {isCompleted && match.completedAt ? (
          <RellyText variant="bold" style={styles.time}>{formatTime(match.completedAt)}</RellyText>
        ) : !isCompleted ? (
          <RellyText variant="extrabold" style={styles.time}>In Play</RellyText>
        ) : null}
        {canEdit && isCompleted ? (
          <>
            <Pressable accessibilityRole="button" accessibilityLabel="Edit" hitSlop={6} onPress={() => onEdit(match)} style={styles.edit}>
              <PencilIcon size={14} color={colors.mutedStrong} strokeWidth={2} />
            </Pressable>
            <Pressable accessibilityRole="button" hitSlop={6} onPress={() => onDelete(match.id)} style={styles.delete}>
              <RellyText variant="bold" style={styles.deleteText}>Delete</RellyText>
            </Pressable>
          </>
        ) : null}
      </View>
      <View style={styles.teams}>
        <MatchTeamRow
          players={named(match.team1PlayerIds, match.team1Names)}
          viewerPlayerId={viewerPlayerId}
          score={team1Score}
          isWinner={isCompleted && team1Score > team2Score}
        />
        <MatchTeamRow
          players={named(match.team2PlayerIds, match.team2Names)}
          viewerPlayerId={viewerPlayerId}
          score={team2Score}
          isWinner={isCompleted && team2Score > team1Score}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 10,
    padding: 14,
    borderRadius: radii.card,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  warning: {
    gap: 6,
    padding: 10,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: tints.warningBorder,
    backgroundColor: tints.warningBg,
  },
  warningText: { fontSize: 12, lineHeight: 17, color: tints.warningText },
  dismiss: { alignSelf: "flex-start" },
  top: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32 },
  number: { flex: 1, fontSize: 12, lineHeight: 17, color: colors.ink },
  time: { fontSize: 11, lineHeight: 16, color: colors.muted },
  edit: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  delete: { paddingHorizontal: 8, paddingVertical: 6 },
  deleteText: { fontSize: 12, lineHeight: 17, color: tints.errorText },
  teams: { gap: 6 },
});
