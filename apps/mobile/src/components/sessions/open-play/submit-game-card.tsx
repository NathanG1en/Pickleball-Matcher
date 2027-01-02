import { Pressable, StyleSheet, View } from "react-native";

import type { GameSlot, OpenPlayMatchType } from "@relly/core/open-play/game-slots";
import { borders, colors, radii, tints } from "@relly/design-tokens";
import { Button, CloseIcon, CrownIcon, RellyMascot, RellyText, RotateIcon, SegmentedTabs } from "@/components/ui";
import { ScoreInput } from "../session-parts";
import { PlayerSelect } from "./player-select";
import type { GameForm } from "./use-game-form";

const FORMATS: readonly { readonly value: OpenPlayMatchType; readonly label: string }[] = [
  { value: "doubles", label: "2v2" },
  { value: "singles", label: "1v1" },
  { value: "2v1", label: "2v1" },
];
const PLAYERS_NEEDED: Record<OpenPlayMatchType, number> = { doubles: 4, singles: 2, "2v1": 3 };

/** Record a game: format, both sides' players and scores, and the submit button. */
export function SubmitGameCard({
  form,
  isSessionActive,
  isViewerCheckedIn,
  playerCount,
  isSubmitting,
  pickled,
  onDismissPickled,
  onRotate,
  onSubmit,
}: {
  readonly form: GameForm;
  /** A finished session shows the form inside the Revise sheet, without the card. */
  readonly isSessionActive: boolean;
  readonly isViewerCheckedIn: boolean;
  readonly playerCount: number;
  readonly isSubmitting: boolean;
  /** The game just recorded was 11–0. */
  readonly pickled: boolean;
  readonly onDismissPickled: () => void;
  readonly onRotate: () => void;
  readonly onSubmit: () => void;
}) {
  const needed = PLAYERS_NEEDED[form.matchType];
  const hasEnough = playerCount >= needed;
  const isSingles = form.matchType === "singles";

  return (
    <View style={isSessionActive ? styles.card : styles.sheetSection}>
      <View style={styles.header}>
        <RellyText accessibilityRole="header" variant="display" style={styles.title}>
          {isSessionActive ? "Submit Game" : "Add Game"}
        </RellyText>
        {isViewerCheckedIn && hasEnough ? (
          <Pressable accessibilityRole="button" hitSlop={10} onPress={form.clear}>
            <RellyText variant="bold" style={styles.clear}>Clear</RellyText>
          </Pressable>
        ) : null}
      </View>

      {!isViewerCheckedIn ? (
        <RellyText variant="bold" style={styles.note}>You must be checked in to this session to record games.</RellyText>
      ) : (
        <>
          <View style={styles.formatRow}>
            <View style={styles.formats}>
              <SegmentedTabs tone="accent" options={FORMATS} value={form.matchType} onChange={form.changeMatchType} />
            </View>
            {form.matchType === "doubles" && hasEnough ? (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: !form.canRotate }}
                disabled={!form.canRotate}
                onPress={onRotate}
              >
                <View style={[styles.rotate, !form.canRotate && styles.rotateDisabled]}>
                  <RotateIcon size={14} color={form.canRotate ? colors.ink : colors.mutedStrong} />
                  <RellyText variant="bold" style={[styles.rotateText, !form.canRotate && styles.rotateTextDisabled]}>
                    Rotate
                  </RellyText>
                </View>
              </Pressable>
            ) : null}
          </View>
          {!hasEnough ? (
            <View style={styles.needBox}>
              <RellyText variant="bold" style={styles.needText}>
                Need at least {needed} players to record a {form.matchType} game.
              </RellyText>
            </View>
          ) : (
            <>
              <View style={styles.teams}>
                <TeamBlock
                  name={isSingles ? "Player 1" : "Team 1"}
                  tint={tints.teamOne}
                  form={form}
                  slots={form.hasT1P2 ? ["t1p1", "t1p2"] : ["t1p1"]}
                  isSingles={isSingles}
                  isWinner={form.isT1Winner}
                  score={form.t1Score}
                  onChangeScore={form.setT1Score}
                  onWin={() => form.selectWinner(1)}
                />
                <TeamBlock
                  name={isSingles ? "Player 2" : "Team 2"}
                  tint={tints.teamTwo}
                  form={form}
                  slots={form.hasT2P2 ? ["t2p1", "t2p2"] : ["t2p1"]}
                  isSingles={isSingles}
                  isWinner={form.isT2Winner}
                  score={form.t2Score}
                  onChangeScore={form.setT2Score}
                  onWin={() => form.selectWinner(2)}
                />
              </View>
              <Button
                label={isSubmitting ? "Recording Game..." : isSessionActive ? "Record Game Result" : "Add Game Result"}
                size="lg"
                disabled={isSubmitting}
                onPress={onSubmit}
              />
            </>
          )}
        </>
      )}
      {pickled ? <PickledBanner onDismiss={onDismissPickled} /> : null}
    </View>
  );
}

