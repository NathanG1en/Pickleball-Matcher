"use client";

import React, { useState, useEffect, useMemo, useReducer, useTransition } from "react";
import { canonicalPairs } from "@/lib/matchmaking/stay-together";
import { useRouter } from "next/navigation";
import type { ResolvedUiPreferences } from "@/lib/preferences/ui-preferences";
import { CurrentRoundView } from "@/components/rounds/current-round";
import { ResultsEntryView, type MatchScoreEntry, type ScoreDrafts } from "@/components/results/results-entry";
import { isStaleSessionError } from "@/lib/sessions/stale-session";
import { MOBILE_SCROLL_ICON_BUTTON_CLASS, Toast } from "@/components/ui";
import { GearIcon } from "@/components/ui/icons";
import { SessionOptionsMenu } from "@/components/sessions/session-options-menu";
import { SessionScrollHeader } from "@/components/sessions/session-scroll-header";
import { formatRegularSessionScrollHeader } from "@/lib/ui/mobile-scroll-header";
import { usePinnedPlayerIds } from "@/components/players/pinned-players";
import type {
  AttendanceRecord,
  PartnerRequestRecord,
  PlayerRecord,
  RoundProposal,
  SessionRecord,
  StartedRoundRecord,
} from "@/lib/domain/types";
import { CompletedSessionView } from "@/components/sessions/completed-session-view";
import { liveSessionReducer } from "@/lib/rounds/live-session-reducer";
import { useSessionUiPreferences } from "@/components/sessions/use-session-ui-preferences";
import { HistoricalMatchCard } from "@/components/sessions/historical-match-card";
import { PastRoundsSection } from "@/components/sessions/past-rounds-section";
import { AddPickupGameModal } from "@/components/sessions/add-pickup-game-modal";
import type { SessionSettingsTab } from "@/components/sessions/settings/session-settings-modal";
import { lineupDraftKey } from "@/lib/rounds/lineup-draft";
import type { PairSynergiesMap } from "@/lib/synergy/lineup";
import { formatSessionDate } from "@/lib/utils/date";
import { useHydrated } from "@/lib/utils/hydration";
import { buildPlayCounts } from "@/lib/sessions/play-count";
import { useLiveSessionSync } from "@/lib/sessions/use-live-session-sync";
import {
  buildScoreRows,
  countUnsavedScores,
  inProgressMatches,
  matchTeamNames,
  sessionResultsText,
  sittingStayTogetherPlayer,
} from "@/lib/sessions/live-session-view";
import { useNextLineup } from "@/components/sessions/live/use-next-lineup";
import { usePersistedScoreDrafts } from "@/components/sessions/live/use-persisted-score-drafts";
import { useSessionSettings } from "@/components/sessions/live/use-session-settings";
import { useAttendanceEditor } from "@/components/sessions/live/use-attendance-editor";
import { useRoundActions } from "@/components/sessions/live/use-round-actions";
import { useHistoricalMatchEdit } from "@/components/sessions/live/use-historical-match-edit";
import { MyAttendanceSection, useMyAttendance } from "@/components/sessions/live/my-attendance-section";
import { LiveSessionTopBar } from "@/components/sessions/live/live-session-top-bar";
import { ActiveSessionHeader } from "@/components/sessions/live/active-session-header";
import { OverCapacityNotice } from "@/components/sessions/live/over-capacity-notice";
import { WaitingForRoundCard } from "@/components/sessions/live/waiting-for-round-card";
import { CancelMatchDialog, RoundConfirmDialog } from "@/components/sessions/live/live-session-confirm-dialogs";
import { LiveSessionSettings } from "@/components/sessions/live/live-session-settings";

export type { SessionSettingsTab } from "@/components/sessions/settings/session-settings-modal";

