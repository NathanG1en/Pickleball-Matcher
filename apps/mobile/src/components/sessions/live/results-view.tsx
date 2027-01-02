import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import type { RoundProposal } from "@relly/core";
import { getFirstServingTeam } from "@relly/core/rounds/first-serve";
import {
  getMatchWinnerState,
  getViewerRoundState,
  isPickleScore,
  isTiedScore,
  isValidScorePair,
  roundProgressHelper,
  saveAndStartBlocker,
  type MatchScoreEntry,
  type ViewerRoundState,
} from "@relly/core/rounds/score-entry";
import type { PlayCountRow } from "@relly/core/sessions/play-count";
import { borders, colors, radii, spacing, tones, typography } from "@relly/design-tokens";
import { BottomActionBar, Button, ChevronDownIcon, PressBox, RellyText } from "@/components/ui";
import { formatClock } from "@/lib/live-session";
import { BenchScene, PaddleTapScene, ServeScene } from "../court-scenes";
import { CrownIcon, ShuffleIcon } from "../session-icons";
import type { ScoreEntry } from "./use-score-entry";

export interface ResultsEntryProps {
  readonly roundNumber: number;
  readonly matches: readonly MatchScoreEntry[];
  readonly sittingNames: readonly string[];
  readonly sittingPlayerIds: readonly string[];
  readonly playerNames: Readonly<Record<string, string>>;
  readonly viewerPlayerId: string | null;
  readonly canManage: boolean;
  readonly isPending: boolean;
  /** The round was finished on this phone and waits to be sent. */
  readonly isLocked: boolean;
  readonly showFirstServer: boolean;
  readonly upcomingProposal: RoundProposal | null;
  readonly playCountRows?: readonly PlayCountRow[];
  readonly scoreEntry: ScoreEntry;
  readonly onAddGame?: () => void;
  readonly onReshuffle?: () => void;
  readonly onRerollUpcoming?: () => void;
  readonly onCancelMatch?: (match: MatchScoreEntry) => void;
}

