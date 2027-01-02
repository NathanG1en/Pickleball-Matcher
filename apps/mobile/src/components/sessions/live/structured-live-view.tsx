import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import type { SessionSnapshotResponse } from "@relly/api-client";
import { formatSessionDate, isPromptDismissed, mergeUiPreferences, type UiPreferencesPatch } from "@relly/core";
import { canonicalPairs } from "@relly/core/matchmaking/stay-together";
import type { MatchScoreEntry } from "@relly/core/rounds/score-entry";
import {
  buildScoreRows,
  inProgressMatches,
  matchTeamNames,
  sittingStayTogetherPlayer,
} from "@relly/core/sessions/live-session-view";
import { buildPlayCounts } from "@relly/core/sessions/play-count";
import { borders, colors, radii, spacing, tones } from "@relly/design-tokens";
import { MobileScrollIconButton, RellyText, Screen, SettingsIcon } from "@/components/ui";
import { SessionOutbox } from "@/components/offline/session-outbox";
import type { SessionSaves } from "@/hooks/use-offline-scores";
import { useAuth } from "@/lib/auth-context";
import type { LiveSnapshot } from "@/lib/live-session";
import type { SessionScoreDraftMap } from "@/lib/score-drafts";
import { ActiveSessionHeader, LiveSessionTopBar, SessionOptionsMenu, type SessionMenuHandlers } from "./live-header";
import { LineupActionBar, LineupProposalView, useLineupState } from "./lineup-view";
import {
  CancelMatchDialog,
  MyAttendanceSection,
  OverCapacityNotice,
  RoundConfirmDialog,
  WaitingForRoundCard,
} from "./live-dialogs";
import { PastRoundsSection } from "./past-rounds-section";
import { AddPickupGameDialog } from "./pickup-game-dialog";
import { ResultsEntryView, RoundProgressBar } from "./results-view";
import { SessionSettingsSheet } from "./settings-sheet";
import { useNextLineup } from "./use-next-lineup";
import { useRoundActions } from "./use-round-actions";
import { useScoreEntry, type ChangeDrafts } from "./use-score-entry";
import { useSessionSettings } from "./use-session-settings";
import { errorMessage, useSessionWrites } from "./use-session-writes";