function TeamBlock({
  name,
  tint,
  form,
  slots,
  isSingles,
  isWinner,
  score,
  onChangeScore,
  onWin,
}: {
  readonly name: string;
  readonly tint: string;
  readonly form: GameForm;
  readonly slots: readonly GameSlot[];
  readonly isSingles: boolean;
  readonly isWinner: boolean;
  readonly score: string;
  readonly onChangeScore: (score: string) => void;
  readonly onWin: () => void;
}) {
  return (
    <View style={[styles.team, { backgroundColor: tint }]}>
      <View style={styles.teamHeader}>
        <RellyText variant="display" style={styles.teamName}>{name}</RellyText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Select ${name} as Winner`}
          accessibilityState={{ selected: isWinner }}
          hitSlop={8}
          onPress={onWin}
        >
          <View style={[styles.win, isWinner && styles.winActive]}>
            <CrownIcon
              size={14}
              color={isWinner ? colors.accent : colors.ink}
              fill={isWinner ? colors.accent : "none"}
            />
            <RellyText variant="bold" style={[styles.winText, isWinner && styles.winTextActive]}>
              {isWinner ? "Won" : "Win"}
            </RellyText>
          </View>
        </Pressable>
      </View>
      <View style={styles.teamBody}>
        <View style={styles.slots}>
          {slots.map((slot, index) => (
            <PlayerSelect
              key={slot}
              label={isSingles ? name : `${name} Player ${index + 1}`}
              placeholder={isSingles ? name : `Player ${index + 1}`}
              value={form.slots[slot]}
              options={form.optionsFor(slot)}
              onChange={(playerId) => form.selectPlayer(slot, playerId)}
            />
          ))}
        </View>
        <ScoreInput
          accessibilityLabel={`${name} Score`}
          placeholder="0"
          value={score}
          onChangeText={onChangeScore}
          style={styles.score}
        />
      </View>
    </View>
  );
}

/** Shown after recording an 11–0 game. */
function PickledBanner({ onDismiss }: { readonly onDismiss: () => void }) {
  return (
    <View style={styles.pickled}>
      <RellyMascot pose="hyped" size="sm" />
      <RellyText variant="display" style={styles.pickledText}>Pickled! 11–0</RellyText>
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss pickle celebration" hitSlop={12} onPress={onDismiss}>
        <CloseIcon size={18} />
      </Pressable>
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
  sheetSection: { gap: 12 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { fontSize: 20, lineHeight: 28, textTransform: "uppercase", color: colors.ink },
  clear: { fontSize: 12, lineHeight: 17, textDecorationLine: "underline", color: colors.mutedStrong },
  note: { paddingVertical: 8, textAlign: "center", fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
  formatRow: { flexDirection: "row", alignItems: "stretch", gap: 8 },
  formats: { flex: 1 },
  rotate: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: radii.card,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  rotateDisabled: { borderColor: tints.neutralBorder, backgroundColor: colors.surfaceSubtle },
  rotateText: { fontSize: 12, lineHeight: 16, color: colors.ink },
  rotateTextDisabled: { color: colors.mutedStrong },
  needBox: {
    padding: 12,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: tints.neutralBorder,
    backgroundColor: tints.neutralBg,
  },
  needText: { textAlign: "center", fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
  teams: { gap: 10 },
  team: { gap: 10, padding: 12, borderRadius: radii.card, borderWidth: borders.default, borderColor: colors.ink },
  teamHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  teamName: { fontSize: 18, lineHeight: 26, textTransform: "uppercase", color: colors.ink },
  win: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: 32,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.warning,
  },
  winActive: { backgroundColor: colors.ink },
  winText: { fontSize: 12, lineHeight: 16, color: colors.ink },
  winTextActive: { color: colors.accent },
  teamBody: { flexDirection: "row", alignItems: "stretch", gap: 10 },
  slots: { flex: 1, minWidth: 0, gap: 8 },
  score: { width: 80, minHeight: 42, borderRadius: radii.card, fontSize: 24 },
  pickled: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: tints.celebration,
  },
  pickledText: { flex: 1, fontSize: 24, lineHeight: 28, textTransform: "uppercase", color: colors.ink },
});