/** The running round: round title, sitting/stats/up-next strip, and one scoring card per court. */
export function ResultsEntryView({
  roundNumber,
  matches,
  sittingNames,
  sittingPlayerIds,
  playerNames,
  viewerPlayerId,
  canManage,
  isPending,
  isLocked,
  showFirstServer,
  upcomingProposal,
  playCountRows,
  scoreEntry,
  onAddGame,
  onReshuffle,
  onRerollUpcoming,
  onCancelMatch,
}: ResultsEntryProps) {
  const [openDrawer, setOpenDrawer] = useState<"stats" | "up_next" | null>(null);
  const viewerState = getViewerRoundState(matches, viewerPlayerId, sittingPlayerIds);
  const hasUtilityStrip =
    sittingNames.length > 0 || Boolean(playCountRows && playCountRows.length > 0) || Boolean(upcomingProposal);

  return (
    <View style={styles.container}>
      <View style={styles.roundHeader}>
        <View style={styles.roundTitleGroup}>
          <RellyText variant="display" style={styles.roundTitle}>
            ROUND {roundNumber}
          </RellyText>
          {!canManage ? (
            <View style={styles.liveGamesPill}>
              <RellyText variant="bold" style={styles.liveGamesText}>Live Games</RellyText>
            </View>
          ) : null}
        </View>
        {canManage && (onAddGame || onReshuffle) ? (
          <View style={styles.roundActions}>
            {onAddGame ? (
              <PressBox disabled={isPending || isLocked} onPress={onAddGame} style={styles.actionBtn}>
                <RellyText variant="bold" style={styles.actionText}>+ Add Game</RellyText>
              </PressBox>
            ) : null}
            {onReshuffle ? (
              <PressBox disabled={isPending || isLocked} onPress={onReshuffle} style={styles.actionBtn}>
                <ShuffleIcon size={14} color={colors.ink} />
                <RellyText variant="bold" style={styles.actionText}>Reshuffle</RellyText>
              </PressBox>
            ) : null}
          </View>
        ) : null}
      </View>

      {!canManage && viewerState ? (
        <ViewerRoundCard
          state={viewerState}
          roundKey={matches[0]?.id ?? String(roundNumber)}
          showFirstServer={showFirstServer}
        />
      ) : null}

      {hasUtilityStrip ? (
        <View style={styles.utilityStrip}>
          <View style={styles.utilityRow}>
            <View style={styles.sittingRow}>
              <RellyText variant="bold" style={styles.sittingLabel}>Sitting:</RellyText>
              <RellyText variant="extrabold" style={styles.sittingNames} numberOfLines={1}>
                {sittingNames.length > 0 ? sittingNames.join(", ") : "None"}
              </RellyText>
            </View>
            <View style={styles.drawerToggles}>
              {playCountRows && playCountRows.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: openDrawer === "stats" }}
                  onPress={() => setOpenDrawer((prev) => (prev === "stats" ? null : "stats"))}
                >
                  <View style={[styles.drawerBtn, openDrawer === "stats" && styles.drawerBtnOn]}>
                    <RellyText variant="bold" style={[styles.drawerBtnText, openDrawer === "stats" && styles.drawerBtnTextOn]}>
                      Stats
                    </RellyText>
                    <View style={openDrawer === "stats" ? styles.chevronOpen : styles.chevronClosed}>
                      <ChevronDownIcon size={12} color={openDrawer === "stats" ? colors.accent : colors.ink} />
                    </View>
                  </View>
                </Pressable>
              ) : null}
              {upcomingProposal ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: openDrawer === "up_next" }}
                  onPress={() => setOpenDrawer((prev) => (prev === "up_next" ? null : "up_next"))}
                >
                  <View style={[styles.drawerBtn, openDrawer === "up_next" && styles.drawerBtnOn]}>
                    <View style={styles.upNextDot} />
                    <RellyText variant="bold" style={[styles.drawerBtnText, openDrawer === "up_next" && styles.drawerBtnTextOn]}>
                      Up Next (R{roundNumber + 1})
                    </RellyText>
                    <View style={openDrawer === "up_next" ? styles.chevronOpen : styles.chevronClosed}>
                      <ChevronDownIcon size={12} color={openDrawer === "up_next" ? colors.accent : colors.ink} />
                    </View>
                  </View>
                </Pressable>
              ) : null}
            </View>
          </View>

          {openDrawer === "stats" && playCountRows && playCountRows.length > 0 ? (
            <View style={styles.drawerBody}>
              <View style={styles.statsHead}>
                <RellyText variant="extrabold" style={[styles.statsHeadText, styles.flex]}>PLAYER</RellyText>
                <RellyText variant="extrabold" style={[styles.statsHeadText, styles.statsNum]}>PLAYED</RellyText>
                <RellyText variant="extrabold" style={[styles.statsHeadText, styles.statsNum]}>SAT</RellyText>
              </View>
              {playCountRows.map((row) => {
                const isViewer = Boolean(viewerPlayerId && row.playerId === viewerPlayerId);
                return (
                  <View key={row.playerId} style={[styles.statsRow, isViewer && styles.statsRowViewer]}>
                    <RellyText variant={isViewer ? "extrabold" : "bold"} style={[styles.statsName, styles.flex]} numberOfLines={1}>
                      {playerNames[row.playerId] ?? row.playerId}
                      {isViewer ? " (You)" : ""}
                    </RellyText>
                    <RellyText variant="bold" style={[styles.statsVal, styles.statsNum]}>{row.played}</RellyText>
                    <RellyText variant="bold" style={[styles.statsValMuted, styles.statsNum]}>{row.sat}</RellyText>
                  </View>
                );
              })}
            </View>
          ) : null}

          {openDrawer === "up_next" && upcomingProposal ? (
            <View style={styles.drawerBody}>
              <View style={styles.upNextHeader}>
                <RellyText variant="extrabold" style={styles.statsHeadText}>
                  ROUND {roundNumber + 1} LINEUP PREVIEW
                </RellyText>
                {onRerollUpcoming ? (
                  <Pressable accessibilityRole="button" hitSlop={8} onPress={onRerollUpcoming}>
                    <RellyText variant="extrabold" style={styles.rerollLink}>
                      Reroll R{roundNumber + 1}
                    </RellyText>
                  </Pressable>
                ) : null}
              </View>
              {upcomingProposal.courts.map((court, idx) => (
                <View key={court.courtNumber} style={[styles.upNextCourt, idx > 0 && styles.upNextCourtRule]}>
                  <RellyText style={styles.upNextText}>
                    <RellyText variant="extrabold" style={styles.upNextText}>Court {court.courtNumber}: </RellyText>
                    {court.team1.map((id) => playerNames[id] ?? id).join(" & ")} vs{" "}
                    {court.team2.map((id) => playerNames[id] ?? id).join(" & ")}
                  </RellyText>
                </View>
              ))}
              {upcomingProposal.sitting.length > 0 ? (
                <View style={styles.upNextSitting}>
                  <RellyText style={styles.upNextSittingText}>
                    <RellyText variant="bold" style={styles.upNextSittingText}>Sitting Next: </RellyText>
                    {upcomingProposal.sitting.map((id) => playerNames[id] ?? id).join(", ")}
                  </RellyText>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={styles.courtsList}>
        {matches.map((match) => (
          <CourtScoreCard
            key={match.id}
            match={match}
            viewerPlayerId={viewerPlayerId}
            canManage={canManage}
            isPending={isPending}
            isLocked={isLocked}
            showFirstServer={showFirstServer}
            scoreEntry={scoreEntry}
            onCancelMatch={onCancelMatch}
          />
        ))}
      </View>
    </View>
  );
}

function ViewerRoundCard({
  state,
  roundKey,
  showFirstServer,
}: {
  /** Tells rounds apart, so each one's drawing plays once. */
  readonly roundKey: string;
  readonly state: NonNullable<ViewerRoundState>;
  readonly showFirstServer: boolean;
}) {
  if (state.kind === "sitting") {
    return (
      <View style={[styles.viewerCard, styles.viewerSitting]}>
        <View style={styles.viewerBody}>
          <View style={styles.viewerText}>
            <RellyText variant="display" style={styles.viewerHeading}>YOU&apos;RE SITTING OUT</RellyText>
            <RellyText variant="bold" style={styles.viewerCopy}>
              Take a breather. You&apos;ll have priority when the next round is made.
            </RellyText>
          </View>
          <BenchScene onceKey={`bench:${roundKey}`} />
        </View>
      </View>
    );
  }
  const { match, team, partners, opponents } = state;
  const ownScore = team === 1 ? match.team1Score : match.team2Score;
  const otherScore = team === 1 ? match.team2Score : match.team1Score;
  const isFinal = match.status === "completed" && ownScore !== null && otherScore !== null;
  const firstServingTeam =
    showFirstServer && match.status !== "cancelled" && !isFinal ? getFirstServingTeam(match.id) : null;

  return (
    <View style={[styles.viewerCard, styles.viewerPlaying]}>
      <RellyText variant="display" style={styles.viewerHeading}>
        YOU&apos;RE ON COURT {match.courtNumber}
      </RellyText>
      <View style={styles.viewerBody}>
        <View style={[styles.viewerText, styles.viewerGrid]}>
          <View style={styles.viewerRow}>
            <RellyText variant="bold" style={styles.viewerKey}>With</RellyText>
            <RellyText variant="extrabold" style={styles.viewerVal}>
              {partners.length > 0 ? partners.join(" & ") : "Singles"}
            </RellyText>
          </View>
          <View style={styles.viewerRow}>
            <RellyText variant="bold" style={styles.viewerKey}>Vs</RellyText>
            <RellyText variant="extrabold" style={styles.viewerVal}>{opponents.join(" & ")}</RellyText>
          </View>
          {firstServingTeam ? (
            <View style={styles.viewerRow}>
              <RellyText variant="bold" style={styles.viewerKey}>Serve</RellyText>
              <RellyText variant="extrabold" style={styles.viewerVal}>
                {firstServingTeam === team ? "Your team serves first" : "Opponents serve first"}
              </RellyText>
            </View>
          ) : null}
        </View>
        {firstServingTeam ? (
          <ServeScene viewerServes={firstServingTeam === team} onceKey={`serve:${match.id}`} />
        ) : null}
        {isFinal ? <PaddleTapScene onceKey={`tap:${match.id}`} /> : null}
      </View>
      {match.status === "cancelled" ? (
        <RellyText variant="bold" style={styles.viewerFooter}>This game was cancelled by the organizer.</RellyText>
      ) : isFinal ? (
        <RellyText variant="extrabold" style={styles.viewerFooter}>
          Final · You {ownScore > otherScore ? "won" : "lost"} {ownScore}–{otherScore}
        </RellyText>
      ) : null}
    </View>
  );
}

function CourtScoreCard({
  match,
  viewerPlayerId,
  canManage,
  isPending,
  isLocked,
  showFirstServer,
  scoreEntry,
  onCancelMatch,
}: {
  readonly match: MatchScoreEntry;
  readonly viewerPlayerId: string | null;
  readonly canManage: boolean;
  readonly isPending: boolean;
  readonly isLocked: boolean;
  readonly showFirstServer: boolean;
  readonly scoreEntry: ScoreEntry;
  readonly onCancelMatch?: (match: MatchScoreEntry) => void;
}) {
  const scores = scoreEntry.scoresFor(match);
  const err = scoreEntry.fieldErrors[match.id];
  const isTie = isTiedScore(scores);
  const isCancelled = match.status === "cancelled";
  const isCompleted = match.status === "completed";
  const isSaving = isPending || scoreEntry.savingIds.has(match.id);
  const isQueued = scoreEntry.isQueued(match);
  const isSingles = match.team1Names.length === 1 && match.team2Names.length === 1;
  const firstServingTeam =
    showFirstServer && !isCancelled && !isCompleted ? getFirstServingTeam(match.id) : null;
  const { isT1Winner, isT2Winner } = getMatchWinnerState(scores);

  const renderTeamRow = (team: 1 | 2) => {
    const teamNames = team === 1 ? match.team1Names : match.team2Names;
    const teamIds = team === 1 ? match.team1PlayerIds : match.team2PlayerIds;
    const isViewer = Boolean(viewerPlayerId && teamIds?.includes(viewerPlayerId));
    const isServing = firstServingTeam === team;
    const scoreVal = team === 1 ? scores.team1 : scores.team2;
    const isWinner = (team === 1 ? isT1Winner : isT2Winner) && !isCancelled && !isTie;

    return (
      <View
        style={[
          styles.teamZone,
          team === 1 ? styles.team1Bg : styles.team2Bg,
          isWinner && isCompleted && !isCancelled
            ? styles.teamWinnerRing
            : isServing
              ? styles.teamServingRing
              : null,
        ]}
      >
        <View style={styles.teamInfo}>
          <RellyText variant="bold" style={styles.teamNames}>
            {teamNames.join(" & ")}
          </RellyText>
          {isViewer ? (
            <View style={styles.youPill}>
              <RellyText variant="extrabold" style={styles.youText}>YOU</RellyText>
            </View>
          ) : null}
          {isServing ? (
            <View style={styles.servePill}>
              <RellyText variant="bold" style={styles.serveText}>Serves first</RellyText>
            </View>
          ) : null}
        </View>

        <View style={styles.scoreControls}>
          {canManage ? (
            <TextInput
              value={scoreVal}
              onChangeText={(value) => scoreEntry.type(match, team === 1 ? "team1" : "team2", value)}
              onBlur={() => scoreEntry.finishTyping(match)}
              editable={!isCancelled && !isLocked}
              keyboardType="number-pad"
              placeholder="–"
              placeholderTextColor={colors.muted}
              accessibilityLabel={`Court ${match.courtNumber} Team ${team} score`}
              style={[styles.scoreInput, isCancelled && styles.scoreDisabled]}
            />
          ) : scoreVal ? (
            <View style={styles.readScoreBox}>
              <RellyText variant="display" style={styles.readScore}>{scoreVal}</RellyText>
            </View>
          ) : (
            <RellyText variant="bold" style={styles.inPlayText}>In Play</RellyText>
          )}

          {canManage && !isCancelled ? (
            <PressBox
              offset={0}
              disabled={isSaving || isLocked}
              accessibilityLabel={`Select Court ${match.courtNumber} Team ${team} as Winner`}
              onPress={() => scoreEntry.pickWinner(match, team)}
              style={[styles.winBtn, isWinner ? styles.winBtnActive : styles.winBtnIdle]}
            >
              <CrownIcon size={13} filled={isWinner} color={isWinner ? colors.accent : colors.ink} />
              <RellyText variant="bold" style={[styles.winText, isWinner && styles.winTextActive]}>
                {isWinner ? "Won" : "Win"}
              </RellyText>
            </PressBox>
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <View
      style={[
        styles.courtCard,
        isCancelled ? styles.courtCancelled : isCompleted ? styles.courtRecorded : null,
      ]}
    >
      <View style={styles.courtHeader}>
        <RellyText variant="display" style={styles.courtTitle}>
          COURT {match.courtNumber}
        </RellyText>
        <View style={styles.courtStatusGroup}>
          {isCancelled ? (
            <View style={styles.cancelledPill}>
              <RellyText variant="bold" style={styles.cancelledText}>
                {isSingles ? "Unrecorded" : "Cancelled"}
              </RellyText>
            </View>
          ) : null}
          {isSaving && !isCancelled ? (
            <View style={styles.savingPill}>
              <RellyText variant="bold" style={styles.savingText}>Saving…</RellyText>
            </View>
          ) : isQueued && !isCancelled ? (
            <View style={styles.savingPill}>
              <RellyText variant="bold" style={styles.savingText}>Waiting to send</RellyText>
            </View>
          ) : isCompleted && !isCancelled ? (
            <View style={styles.recordedPill}>
              <RellyText variant="bold" style={styles.recordedText}>✓ Recorded</RellyText>
            </View>
          ) : null}
          {canManage && !isCancelled && onCancelMatch ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel match"
              disabled={isSaving || isLocked}
              hitSlop={8}
              onPress={() => onCancelMatch(match)}
            >
              <RellyText variant="bold" style={[styles.cancelLink, (isSaving || isLocked) && styles.disabledOpacity]}>
                Cancel
              </RellyText>
            </Pressable>
          ) : null}
        </View>
      </View>

      <View style={styles.teamsStack}>
        {renderTeamRow(1)}
        {renderTeamRow(2)}
      </View>

      {isTie && !isCancelled && canManage && !err ? (
        <View style={styles.tieWarning} accessibilityRole="alert">
          <RellyText variant="bold" style={styles.warningText}>
            Pickleball matches cannot end in a tie. Change one of the scores.
          </RellyText>
        </View>
      ) : null}
      {err ? (
        <View style={styles.errorBanner} accessibilityRole="alert">
          <RellyText variant="bold" style={styles.warningText}>{err}</RellyText>
        </View>
      ) : null}

      {isCompleted && (match.startedAt || match.completedAt) ? (
        <View style={styles.timestamps}>
          {match.startedAt ? (
            <RellyText variant="bold" style={styles.timestampText}>
              <RellyText variant="extrabold" style={styles.timestampLabel}>Started: </RellyText>
              {formatClock(new Date(match.startedAt))}
            </RellyText>
          ) : null}
          {match.completedAt ? (
            <RellyText variant="bold" style={styles.timestampText}>
              <RellyText variant="extrabold" style={styles.timestampLabel}>Finished: </RellyText>
              {formatClock(new Date(match.completedAt))}
            </RellyText>
          ) : null}
        </View>
      ) : null}

      {scoreEntry.pickledMatchId === match.id && isCompleted && isPickleScore(match.team1Score, match.team2Score) ? (
        <View style={styles.pickleBanner}>
          <RellyText variant="extrabold" style={styles.pickleText}>
            11–0 Pickle! Clean sweep.
          </RellyText>
        </View>
      ) : null}
    </View>
  );
}

/** Sticky Round Progress bar for the organizer while a round is in play. */
export function RoundProgressBar({
  roundNumber,
  matches,
  scoreEntry,
  isPending,
  isQueued,
  confirmMatchups,
  onSaveAndStartNext,
}: {
  readonly roundNumber: number;
  readonly matches: readonly MatchScoreEntry[];
  readonly scoreEntry: ScoreEntry;
  readonly isPending: boolean;
  /** Finished on this phone, and not sent yet. */
  readonly isQueued: boolean;
  readonly confirmMatchups: boolean;
  readonly onSaveAndStartNext: () => void;
}) {
  const isSaving = scoreEntry.savingIds.size > 0;
  const hasScoreErrors = matches.some(
    (m) => Boolean(scoreEntry.fieldErrors[m.id]) || (m.status !== "cancelled" && isTiedScore(scoreEntry.scoresFor(m))),
  );
  const allReady = matches.length > 0 && matches.every((m) => m.status === "cancelled" || isValidScorePair(scoreEntry.scoresFor(m)));
  const disabled = !allReady || hasScoreErrors || isPending || isSaving || isQueued;
  const blocked = isPending || isSaving ? null : saveAndStartBlocker(matches, scoreEntry.scoresFor, hasScoreErrors);
  const needingCourts = matches
    .filter((m) => m.status !== "cancelled" && !isValidScorePair(scoreEntry.scoresFor(m)))
    .map((m) => m.courtNumber);
  const helper = roundProgressHelper(needingCourts, hasScoreErrors, roundNumber + 1);
  const courtsDone = matches.map((m) => m.status === "cancelled" || m.status === "completed" || isValidScorePair(scoreEntry.scoresFor(m)));
  const doneCount = courtsDone.filter(Boolean).length;

  return (
    <BottomActionBar>
      <View style={styles.progressInfo}>
        <View style={styles.progressTop}>
          <RellyText variant="extrabold" style={styles.progressLabel}>ROUND PROGRESS</RellyText>
          <View style={styles.progressPill}>
            <RellyText variant="bold" style={styles.progressPillText}>
              {doneCount} of {matches.length} done
            </RellyText>
          </View>
          <View style={styles.balls}>
            {courtsDone.map((done, idx) => (
              <View key={idx} style={[styles.ball, done && styles.ballDone]} />
            ))}
          </View>
        </View>
        <RellyText
          variant="bold"
          numberOfLines={1}
          style={[styles.progressHelper, !blocked && styles.progressReady]}
        >
          {isQueued ? `Round ${roundNumber + 1} starts when this round is sent.` : blocked ? helper : `All courts ready for Round ${roundNumber + 1}!`}
        </RellyText>
      </View>
      <Button
        label={confirmMatchups ? `Review R${roundNumber + 1} →` : `Save & Start R${roundNumber + 1} →`}
        size="sm"
        loading={isPending}
        disabled={disabled}
        onPress={onSaveAndStartNext}
        style={styles.advanceBtn}
      />
    </BottomActionBar>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  container: { gap: spacing.lg },
  roundHeader: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  roundTitleGroup: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  roundTitle: { fontSize: 28, lineHeight: 32, color: colors.ink },
  liveGamesPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
  },
  liveGamesText: { fontSize: 12, color: colors.ink },
  roundActions: { flexDirection: "row", alignItems: "center", gap: 6 },
  actionBtn: { minHeight: 40, gap: 6, paddingHorizontal: 12 },
  actionText: { fontSize: 12, color: colors.ink },
  viewerCard: {
    borderWidth: borders.heavy,
    borderColor: colors.ink,
    borderRadius: radii.card,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  viewerSitting: { backgroundColor: colors.white },
  viewerPlaying: { backgroundColor: colors.accent },
  viewerHeading: { fontSize: 28, lineHeight: 30, color: colors.ink },
  viewerCopy: { fontSize: 14, lineHeight: 20, color: tones.neutral800 },
  viewerBody: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  viewerText: { flexGrow: 1, flexShrink: 1, flexBasis: 144, gap: spacing.sm },
  viewerGrid: { gap: 4, marginTop: 4 },
  viewerRow: { flexDirection: "row", gap: 12 },
  viewerKey: { width: 44, fontSize: 14, color: tones.neutral800 },
  viewerVal: { flex: 1, fontSize: 14, color: colors.ink },
  viewerFooter: { fontSize: 14, color: colors.ink, marginTop: 4 },
  utilityStrip: {
    backgroundColor: colors.surface,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    overflow: "hidden",
  },
  utilityRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  sittingRow: { flexDirection: "row", alignItems: "center", gap: 6, flexGrow: 1, flexShrink: 1, minWidth: 180 },
  sittingLabel: { fontSize: 12, color: colors.mutedStrong },
  sittingNames: { flex: 1, fontSize: 12, color: colors.ink },
  drawerToggles: { flexDirection: "row", alignItems: "center", gap: 6 },
  chevronClosed: { transform: [{ rotate: "0deg" }] },
  chevronOpen: { transform: [{ rotate: "180deg" }] },
  drawerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  drawerBtnOn: { backgroundColor: colors.ink },
  drawerBtnText: { fontSize: 12, color: colors.ink },
  drawerBtnTextOn: { color: colors.accent },
  upNextDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent,
    borderWidth: 1,
    borderColor: colors.ink,
  },
  drawerBody: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
  },
  statsHead: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    paddingBottom: 4,
  },
  statsHeadText: { fontSize: 11, letterSpacing: 0.4, color: colors.muted },
  statsNum: { width: 52, textAlign: "right" },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  statsRowViewer: { backgroundColor: tones.accentTint, paddingHorizontal: 4, marginHorizontal: -4, borderRadius: 4 },
  statsName: { fontSize: 12, color: colors.ink },
  statsVal: { fontSize: 12, color: colors.ink },
  statsValMuted: { fontSize: 12, color: colors.mutedStrong },
  upNextHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
  rerollLink: { fontSize: 12, color: colors.ink, textDecorationLine: "underline" },
  upNextCourt: { paddingVertical: 5 },
  upNextCourtRule: { borderTopWidth: 1, borderTopColor: colors.divider },
  upNextText: { fontSize: 12, lineHeight: 17, color: tones.neutral800 },
  upNextSitting: { borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: 6, marginTop: 2 },
  upNextSittingText: { fontSize: 12, color: colors.mutedStrong },
  courtsList: { gap: spacing.lg },
  courtCard: {
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    padding: spacing.lg,
    gap: 10,
  },
  courtCancelled: { backgroundColor: tones.neutral100, borderColor: tones.neutral400, opacity: 0.6 },
  courtRecorded: { backgroundColor: tones.emerald50, borderColor: tones.emerald600 },
  courtHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  courtTitle: { fontSize: 22, lineHeight: 26, color: colors.ink },
  courtStatusGroup: { flexDirection: "row", alignItems: "center", gap: 8 },
  cancelledPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: tones.neutral200,
    borderWidth: 1,
    borderColor: tones.neutral400,
  },
  cancelledText: { fontSize: 11, color: tones.neutral700 },
  savingPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: colors.warning,
    borderWidth: 1,
    borderColor: colors.ink,
  },
  savingText: { fontSize: 12, color: colors.ink },
  recordedPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: tones.emerald100,
    borderWidth: 1,
    borderColor: tones.emerald700,
  },
  recordedText: { fontSize: 12, color: tones.emerald900 },
  cancelLink: { fontSize: 12, color: tones.red700, paddingHorizontal: 4, paddingVertical: 4 },
  disabledOpacity: { opacity: 0.4 },
  teamsStack: { gap: spacing.sm },
  teamZone: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radii.control,
  },
  team1Bg: { backgroundColor: colors.team1 },
  team2Bg: { backgroundColor: colors.team2 },
  teamWinnerRing: { borderWidth: 2, borderColor: colors.ink },
  teamServingRing: { borderWidth: 1, borderColor: colors.ink },
  teamInfo: { flex: 1, minWidth: 0, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  teamNames: { fontSize: 14, lineHeight: 19, color: colors.ink },
  youPill: { backgroundColor: colors.ink, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  youText: { fontSize: 10, color: colors.accent },
  servePill: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: tones.neutral400,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  serveText: { fontSize: 11, color: colors.ink },
  scoreControls: { flexDirection: "row", alignItems: "center", gap: 6 },
  scoreInput: {
    width: 48,
    minHeight: 36,
    paddingVertical: 4,
    paddingHorizontal: 4,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: 8,
    textAlign: "center",
    fontFamily: "BarlowCondensed_900Black",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  scoreDisabled: { opacity: 0.4 },
  readScoreBox: {
    width: 46,
    minHeight: 36,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: 8,
  },
  readScore: { textAlign: "center", fontSize: 18, lineHeight: 22, color: colors.ink },
  inPlayText: { fontSize: 12, fontStyle: "italic", color: colors.mutedStrong, paddingHorizontal: 4 },
  winBtn: { minHeight: 36, paddingHorizontal: 10, gap: 4, borderWidth: 1.5, borderRadius: 8 },
  winBtnIdle: { backgroundColor: colors.warning },
  winBtnActive: { backgroundColor: colors.ink },
  winText: { fontSize: 12, color: colors.ink },
  winTextActive: { color: colors.accent },
  tieWarning: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: colors.warning,
    borderWidth: 1.5,
    borderColor: colors.ink,
  },
  errorBanner: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: colors.danger,
    borderWidth: 1.5,
    borderColor: colors.ink,
  },
  warningText: { fontSize: 12, color: colors.ink },
  timestamps: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  timestampLabel: { fontSize: 12, color: tones.neutral700 },
  timestampText: { fontSize: 12, color: colors.mutedStrong },
  pickleBanner: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: colors.ink,
  },
  pickleText: { fontSize: 12, color: colors.ink, textAlign: "center" },
  progressInfo: { flex: 1, minWidth: 0, gap: 2 },
  progressTop: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  progressLabel: { fontSize: 11, letterSpacing: 0.4, color: colors.mutedStrong },
  progressPill: { backgroundColor: tones.neutral200, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  progressPillText: { fontSize: 11, color: colors.ink },
  balls: { flexDirection: "row", alignItems: "center", gap: 4 },
  ball: {
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.muted,
    backgroundColor: colors.white,
  },
  ballDone: { borderStyle: "solid", borderColor: colors.ink, backgroundColor: colors.accent },
  progressHelper: { fontSize: 12, color: tones.neutral700 },
  progressReady: { color: tones.emerald800 },
  advanceBtn: { minHeight: 44, paddingHorizontal: 14 },
});