/** Structured (matchmaking) live session: active round scoring, lineup setup, settings, and past rounds. */
export function StructuredLiveView({
  groupId,
  snapshot,
  saves,
  drafts,
  changeDrafts,
}: {
  readonly groupId: string;
  readonly snapshot: LiveSnapshot;
  readonly saves: SessionSaves;
  readonly drafts: SessionScoreDraftMap;
  readonly changeDrafts: ChangeDrafts;
}) {
  const router = useRouter();
  const { api } = useAuth();
  const queryClient = useQueryClient();
  const { session, players, attendance, startedRounds, viewer, pairSynergies } = snapshot;
  const sessionId = session.id;
  const canManage = viewer.canOrganize;

  const writes = useSessionWrites(groupId, sessionId);
  const lineup = useNextLineup(snapshot);
  const sessionName = session.name?.trim() || formatSessionDate(session.startedAt);

  const { playerNames, playerAccounts } = useMemo(() => {
    const names: Record<string, string> = {};
    const accounts: Record<string, string | null> = {};
    for (const p of players) {
      names[p.id] = p.name;
      accounts[p.id] = p.accountId ?? null;
    }
    return { playerNames: names, playerAccounts: accounts };
  }, [players]);

  const latestStarted = startedRounds.at(-1);
  const inProgressRound = latestStarted?.round.status === "started" ? latestStarted : null;
  const scoreRows = useMemo(() => buildScoreRows(latestStarted, playerNames), [latestStarted, playerNames]);
  const playCountRows = useMemo(
    () => (startedRounds.length > 0 ? buildPlayCounts(startedRounds, attendance) : undefined),
    [startedRounds, attendance],
  );

  const scoreEntry = useScoreEntry({
    groupId,
    sessionId,
    drafts,
    changeDrafts,
    writes,
    saves,
    describe: (match) => ({
      roundId: latestStarted?.round.id ?? "",
      title: `Round ${latestStarted?.round.roundNumber ?? 1} · Court ${match.courtNumber}`,
      sessionName,
    }),
  });

  const rounds = useRoundActions({
    snapshot,
    lineup,
    writes,
    saves,
    sessionName,
    scores: { rows: scoreRows, drafts, change: changeDrafts, entry: scoreEntry },
  });

  const settings = useSessionSettings(snapshot, writes, {
    allowed: rounds.canReturnToSetup,
    run: rounds.editLineup,
  });

  const [pickupOpen, setPickupOpen] = useState(false);
  const [matchPendingCancel, setMatchPendingCancel] = useState<MatchScoreEntry | null>(null);
  const [myAttPending, setMyAttPending] = useState(false);
  const [myAttError, setMyAttError] = useState<string | null>(null);

  const viewerAttendance = viewer.playerId
    ? attendance.find((a) => a.playerId === viewer.playerId) ?? null
    : null;

  const setMyAttendance = async (present: boolean) => {
    setMyAttPending(true);
    setMyAttError(null);
    try {
      await api.sessions.setMyAttendance(groupId, sessionId, present);
      await writes.refresh();
    } catch (failure) {
      setMyAttError(errorMessage(failure, "Couldn't update your attendance. Please try again."));
    } finally {
      setMyAttPending(false);
    }
  };

  const savePreferences = (patch: UiPreferencesPatch) => {
    const queryKey = ["session", groupId, sessionId];
    queryClient.setQueryData<SessionSnapshotResponse>(queryKey, (current) =>
      current
        ? {
            ...current,
            viewer: {
              ...current.viewer,
              uiPreferences: mergeUiPreferences(current.viewer.uiPreferences, patch),
            },
          }
        : current,
    );
    void api.profile
      .updateUiPreferences(patch)
      .then(({ uiPreferences }) => {
        queryClient.setQueryData<SessionSnapshotResponse>(queryKey, (current) =>
          current ? { ...current, viewer: { ...current.viewer, uiPreferences } } : current,
        );
      })
      .catch(() => {
        void writes.refresh();
      });
  };

  const uiPrefs = viewer.uiPreferences;
  const skipManualEditPrompts = isPromptDismissed(uiPrefs, "manual_edit");
  const stayTogetherSitter = sittingStayTogetherPlayer(lineup.proposal, session, attendance);
  const draftContext = `${session.version}:${lineup.nextRoundNumber}:${JSON.stringify(canonicalPairs(session.stayTogetherPairs ?? []))}`;
  const activeProposal = !inProgressRound ? lineup.proposal : null;
  const restoredEdits = lineup.edits && lineup.edits.context === draftContext ? lineup.edits.lineup : null;

  const menuHandlers: SessionMenuHandlers = {
    groupId,
    snapshot,
    playerNames,
    latestRoundNumber: latestStarted?.round.roundNumber,
    onOpenSettings: () => settings.open("attendance"),
    onEditLineup: inProgressRound ? rounds.askEditLineup : undefined,
    onUndoLatestRound: latestStarted ? () => rounds.ask("undo") : undefined,
    onEndSession: () => rounds.ask("end"),
    onDeleted: () => {
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      void queryClient.invalidateQueries({ queryKey: ["groups"] });
      router.replace({ pathname: "/g/[groupId]", params: { groupId } });
    },
    onDuplicated: (newSessionId) => {
      router.push({ pathname: "/g/[groupId]/sessions/[sessionId]", params: { groupId, sessionId: newSessionId } });
    },
    writes,
  };

  return (
    <View style={styles.page}>
      <Screen
        scrollHeader={{
          align: "center",
          onBack: () => router.back(),
          backLabel: "Back to group",
          title: inProgressRound
            ? `Round ${inProgressRound.round.roundNumber}`
            : session.name || `Round ${lineup.nextRoundNumber}`,
          rightSlot: canManage ? (
            <>
              <MobileScrollIconButton
                accessibilityLabel="Open session settings"
                onPress={() => settings.open("attendance")}
              >
                <SettingsIcon size={16} color={colors.ink} />
              </MobileScrollIconButton>
              <SessionOptionsMenu handlers={menuHandlers} compact />
            </>
          ) : undefined,
        }}
      >
        <LiveSessionTopBar onBack={() => router.back()} handlers={menuHandlers} />

        <SessionOutbox saves={saves} />

        {writes.toast ? (
          <View style={styles.toastBanner} accessibilityRole="alert">
            <RellyText variant="bold" style={styles.toastText}>{writes.toast}</RellyText>
          </View>
        ) : null}

        <ActiveSessionHeader
          groupId={groupId}
          groupName={snapshot.groupName}
          sessionId={sessionId}
          sessionName={session.name ?? null}
          startedAt={session.startedAt}
          canEdit={canManage}
          writes={writes}
        />

        {canManage ? <OverCapacityNotice settings={settings} isPending={writes.isPending} /> : null}

        {!activeProposal && lineup.proposalError && !writes.error && !settings.needsFewerCourts ? (
          <View style={styles.amberBanner} accessibilityRole="alert">
            <RellyText variant="bold" style={styles.noticeText}>{lineup.proposalError}</RellyText>
          </View>
        ) : null}

        {stayTogetherSitter ? (
          <View style={styles.amberBanner}>
            <RellyText variant="bold" style={styles.noticeText}>
              {playerNames[stayTogetherSitter] ?? stayTogetherSitter} is sitting out this round. Stay Together resumes later.
            </RellyText>
          </View>
        ) : null}

        {writes.error ? (
          <View style={styles.errorBanner} accessibilityRole="alert">
            <RellyText variant="extrabold" style={styles.noticeText}>{writes.error}</RellyText>
          </View>
        ) : null}

        {inProgressRound ? (
          <ResultsEntryView
            roundNumber={inProgressRound.round.roundNumber}
            matches={scoreRows}
            sittingNames={inProgressRound.sits.map((s) => playerNames[s.playerId] ?? s.playerId)}
            sittingPlayerIds={inProgressRound.sits.map((s) => s.playerId)}
            playerNames={playerNames}
            viewerPlayerId={viewer.playerId}
            canManage={canManage}
            isPending={writes.isPending}
            isLocked={rounds.isRoundQueued}
            showFirstServer={uiPrefs.showFirstServer}
            upcomingProposal={canManage ? lineup.upcoming : null}
            playCountRows={playCountRows}
            scoreEntry={scoreEntry}
            onAddGame={canManage ? () => setPickupOpen(true) : undefined}
            onReshuffle={canManage ? () => rounds.ask("reshuffle") : undefined}
            onRerollUpcoming={canManage ? lineup.rerollUpcoming : undefined}
            onCancelMatch={canManage ? setMatchPendingCancel : undefined}
          />
        ) : activeProposal ? (
          <LineupStage
            key={`${draftContext}:${activeProposal.seed}`}
            roundNumber={lineup.nextRoundNumber}
            proposal={activeProposal}
            restoredEdits={restoredEdits}
            onPersistEdits={(next) => lineup.saveEdits(draftContext, next)}
            playerNames={playerNames}
            playerAccounts={playerAccounts}
            pairSynergies={pairSynergies}
            viewerPlayerId={viewer.playerId}
            canManage={canManage}
            isPending={writes.isPending}
            variety={lineup.variety}
            showFirstServer={uiPrefs.showFirstServer}
            skipManualEditPrompts={skipManualEditPrompts}
            playCountRows={playCountRows}
            onChangeVariety={(v) => rounds.reshuffleProposal(v)}
            onAddGame={() => setPickupOpen(true)}
            onDismissManualEditPrompts={() => savePreferences({ dismissPrompt: "manual_edit" })}
          />
        ) : (
          <WaitingForRoundCard
            canManage={canManage}
            nextRoundNumber={lineup.nextRoundNumber}
            isPending={writes.isPending}
            onGenerate={() => rounds.reshuffleProposal()}
            onAddGame={() => setPickupOpen(true)}
          />
        )}

        {!canManage && viewerAttendance ? (
          <MyAttendanceSection
            viewerAttendance={viewerAttendance}
            isPending={myAttPending}
            error={myAttError}
            onSetPresent={(present) => void setMyAttendance(present)}
          />
        ) : null}

        <PastRoundsSection
          groupId={groupId}
          sessionId={sessionId}
          rounds={startedRounds}
          courtCount={session.courtCount}
          playerNames={playerNames}
          viewerPlayerId={viewer.playerId}
          canManage={canManage}
          writes={writes}
        />
      </Screen>

      {canManage && inProgressRound ? (
        <RoundProgressBar
          roundNumber={inProgressRound.round.roundNumber}
          matches={scoreRows}
          scoreEntry={scoreEntry}
          isPending={writes.isPending}
          isQueued={rounds.isRoundQueued}
          confirmMatchups={uiPrefs.confirmMatchups}
          onSaveAndStartNext={rounds.saveAndStartNext}
        />
      ) : null}

      {canManage && activeProposal ? (
        <LineupStickyBar
          key={`bar:${draftContext}:${activeProposal.seed}`}
          roundNumber={lineup.nextRoundNumber}
          proposal={activeProposal}
          restoredEdits={restoredEdits}
          onPersistEdits={(next) => lineup.saveEdits(draftContext, next)}
          isPending={writes.isPending}
          confirmMatchups={uiPrefs.confirmMatchups}
          skipManualEditPrompts={skipManualEditPrompts}
          onReshuffle={() => rounds.reshuffleProposal()}
          onStart={rounds.startRound}
          onDismissManualEditPrompts={() => savePreferences({ dismissPrompt: "manual_edit" })}
        />
      ) : null}

      <SessionSettingsSheet
        snapshot={snapshot}
        settings={settings}
        writes={writes}
        onSavePreferences={savePreferences}
      />

      {canManage ? (
        <AddPickupGameDialog
          visible={pickupOpen}
          onClose={() => setPickupOpen(false)}
          groupId={groupId}
          sessionId={sessionId}
          players={players}
          attendance={attendance}
          activeRound={inProgressRound}
          activeProposal={activeProposal}
          writes={writes}
        />
      ) : null}

      <CancelMatchDialog
        match={matchPendingCancel}
        onClose={() => setMatchPendingCancel(null)}
        onConfirm={(matchId) => void rounds.cancelMatch(matchId)}
      />

      <RoundConfirmDialog
        pending={rounds.pendingConfirm}
        disabled={writes.isPending}
        roundNumber={latestStarted?.round.roundNumber}
        sessionType={session.type ?? null}
        inProgressMatches={inProgressMatches(startedRounds, scoreEntry.savingIds)}
        teamNames={(match) => matchTeamNames(startedRounds, match, playerNames)}
        savedScores={rounds.savedScores}
        pickupGames={rounds.pickupGames}
        onClose={rounds.cancelConfirm}
        onConfirm={rounds.confirm}
      />
    </View>
  );
}

