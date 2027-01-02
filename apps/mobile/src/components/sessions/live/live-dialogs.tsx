import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import type { AttendanceRecord, MatchRecord } from "@relly/core";
import { editLineupWarning } from "@relly/core/rounds/kept-lineup";
import { cancelMatchWarning, endSessionWarning, type MatchScoreEntry } from "@relly/core/rounds/score-entry";
import { maxCourtsFor, type CourtSize } from "@relly/core/sessions/court-config";
import { borders, colors, radii, spacing, tones } from "@relly/design-tokens";
import { Button, ConfirmDialog, Dialog, PressBox, RellyText } from "@/components/ui";
import { CourtPresets, CourtSizeButtons } from "../court-parts";
import { RallyScene } from "../court-scenes";
import { AlertIcon } from "../session-icons";
import type { PendingRoundConfirm } from "./use-round-actions";
import type { SessionSettings } from "./use-session-settings";

/** Confirms cancelling a single match on a live court. */
export function CancelMatchDialog({
  match,
  onClose,
  onConfirm,
}: {
  readonly match: MatchScoreEntry | null;
  readonly onClose: () => void;
  readonly onConfirm: (matchId: string) => void;
}) {
  return (
    <ConfirmDialog
      visible={match !== null}
      onClose={onClose}
      onConfirm={() => {
        const id = match?.id;
        onClose();
        if (id) onConfirm(id);
      }}
      title={match ? `Cancel the Court ${match.courtNumber} game?` : "Cancel this game?"}
      message={match ? cancelMatchWarning(match) : ""}
      confirmLabel="Cancel match"
      cancelLabel="Keep match"
    />
  );
}

