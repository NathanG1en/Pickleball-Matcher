import { Pressable, StyleSheet, TextInput, View } from "react-native";

import type { TournamentMatch, TournamentParticipant } from "@relly/core";
import { borders, colors, radii, typography } from "@relly/design-tokens";
import { Button, CheckIcon, RellyText } from "@/components/ui";
import { hardShadow } from "@/lib/hard-shadow";
import { matchState, type MatchState, type ScoreDraft } from "@/lib/tournament-view";
import { shades, shared } from "./styles";

const STATE_STYLE: Record<MatchState, object> = {
  Done: { backgroundColor: colors.accent, borderColor: colors.ink },
  "In Play": { backgroundColor: colors.white, borderColor: shades.neutral300 },
  Skipped: { backgroundColor: shades.neutral100, borderColor: colors.disabledBorder },
  Waiting: { backgroundColor: colors.white, borderColor: colors.disabledBorder, borderStyle: "dashed" },
};

export interface BracketMatchCardProps {
  readonly match: TournamentMatch;
  readonly isFinals: boolean;
  readonly participants: readonly [TournamentParticipant | undefined, TournamentParticipant | undefined];
  readonly canOrganize: boolean;
  readonly pending: boolean;
  readonly scores: ScoreDraft;
  readonly error?: string;
  readonly onScoresChange: (scores: ScoreDraft) => void;
  readonly onSave: () => void;
  readonly onReset: () => void;
  readonly onEdit: () => void;
}

/** One bracket match: both sides with the winner marked, and score entry for organizers. */
export function BracketMatchCard({
  match,
  isFinals,
  participants,
  canOrganize,
  pending,
  scores,
  error,
  onScoresChange,
  onSave,
  onReset,
  onEdit,
}: BracketMatchCardProps) {
  const state = matchState(match);
  const isBye = state === "Skipped";
  const canScore = canOrganize && !isBye && Boolean(participants[0] && participants[1]);

  const side = (slot: 0 | 1) => {
    const participant = participants[slot];
    const id = slot === 0 ? match.participant1Id : match.participant2Id;
    const saved = slot === 0 ? match.score1 : match.score2;
    const won = match.winnerId !== null && match.winnerId === id;
    return (
      <View style={[styles.side, won && styles.sideWon]}>
        {won ? <CheckIcon size={16} /> : null}
        <RellyText variant="bold" style={styles.name} numberOfLines={1}>
          {participant?.name ?? (isBye ? "Skipped" : "TBD")}
        </RellyText>
        {canScore ? (
          <TextInput
            accessibilityLabel={`${participant?.name} score, match ${match.matchNumber}`}
            value={slot === 0 ? scores.s1 : scores.s2}
            onChangeText={(text) => onScoresChange(slot === 0 ? { ...scores, s1: text } : { ...scores, s2: text })}
            onSubmitEditing={onSave}
            keyboardType="number-pad"
            maxLength={2}
            placeholder="0"
            placeholderTextColor={colors.muted}
            editable={!pending}
            style={styles.scoreInput}
          />
        ) : saved !== null ? (
          <View style={styles.score}>
            <RellyText variant="display" style={styles.scoreText}>
              {saved}
            </RellyText>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View style={[shared.heavyCard, styles.card, isFinals && styles.finals]}>
      <View style={styles.header}>
        <RellyText variant="bold" style={shared.meta}>
          Match {match.matchNumber} {isFinals ? "· Championship" : ""}
        </RellyText>
        <View style={styles.headerRight}>
          <View style={[styles.state, STATE_STYLE[state]]}>
            <RellyText variant="bold" style={[shared.meta, state === "Done" && styles.ink]}>
              {state}
            </RellyText>
          </View>
          {canOrganize && !isBye ? (
            <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel="Edit" hitSlop={10}>
              <RellyText variant="bold" style={styles.edit}>
                Edit
              </RellyText>
            </Pressable>
          ) : null}
        </View>
      </View>

      <View style={styles.sides}>
        {side(0)}
        {side(1)}
      </View>

      {canScore ? (
        <View style={[styles.controls, shared.rule]}>
          {match.winnerId ? (
            <Pressable onPress={onReset} disabled={pending} accessibilityRole="button" hitSlop={10}>
              <RellyText variant="bold" style={[shared.meta, styles.underlined]}>
                Reset Winner
              </RellyText>
            </Pressable>
          ) : (
            <View />
          )}
          <Button label="Save" size="sm" variant="dark" disabled={pending} onPress={onSave} style={styles.save} />
        </View>
      ) : null}
      {error ? (
        <RellyText variant="bold" accessibilityRole="alert" style={styles.error}>
          {error}
        </RellyText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16 },
  finals: { boxShadow: "0px 0px 0px 2px rgba(0, 0, 0, 0.2)" },
  header: {
    minHeight: 30,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 2,
    borderBottomColor: shades.neutral100,
  },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 10 },
  state: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4, borderWidth: 1 },
  ink: { color: colors.ink },
  edit: { fontSize: 14, lineHeight: 20, color: colors.mutedStrong, textDecorationLine: "underline" },
  sides: { gap: 8 },
  side: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: shades.neutral300,
    backgroundColor: colors.white,
  },
  sideWon: { borderColor: colors.ink, backgroundColor: colors.accent },
  name: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.ink },
  scoreInput: {
    width: 48,
    height: 36,
    padding: 0,
    textAlign: "center",
    fontFamily: "BarlowCondensed_700Bold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
    borderRadius: 8,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    boxShadow: hardShadow(2),
  },
  score: {
    paddingHorizontal: 8,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: "rgba(255, 255, 255, 0.8)",
  },
  scoreText: { fontSize: 16, lineHeight: 24, color: colors.ink },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
    paddingTop: 10,
  },
  underlined: { textDecorationLine: "underline" },
  save: { minHeight: 32, paddingHorizontal: 12 },
  error: { marginTop: 8, fontSize: 13, lineHeight: 18, color: colors.dangerText },
});