export interface SessionManagerClientProps {
  readonly groupId: string;
  readonly groupName?: string;
  readonly session: SessionRecord;
  readonly players: readonly PlayerRecord[];
  readonly attendance?: readonly AttendanceRecord[];
  readonly startedRounds: readonly StartedRoundRecord[];
  readonly initialProposal: RoundProposal | null;
  readonly partnerRequests?: readonly PartnerRequestRecord[];
  readonly initialProposalError?: string | null;
  readonly canManage?: boolean;
  readonly canReviseCompletedSession?: boolean;
  readonly currentViewerPlayerId?: string | null;
  readonly pairSynergies?: PairSynergiesMap;
  readonly isOrganizer?: boolean;
  readonly isHost?: boolean;
  readonly isFromProfile?: boolean;
  readonly initialOpenSettingsModal?: boolean;
  readonly initialSettingsModalTab?: SessionSettingsTab;
  readonly initialAddGuestOpen?: boolean;
  readonly initialUiPreferences?: ResolvedUiPreferences | null;
}

/** One empty list, so a missing attendance prop keeps the same identity between renders. */
const NO_ATTENDANCE: readonly AttendanceRecord[] = [];

/** Downloads text as a file. */
function downloadText(fileName: string, text: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function SessionManagerClient({
  groupId,
  groupName,
  session: serverSession,
  players: serverPlayers,
  attendance: serverAttendance = NO_ATTENDANCE,
  startedRounds: serverStartedRounds,
  initialProposal,
  partnerRequests = [],
  initialProposalError = null,
  canManage = true,
  canReviseCompletedSession = false,
  currentViewerPlayerId = null,
  pairSynergies = {},
  isOrganizer = false,
  isHost = false,
  isFromProfile = false,
  initialOpenSettingsModal = false,
  initialSettingsModalTab,
  initialAddGuestOpen = false,
  initialUiPreferences = null,
}: SessionManagerClientProps) {
  const router = useRouter();
  const isHydrated = useHydrated();

  // Players watching a live session follow the organizer's round changes, scores,
  // and session end without reloading: the poll's changes replace the server render's
  // values in place (#233). Organizers already refresh after their own actions, and
  // polling under them could disturb score drafts mid-entry (#286).
  const { session, players, attendance, startedRounds } = useLiveSessionSync({
    enabled: !canManage,
    groupId,
    server: { session: serverSession, players: serverPlayers, attendance: serverAttendance, startedRounds: serverStartedRounds },
  });

  const [prevPlayers, setPrevPlayers] = useState(players);
  const [sessionPlayers, setSessionPlayers] = useState(players);
  if (players !== prevPlayers) {
    setPrevPlayers(players);
    setSessionPlayers(players);
  }

  const [successToast, setSuccessToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setSuccessToast(msg);
  };
  useEffect(() => {
    if (!successToast) return;
    const timeoutId = setTimeout(() => {
      setSuccessToast(null);
    }, 3000);
    return () => clearTimeout(timeoutId);
  }, [successToast]);

  const pinnedPlayerIds = usePinnedPlayerIds(groupId, sessionPlayers);

  const [prevSession, setPrevSession] = useState(session);
  // The round lifecycle: session, rounds, attendance, next lineup and unsaved scores (#233).
  const [live, dispatch] = useReducer(liveSessionReducer, null, () => ({
    session,
    rounds: startedRounds,
    attendance,
    proposal: null,
    drafts: {},
  }));
  const currentSession = live.session;
  const localStartedRounds = live.rounds;
  const currentAttendance = live.attendance;
  const scoreDrafts: ScoreDrafts = live.drafts;
  const [sessionName, setSessionName] = useState(session.name ?? null);
  if (session !== prevSession) {
    setPrevSession(session);
    dispatch({ type: "serverSessionArrived", session });
    setSessionName(session.name ?? null);
  }

  const formattedDate = isHydrated ? formatSessionDate(session.startedAt) : "";
  const initialSessionName = sessionName || formattedDate;

  const [prevInitialProposal, setPrevInitialProposal] = useState(initialProposal);
  if (initialProposal !== prevInitialProposal) {
    setPrevInitialProposal(initialProposal);
    dispatch({ type: "serverProposalArrived" });
  }

  const [savingMatchIds, setSavingMatchIds] = useState<Set<string>>(() => new Set());
  const [prevAttendance, setPrevAttendance] = useState(attendance);
  // Set when the server rejected a stale lineup; cleared once fresh attendance arrives.
  const [isAwaitingFreshLineup, setIsAwaitingFreshLineup] = useState(false);
  if (attendance !== prevAttendance) {
    setPrevAttendance(attendance);
    dispatch({ type: "serverAttendanceArrived", attendance });
    setIsAwaitingFreshLineup(false);
  }

  const [prevStartedRounds, setPrevStartedRounds] = useState(startedRounds);
  if (startedRounds !== prevStartedRounds) {
    dispatch({ type: "serverRoundsArrived", previous: prevStartedRounds, rounds: startedRounds, savingMatchIds });
    setPrevStartedRounds(startedRounds);
  }

  const [isActionPending, setIsPending] = useState(false);
  const [isGeneratingRound, startGeneratingRound] = useTransition();
  const [isCourtConfigPending, startCourtConfigTransition] = useTransition();
  const [isRequestPending, setRequestPending] = useState(false);
  const isPending = isActionPending || isGeneratingRound || isCourtConfigPending || isRequestPending || isAwaitingFreshLineup;
  const [error, setRawError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const setError = (message: string | null) => {
    if (message && isStaleSessionError(message)) {
      setRawError(null);
      dispatch({ type: "draftsCleared" });
      setFieldErrors({});
      showToast("Session updated — syncing latest changes…");
      router.refresh();
      return;
    }
    setRawError(message);
  };
  const reportStaleLineup = (message: string) => {
    setRawError(`${message.replace(/ Refresh the lineup before starting\.$/, "")} The lineup has been updated, so check it and try again.`);
    // Hold the start buttons until the refreshed attendance lands, so a quick retry
    // can't resend the same stale lineup. The timeout is a safety net.
    setIsAwaitingFreshLineup(true);
    router.refresh();
    setTimeout(() => setIsAwaitingFreshLineup(false), 8_000);
  };

  const [showAddPickupModal, setShowAddPickupModal] = useState(false);
  const [matchPendingCancel, setMatchPendingCancel] = useState<MatchScoreEntry | null>(null);
  const preferences = useSessionUiPreferences(groupId, initialUiPreferences);
  const { confirmMatchups, showFirstServer, skipManualEditPrompts } = preferences;

  const presentCount = currentAttendance.filter((a) => a.leftRound === null).length;

  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        router.refresh();
      }
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, [router]);

  const { playerNames, playerAccounts } = useMemo(() => {
    const names: Record<string, string> = {};
    const accounts: Record<string, string | null> = {};
    for (const p of sessionPlayers) {
      names[p.id] = p.name;
      accounts[p.id] = p.accountId ?? null;
    }
    return { playerNames: names, playerAccounts: accounts };
  }, [sessionPlayers]);

  const latestStarted = localStartedRounds.at(-1);
  const isRoundInProgress = Boolean(latestStarted && latestStarted.round.status === "started");
  const inProgressRound = isRoundInProgress && latestStarted ? latestStarted : null;

  usePersistedScoreDrafts({
    enabled: canManage && isRoundInProgress,
    isHydrated,
    latestStarted,
    drafts: scoreDrafts,
    dispatch,
  });

  const lineup = useNextLineup({
    sessionId: session.id,
    canManage,
    currentSession,
    sessionPlayers,
    currentAttendance,
    rounds: localStartedRounds,
    latestStarted,
    isRoundInProgress,
    regeneratedProposal: live.proposal,
    initialProposal,
  });
  const { activeProposal, preGeneratedProposal, matchmakingVariety } = lineup;

  // Convert started round matches to MatchScoreEntry
  const scoreEntries = buildScoreRows(latestStarted, playerNames);
  const unsavedScoreCount = isRoundInProgress ? countUnsavedScores(scoreEntries, scoreDrafts) : 0;
  const hasUnsavedScores = unsavedScoreCount > 0;

  // Saved scores and pickup games in the latest round; Edit Lineup clears them, so it asks first.
  const latestRoundSavedScores = latestStarted?.matches.filter((m) => m.status === "completed").length ?? 0;
  const latestRoundPickupGames = latestStarted?.matches.filter((m) => m.courtNumber > currentSession.courtCount).length ?? 0;
  // After a player leaves mid-round, the round can go back to setup when nothing would be lost.
  const canReturnToSetup = Boolean(
    canManage && inProgressRound && latestRoundSavedScores === 0 && !hasUnsavedScores && latestRoundPickupGames === 0,
  );

  const settings = useSessionSettings({
    groupId,
    currentSession,
    presentCount,
    canManage,
    initialOpen: initialOpenSettingsModal,
    initialTab: initialSettingsModalTab,
    dispatch,
    setError,
    setIsPending,
    startCourtConfigTransition,
    showToast,
    canReturnToSetup,
    returnToSetup: () => rounds.performEditLineup(),
  });

  const attendanceEditor = useAttendanceEditor({
    groupId,
    currentSession,
    sessionPlayers,
    setSessionPlayers,
    currentAttendance,
    pinnedPlayerIds,
    inProgressRound,
    canReturnToSetup,
    initialAddGuestOpen,
    dispatch,
    setError,
    setIsPending,
    showToast,
    noteAttendanceChanged: settings.noteAttendanceChanged,
  });

  const rounds = useRoundActions({
    groupId,
    canManage,
    currentSession,
    rounds: localStartedRounds,
    latestStarted,
    isRoundInProgress,
    currentAttendance,
    sessionPlayers,
    scoreRows: scoreEntries,
    scoreDrafts,
    hasUnsavedScores,
    latestRoundSavedScores,
    latestRoundPickupGames,
    confirmMatchups,
    lineup,
    isPending,
    dispatch,
    setError,
    reportStaleLineup,
    setFieldErrors,
    setIsPending,
    startGeneratingRound,
    setSavingMatchIds,
    clearPendingReturnToSetup: settings.clearPendingReturnToSetup,
  });

  const historical = useHistoricalMatchEdit({
    groupId,
    sessionId: currentSession.id,
    dispatch,
    setError,
    setIsPending,
  });

  const myAttendance = useMyAttendance({
    groupId,
    sessionId: currentSession.id,
    viewerPlayerId: currentViewerPlayerId,
    dispatch,
  });
  const viewerAttendance = currentViewerPlayerId
    ? currentAttendance.find((record) => record.playerId === currentViewerPlayerId) ?? null
    : null;

  const handleShareSession = () => {
    if (typeof window === "undefined") return;
    const url = window.location.href;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(url).catch(() => {});
    }
  };

  const handleExportResults = () => {
    if (typeof window === "undefined") return;
    const title = sessionName || formatSessionDate(currentSession.startedAt);
    downloadText(
      `session-${currentSession.id}-results.txt`,
      sessionResultsText(groupName, title, localStartedRounds, playerNames),
    );
  };

  const handleScoreChange = (matchId: string, team: "team1" | "team2", value: string) => {
    const match = scoreEntries.find((entry) => entry.id === matchId);
    if (!match) return;
    dispatch({ type: "draftChanged", match, team, value });
  };

  const isCompletedSession = currentSession.status === "completed";
  const canEditSessionName = Boolean(canManage || isOrganizer || isHost);
  const stayTogetherSitter = sittingStayTogetherPlayer(activeProposal, currentSession, currentAttendance);
  const scrollHeader = formatRegularSessionScrollHeader({
    isCompleted: isCompletedSession,
    currentRoundNumber: inProgressRound?.round.roundNumber ?? latestStarted?.round.roundNumber ?? null,
    sessionName,
    groupName,
    presentCount,
  });

  const renderHistoricalMatch = (round: StartedRoundRecord, match: StartedRoundRecord["matches"][number]) => (
    <HistoricalMatchCard
      key={match.id}
      round={round}
      match={match}
      courtCount={session.courtCount}
      playerNames={playerNames}
      currentViewerPlayerId={currentViewerPlayerId}
      canManage={canManage}
      canRevise={isCompletedSession && canReviseCompletedSession}
      isPending={isPending}
      isEditing={historical.editingMatchId === match.id}
      scores={historical.scores}
      onScoresChange={historical.setScores}
      onStartEdit={() => historical.startEdit(match)}
      onSave={() => historical.save(match.id, match.version)}
      onCancelMatch={() => historical.cancelMatch(match.id, match.version)}
      onClose={historical.stopEdit}
    />
  );

  const renderRoundStage = () => {
    const playCountRows =
      currentSession.status === "active" && localStartedRounds.length > 0
        ? buildPlayCounts(localStartedRounds, currentAttendance)
        : undefined;
    const nextRoundNumber = (latestStarted?.round.roundNumber ?? 0) + 1;
    if (inProgressRound) {
      return (
        <ResultsEntryView
          pickledMatchId={rounds.pickledMatchId}
          roundId={inProgressRound.round.id}
          roundNumber={inProgressRound.round.roundNumber}
          courtCount={currentSession.courtCount}
          sittingNames={inProgressRound.sits.map((s) => playerNames[s.playerId] ?? s.playerId)}
          sittingPlayerIds={inProgressRound.sits.map((s) => s.playerId)}
          viewerPlayerId={currentViewerPlayerId}
          matches={scoreEntries}
          fieldErrors={fieldErrors}
          isPending={isPending}
          savingMatchIds={savingMatchIds}
          onSubmitResult={canManage ? rounds.saveResult : undefined}
          onCancelMatch={canManage ? (matchId) => setMatchPendingCancel(scoreEntries.find((m) => m.id === matchId) ?? null) : undefined}
          onNextRound={canManage ? rounds.nextRound : undefined}
          onReshuffleRound={canManage ? rounds.requestReshuffle : undefined}
          onRerollUpcoming={canManage ? lineup.rerollUpcoming : undefined}
          isGeneratingRound={isGeneratingRound}
          canManage={canManage}
          scoreDrafts={scoreDrafts}
          onScoreChange={handleScoreChange}
          hasUnsavedScores={hasUnsavedScores}
          unsavedScoreCount={unsavedScoreCount}
          onAddGame={canManage ? () => setShowAddPickupModal(true) : undefined}
          onSaveAllScores={canManage ? rounds.saveAllScores : undefined}
          onSaveAndStartNextRound={canManage ? rounds.saveAndStartNextRound : undefined}
          upcomingProposal={canManage && isHydrated ? preGeneratedProposal : null}
          playerNames={playerNames}
          confirmMatchups={confirmMatchups}
          playCountRows={playCountRows}
          showFirstServer={showFirstServer}
        />
      );
    }
    if (activeProposal) {
      return (
        <CurrentRoundView
          draftKey={lineupDraftKey(session.id)}
          draftContext={`${currentSession.version}:${nextRoundNumber}:${JSON.stringify(canonicalPairs(currentSession.stayTogetherPairs ?? []))}`}
          round={{
            id: `proposal_${activeProposal.seed}`,
            roundNumber: nextRoundNumber,
            status: "proposed",
            seed: activeProposal.seed,
          }}
          courts={activeProposal.courts.map((c) => ({
            courtNumber: c.courtNumber,
            team1: c.team1,
            team2: c.team2,
          }))}
          sittingPlayerIds={activeProposal.sitting}
          playerNames={playerNames}
          playerAccounts={playerAccounts}
          isPending={isPending}
          currentViewerPlayerId={currentViewerPlayerId}
          pairSynergies={pairSynergies}
          isOrganizer={isOrganizer}
          isGeneratingRound={isGeneratingRound}
          canRegenerate={Boolean(canManage)}
          onRegenerate={canManage ? () => rounds.regenerate() : undefined}
          onStartRound={canManage ? rounds.startRound : undefined}
          canManage={canManage}
          matchmakingVariety={matchmakingVariety}
          onChangeMatchmakingVariety={rounds.changeVariety}
          onAddGame={canManage ? () => setShowAddPickupModal(true) : undefined}
          showFirstServer={showFirstServer}
          confirmMatchups={confirmMatchups}
          skipManualEditPrompts={skipManualEditPrompts}
          onDismissManualEditPrompts={() => preferences.setManualEditPrompts(false)}
          playCountRows={playCountRows}
        />
      );
    }
    return (
      <WaitingForRoundCard
        canManage={canManage}
        nextRoundNumber={nextRoundNumber}
        isPending={isPending}
        isGeneratingRound={isGeneratingRound}
        onGenerate={() => rounds.regenerate()}
        onAddGame={() => setShowAddPickupModal(true)}
      />
    );
  };

  return (
    <div className={`space-y-6 text-black min-w-0 w-full ${!isCompletedSession && canManage ? "pb-16 md:pb-20" : ""}`}>
      {/* Toast Notification */}
      {successToast && (
        <Toast
          role="status"
          onDismiss={() => {
            setSuccessToast(null);
          }}
        >
          {successToast}
        </Toast>
      )}

      <CancelMatchDialog
        match={matchPendingCancel}
        onClose={() => setMatchPendingCancel(null)}
        onConfirm={(matchId) => void rounds.cancelMatch(matchId)}
      />

      <RoundConfirmDialog
        pending={rounds.pendingConfirm}
        disabled={isPending}
        roundNumber={latestStarted?.round.roundNumber}
        sessionType={currentSession.type ?? null}
        inProgressMatches={inProgressMatches(localStartedRounds, savingMatchIds)}
        teamNames={(match) => matchTeamNames(localStartedRounds, match, playerNames)}
        savedScores={latestRoundSavedScores}
        pickupGames={latestRoundPickupGames}
        onClose={rounds.cancelConfirm}
        onConfirm={rounds.confirm}
      />

      <SessionScrollHeader
        groupId={groupId}
        isFromProfile={isFromProfile}
        title={scrollHeader.title}
        statusLabel={scrollHeader.statusLabel}
        isLive={scrollHeader.isLive}
        rightSlot={
          canManage ? (
            <div className="flex items-center gap-1.5">
              {!isCompletedSession && (
                <button
                  type="button"
                  onClick={() => settings.open("attendance")}
                  aria-label="Open session settings"
                  title="Session Settings"
                  data-testid="header-session-settings-button"
                  className={MOBILE_SCROLL_ICON_BUTTON_CLASS}
                >
                  <GearIcon className="h-4 w-4 shrink-0" />
                </button>
              )}
              <SessionOptionsMenu
                groupId={groupId}
                sessionId={session.id}
                sessionName={sessionName}
                sessionDate={session.startedAt}
                redirectTo={isFromProfile ? "/players" : `/g/${groupId}`}
                onRenamed={(newName) => setSessionName(newName)}
                onUndoLatestRound={!isCompletedSession && latestStarted ? rounds.requestUndo : undefined}
                onEditLineup={!isCompletedSession && isRoundInProgress ? rounds.requestEditLineup : undefined}
                onEndSession={!isCompletedSession ? rounds.requestEnd : undefined}
                onShareSession={!isCompletedSession ? handleShareSession : undefined}
                onExportResults={!isCompletedSession ? handleExportResults : undefined}
                latestRoundNumber={!isCompletedSession ? latestStarted?.round.roundNumber : undefined}
                dataTestId="header-session-options-menu-button"
                ariaLabel="Open session options"
                buttonClassName={`${MOBILE_SCROLL_ICON_BUTTON_CLASS} text-lg font-black leading-none`}
              />
            </div>
          ) : undefined
        }
      >
        <LiveSessionTopBar
          groupId={groupId}
          sessionId={session.id}
          sessionName={sessionName}
          sessionDate={session.startedAt}
          isFromProfile={isFromProfile}
          isCompletedSession={isCompletedSession}
          canManage={canManage}
          latestRoundNumber={latestStarted?.round.roundNumber}
          onRenamed={(newName) => setSessionName(newName)}
          onOpenSettings={() => settings.open("attendance")}
          onUndoLatestRound={latestStarted ? rounds.requestUndo : undefined}
          onEditLineup={isRoundInProgress ? rounds.requestEditLineup : undefined}
          onEndSession={rounds.requestEnd}
          onShareSession={handleShareSession}
          onExportResults={handleExportResults}
        />
      </SessionScrollHeader>

      {/* Unboxed Active Session Header */}
      {!isCompletedSession && (
        <ActiveSessionHeader
          groupId={groupId}
          groupName={groupName}
          sessionId={session.id}
          initialSessionName={initialSessionName}
          sessionName={sessionName}
          canEdit={canEditSessionName}
          startedAt={session.startedAt}
          onRenamed={(newName) => setSessionName(newName)}
        />
      )}

      {!activeProposal && initialProposalError && !error && !settings.isOverCapacity && (
        <p role="alert" className="rounded-xl border-2 border-black bg-amber-50 p-4 font-bold">{initialProposalError}</p>
      )}
      {settings.isOverCapacity && canManage && settings.rebalanceChoices.length > 0 && (
        <OverCapacityNotice settings={settings} presentCount={presentCount} isPending={isPending || isCourtConfigPending} />
      )}
      {stayTogetherSitter && (
        <p role="status" className="rounded-xl border-2 border-black bg-amber-50 p-3 text-sm font-bold">{playerNames[stayTogetherSitter]} is sitting out this round. Stay Together resumes later.</p>
      )}
      {error && (
        <div role="alert" className="p-4 rounded-xl bg-danger border-2 border-black text-black font-black text-sm">
          {error}
        </div>
      )}

      {/* Main Mode: Completed Session Full View OR Active Round Flow */}
      {isCompletedSession ? (
        <CompletedSessionView
          groupId={groupId}
          groupName={groupName}
          session={session}
          attendance={currentAttendance}
          players={sessionPlayers}
          rounds={localStartedRounds}
          playerNames={playerNames}
          currentViewerPlayerId={currentViewerPlayerId}
          initialSessionName={initialSessionName}
          sessionName={sessionName}
          canEditSessionName={canEditSessionName}
          onRenamed={setSessionName}
          renderMatch={renderHistoricalMatch}
        />
      ) : (
        <>
          {/* Main Mode: Round In Progress (Score Entry) OR Proposed Round */}
          {renderRoundStage()}

          {!canManage && viewerAttendance && currentSession.status === "active" && (
            <MyAttendanceSection
              viewerAttendance={viewerAttendance}
              isPending={myAttendance.isPending}
              error={myAttendance.error}
              onSetPresent={(present) => void myAttendance.setPresent(present)}
            />
          )}

          {/* Past Rounds */}
          <PastRoundsSection rounds={localStartedRounds} playerNames={playerNames} renderMatch={renderHistoricalMatch} />
        </>
      )}

      {settings.isOpen && (
        <LiveSessionSettings
          settings={settings}
          attendanceEditor={attendanceEditor}
          preferences={preferences}
          groupId={groupId}
          session={currentSession}
          players={sessionPlayers}
          attendance={currentAttendance}
          pinnedPlayerIds={pinnedPlayerIds}
          partnerRequests={partnerRequests}
          currentViewerPlayerId={currentViewerPlayerId}
          canManage={canManage}
          presentCount={presentCount}
          isPending={isPending}
          isActionPending={isActionPending}
          isCourtConfigPending={isCourtConfigPending}
          onSavePairs={rounds.savePairs}
          onBusyChange={setRequestPending}
          onSessionUpdated={rounds.applyPartnerSession}
        />
      )}

      {canManage && (
        <AddPickupGameModal
          isOpen={showAddPickupModal}
          onClose={() => setShowAddPickupModal(false)}
          groupId={groupId}
          sessionId={currentSession.id}
          players={sessionPlayers}
          attendance={currentAttendance}
          activeRound={latestStarted}
          activeProposal={activeProposal}
          courtCount={currentSession.courtCount}
          onSuccess={rounds.pickupGameAdded}
        />
      )}
    </div>
  );
}