/** Confirms ending the session, reshuffling, undoing, or editing a lineup that has scores. */
export function RoundConfirmDialog({
  pending,
  disabled,
  roundNumber,
  sessionType,
  inProgressMatches,
  teamNames,
  savedScores,
  pickupGames,
  onClose,
  onConfirm,
}: {
  readonly pending: PendingRoundConfirm | null;
  readonly disabled: boolean;
  readonly roundNumber: number | undefined;
  readonly sessionType: string | null;
  readonly inProgressMatches: readonly MatchRecord[];
  readonly teamNames: (match: MatchRecord) => { readonly team1: string; readonly team2: string };
  readonly savedScores: number;
  readonly pickupGames: number;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  const round = roundNumber ?? "";
  const title =
    pending === "end"
      ? "End this session?"
      : pending === "reshuffle"
        ? `Reshuffle Round ${round}?`
        : pending === "editLineup"
          ? `Edit Round ${round} lineup?`
          : `Undo Round ${round}?`;
  const message =
    pending === "end"
      ? endSessionWarning(sessionType, inProgressMatches.length)
      : pending === "reshuffle"
        ? "Everyone gets new matchups, and any scores entered for this round are cleared."
        : pending === "editLineup"
          ? editLineupWarning(savedScores, pickupGames)
          : `This removes Round ${round} and its results, and recalculates everyone's ratings.`;
  const confirmLabel =
    pending === "end"
      ? "End session"
      : pending === "reshuffle"
        ? "Reshuffle"
        : pending === "editLineup"
          ? "Edit lineup"
          : "Undo round";
  const cancelLabel =
    pending === "end"
      ? "Keep playing"
      : pending === "reshuffle" || pending === "editLineup"
        ? "Keep matchups"
        : "Keep round";

  return (
    <ConfirmDialog
      visible={pending !== null}
      onClose={onClose}
      onConfirm={onConfirm}
      title={title}
      message={message}
      confirmLabel={confirmLabel}
      cancelLabel={cancelLabel}
      confirmVariant="danger"
      pending={disabled}
    >
      {pending === "end" && inProgressMatches.length > 0 ? (
        <View style={styles.matchList}>
          {inProgressMatches.map((match) => {
            const { team1, team2 } = teamNames(match);
            return (
              <View key={match.id} style={styles.matchItem}>
                <RellyText variant="bold" style={styles.matchCourt}>Court {match.courtNumber}</RellyText>
                <RellyText style={styles.matchTeams}>{team1} vs {team2}</RellyText>
              </View>
            );
          })}
        </View>
      ) : null}
    </ConfirmDialog>
  );
}

/** Over-capacity warning banner and court adjustment dialog when spots exceed present players. */
export function OverCapacityNotice({
  settings,
  isPending,
}: {
  readonly settings: SessionSettings;
  readonly isPending: boolean;
}) {
  const [view, setView] = useState<"presets" | "custom">("presets");
  const [customCourts, setCustomCourts] = useState(Math.max(1, settings.setup.courts));
  const [customSizes, setCustomSizes] = useState<CourtSize[]>(() => [...settings.setup.sizes]);

  if (!settings.needsFewerCourts) return null;
  const maxCourts = Math.max(1, maxCourtsFor(settings.presentCount));
  const activeSizes = customSizes.slice(0, customCourts);
  const customCap = activeSizes.reduce((sum, s) => sum + s, 0);
  const customOver = customCap > settings.presentCount;

  const openCustom = () => {
    const safe = Math.min(maxCourts, Math.max(1, settings.setup.courts));
    const seeded: CourtSize[] = Array.from({ length: safe }, (_, idx) => settings.setup.sizes[idx] ?? 4);
    setCustomCourts(safe);
    setCustomSizes(seeded);
    setView("custom");
  };

  return (
    <>
      {!settings.isCourtSheetOpen ? (
        <View style={styles.overBanner} accessibilityRole="alert">
          <View style={styles.overCopyRow}>
            <AlertIcon size={14} color={tones.rose900} />
            <RellyText variant="bold" style={styles.overText}>
              {settings.capacity} court spots vs. {settings.presentCount} present — {settings.overBy} over
            </RellyText>
          </View>
          <PressBox onPress={settings.openCourtSheet} style={styles.adjustBtn}>
            <RellyText variant="extrabold" style={styles.adjustText}>Adjust Courts</RellyText>
          </PressBox>
        </View>
      ) : null}

      <Dialog
        visible={settings.isCourtSheetOpen}
        onClose={() => {
          setView("presets");
          settings.dismissCourtSheet();
        }}
        title={`${settings.presentCount} ${settings.presentCount === 1 ? "PLAYER" : "PLAYERS"} · ${settings.setup.courts} ${settings.setup.courts === 1 ? "COURT" : "COURTS"}`}
        description={view === "presets" ? "Choose a format" : "Set spots per court"}
      >
        {view === "presets" ? (
          <>
            <CourtPresets
              choices={settings.choices}
              presentCount={settings.presentCount}
              courtCount={settings.setup.courts}
              disabled={isPending}
              isCurrent={settings.isChoiceCurrent}
              onChoose={(choice) => {
                void settings.applyCourts({ courts: choice.courtCount, sizes: [...choice.courts] });
              }}
            />
            <Pressable accessibilityRole="button" onPress={openCustom} style={styles.customLinkWrap}>
              <RellyText variant="bold" style={styles.customLink}>Custom court setup →</RellyText>
            </Pressable>
          </>
        ) : (
          <View style={styles.customStack}>
            <View style={styles.customRow}>
              <View style={styles.flex}>
                <RellyText variant="display" style={styles.customTitle}>COURTS</RellyText>
                <RellyText style={styles.customHint}>
                  {customOver
                    ? `${customCap} spots exceeds ${settings.presentCount} players`
                    : `${customCap} spots · ${Math.max(0, settings.presentCount - customCap)} resting`}
                </RellyText>
              </View>
              <PressBox
                accessibilityLabel="Decrease courts"
                disabled={customCourts <= 1 || isPending}
                onPress={() => {
                  const next = Math.max(1, customCourts - 1);
                  setCustomCourts(next);
                  setCustomSizes((prev) => prev.slice(0, next));
                }}
                style={styles.stepBtn}
              >
                <RellyText variant="extrabold" style={styles.stepText}>-</RellyText>
              </PressBox>
              <RellyText variant="display" style={styles.countVal}>{customCourts}</RellyText>
              <PressBox
                accessibilityLabel="Increase courts"
                disabled={customCourts >= maxCourts || isPending}
                onPress={() => {
                  const next = Math.min(maxCourts, customCourts + 1);
                  setCustomCourts(next);
                  setCustomSizes((prev) => [...prev, ...Array<CourtSize>(Math.max(0, next - prev.length)).fill(4)]);
                }}
                style={styles.stepBtn}
              >
                <RellyText variant="extrabold" style={styles.stepText}>+</RellyText>
              </PressBox>
            </View>
            <CourtSizeButtons
              sizes={activeSizes}
              disabled={isPending}
              onResize={(index, size) => setCustomSizes((prev) => prev.map((v, i) => (i === index ? size : v)))}
            />
            <View style={styles.customFooter}>
              <Pressable accessibilityRole="button" onPress={() => setView("presets")}>
                <RellyText variant="bold" style={styles.customLink}>← Back</RellyText>
              </Pressable>
              <Button
                label="Apply & Regenerate"
                size="sm"
                loading={isPending}
                disabled={customOver}
                onPress={() => {
                  void settings.applyCourts({ courts: customCourts, sizes: activeSizes });
                  setView("presets");
                }}
              />
            </View>
          </View>
        )}
      </Dialog>
    </>
  );
}

/** Shown when no round is running and no proposal is ready (e.g. players waiting for organizer). */
export function WaitingForRoundCard({
  canManage,
  nextRoundNumber,
  isPending,
  onGenerate,
  onAddGame,
}: {
  readonly canManage: boolean;
  readonly nextRoundNumber: number;
  readonly isPending: boolean;
  readonly onGenerate: () => void;
  readonly onAddGame: () => void;
}) {
  return (
    <View style={styles.waitingCard}>
      {canManage ? null : <RallyScene />}
      <RellyText variant="display" style={styles.waitingTitle}>
        {canManage ? "READY FOR THE NEXT ROUND?" : "WAITING FOR NEXT ROUND"}
      </RellyText>
      {canManage ? (
        <View style={styles.waitingActions}>
          <Button label={`Generate Round ${nextRoundNumber}`} size="lg" loading={isPending} onPress={onGenerate} />
          <Button label="+ Add Game" variant="secondary" size="lg" disabled={isPending} onPress={onAddGame} />
        </View>
      ) : (
        <RellyText variant="bold" style={styles.waitingCopy}>
          The organizer has not started the next round yet.
        </RellyText>
      )}
    </View>
  );
}

/** Non-organizer player's own attendance control to leave after this round or stay. */
export function MyAttendanceSection({
  viewerAttendance,
  isPending,
  error,
  onSetPresent,
}: {
  readonly viewerAttendance: AttendanceRecord;
  readonly isPending: boolean;
  readonly error: string | null;
  readonly onSetPresent: (present: boolean) => void;
}) {
  const isStaying = viewerAttendance.leftRound === null;
  return (
    <View style={styles.myAttendanceCard}>
      <RellyText variant="bold" style={styles.myAttendanceText}>
        {isStaying
          ? "Heading home early? Let the organizer know and you won't be put in another round."
          : `You're out from Round ${viewerAttendance.leftRound}. You won't be put in another round.`}
      </RellyText>
      <PressBox
        disabled={isPending}
        onPress={() => onSetPresent(!isStaying)}
        style={styles.myAttendanceBtn}
      >
        <RellyText variant="bold" style={styles.myAttendanceBtnText}>
          {isPending ? "Saving…" : isStaying ? "I'm leaving after this round" : "I'm staying"}
        </RellyText>
      </PressBox>
      {error ? (
        <RellyText variant="extrabold" accessibilityRole="alert" style={styles.myAttendanceError}>
          {error}
        </RellyText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  matchList: { gap: spacing.sm },
  matchItem: {
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: tones.neutral50,
    padding: 10,
    gap: 2,
  },
  matchCourt: { fontSize: 13, color: colors.ink },
  matchTeams: { fontSize: 13, color: tones.neutral800 },
  overBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: tones.rose200,
    backgroundColor: tones.rose50,
  },
  overCopyRow: { flex: 1, flexDirection: "row", alignItems: "center", gap: 6 },
  overText: { flex: 1, fontSize: 12, lineHeight: 16, color: tones.rose900 },
  adjustBtn: { minHeight: 34, paddingHorizontal: 10, backgroundColor: colors.accentHover },
  adjustText: { fontSize: 12, color: colors.ink },
  customLinkWrap: { alignSelf: "flex-end", paddingVertical: 4 },
  customLink: { fontSize: 12, color: colors.mutedStrong },
  customStack: { gap: spacing.md },
  customRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: colors.white,
  },
  customTitle: { fontSize: 15, color: colors.ink },
  customHint: { fontSize: 12, color: colors.mutedStrong },
  stepBtn: { width: 38, height: 38 },
  stepText: { fontSize: 18, color: colors.ink },
  countVal: { minWidth: 24, textAlign: "center", fontSize: 18, color: colors.ink },
  customFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  waitingCard: {
    alignItems: "center",
    gap: spacing.lg,
    padding: 28,
    borderWidth: borders.heavy,
    borderColor: colors.ink,
    borderRadius: radii.card,
    backgroundColor: colors.white,
  },
  waitingTitle: { fontSize: 22, lineHeight: 26, color: colors.ink, textAlign: "center" },
  waitingCopy: { fontSize: 14, lineHeight: 20, color: colors.mutedStrong, textAlign: "center" },
  waitingActions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: spacing.md },
  myAttendanceCard: {
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.card,
    backgroundColor: colors.white,
    padding: spacing.lg,
    gap: spacing.md,
  },
  myAttendanceText: { fontSize: 14, lineHeight: 20, color: colors.ink },
  myAttendanceBtn: { minHeight: 44, paddingHorizontal: 14, backgroundColor: colors.surface, alignSelf: "flex-start" },
  myAttendanceBtnText: { fontSize: 14, color: colors.ink },
  myAttendanceError: { fontSize: 12, color: tones.red700 },
});