/** Keeps lineup edit state synced between the scrolling view and the sticky bottom bar. */
function LineupStage({
  proposal,
  restoredEdits,
  onPersistEdits,
  ...props
}: Omit<Parameters<typeof LineupProposalView>[0], "state"> & {
  readonly restoredEdits: Parameters<typeof useLineupState>[0]["savedLineup"];
  readonly onPersistEdits: Parameters<typeof useLineupState>[0]["onPersist"];
}) {
  const state = useLineupState({ proposal, savedLineup: restoredEdits, onPersist: onPersistEdits });
  return <LineupProposalView proposal={proposal} state={state} {...props} />;
}

function LineupStickyBar({
  proposal,
  restoredEdits,
  onPersistEdits,
  ...props
}: Omit<Parameters<typeof LineupActionBar>[0], "state"> & {
  readonly proposal: Parameters<typeof useLineupState>[0]["proposal"];
  readonly restoredEdits: Parameters<typeof useLineupState>[0]["savedLineup"];
  readonly onPersistEdits: Parameters<typeof useLineupState>[0]["onPersist"];
}) {
  const state = useLineupState({ proposal, savedLineup: restoredEdits, onPersist: onPersistEdits });
  return <LineupActionBar state={state} {...props} />;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  toastBanner: {
    padding: spacing.md,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: colors.ink,
  },
  toastText: { fontSize: 13, color: colors.accent },
  amberBanner: {
    padding: spacing.md,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: tones.amber50,
  },
  errorBanner: {
    padding: spacing.md,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: colors.danger,
  },
  noticeText: { fontSize: 13, lineHeight: 18, color: colors.ink },
});
