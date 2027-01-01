"use client";

import React, { useMemo, useState } from "react";
import { Toast } from "@/components/ui/toast";
import { MOBILE_SCROLL_ICON_BUTTON_CLASS } from "@/components/ui/mobile-scroll-header";
import { SessionOptionsMenu } from "@/components/sessions/session-options-menu";
import { SessionScrollHeader } from "@/components/sessions/session-scroll-header";
import { formatOpenPlayScrollHeader } from "@/lib/ui/mobile-scroll-header";
import { AddPlayerSheet } from "@/components/players/add-player-sheet";
import { canViewGroupPlayerDetails } from "@/lib/players/roster-helpers";
import { computeViewerRatingChange } from "@/lib/domain/rating-display";
import { SessionHighlights } from "@/components/sessions/session-highlights";
import { SessionStandingsCard } from "@/components/sessions/session-summary-parts";
import {
  sortPlayersWithPinned,
  usePinnedPlayerIds,
} from "@/components/players/pinned-players";
import { useDismissedDuplicates } from "@/lib/storage/dismissed-duplicates";
import {
  duplicateGamePairs,
  filterGames,
  listOpenPlayGames,
  mergeServerGames,
  gamesAsGroup,
  numberGames,
  openPlayStandings,
  sessionDuration,
  viewerStanding,
  viewerTimeRange as viewerTimeRangeIn,
} from "@/lib/open-play/open-play-games";
import { useRouter } from "next/navigation";
import { ReviseSessionContainer } from "@/components/sessions/open-play/revise-session-container";
import { DuplicateWarningModal } from "@/components/sessions/open-play/duplicate-warning-modal";
import { OpenPlaySessionHeader } from "@/components/sessions/open-play/open-play-session-header";
import { CheckedInPlayersSection } from "@/components/sessions/open-play/checked-in-players-section";
import { SubmitGameCard } from "@/components/sessions/open-play/submit-game-card";
import { OpenPlayGameEditForm } from "@/components/sessions/open-play/open-play-game-edit-form";
import { OpenPlayGameCard } from "@/components/sessions/open-play/open-play-game-card";
import { useOpenPlayGameForm } from "@/components/sessions/open-play/use-open-play-game-form";
import { useOpenPlayGameEdit } from "@/components/sessions/open-play/use-open-play-game-edit";
import { useOpenPlaySync } from "@/components/sessions/open-play/use-open-play-sync";
import { useChipOverflow } from "@/components/sessions/open-play/use-chip-overflow";
import { useOpenPlayNotices } from "@/components/sessions/open-play/use-open-play-notices";
import { useOpenPlayRoster } from "@/components/sessions/open-play/use-open-play-roster";
import { useOpenPlayCheckIns } from "@/components/sessions/open-play/use-open-play-check-ins";
import { useOpenPlayGameActions } from "@/components/sessions/open-play/use-open-play-game-actions";
import { OpenPlayTopBar } from "@/components/sessions/open-play/open-play-top-bar";
import { JoinOpenPlayBanner } from "@/components/sessions/open-play/join-open-play-banner";
import { ReviseSessionButton } from "@/components/sessions/open-play/revise-session-button";
import { GamesPlayedSection } from "@/components/sessions/open-play/games-played-section";
import { OpenPlayConfirmDialog } from "@/components/sessions/open-play/open-play-confirm-dialog";
import { OpenPlayImportSheet } from "@/components/sessions/open-play/open-play-import-sheet";

export { DuplicateWarningModal, type DuplicateWarningModalProps } from "@/components/sessions/open-play/duplicate-warning-modal";
import { isStaleSessionError } from "@/lib/sessions/stale-session";
import type {
  AttendanceRecord,
  SessionGame,
  PlayerRecord,
  SessionRecord,
} from "@/lib/domain/types";

import { RATING_TICKS, type RatingTick } from "@/components/ui/rating-slider";
import { formatSessionDate } from "@/lib/utils/date";
import { useHydrated } from "@/lib/utils/hydration";
export { RATING_TICKS, type RatingTick };

export interface OpenPlayManagerClientProps {
  readonly groupId: string;
  readonly groupName?: string;
  readonly session: SessionRecord;
  readonly players: readonly PlayerRecord[];
  readonly attendance?: readonly AttendanceRecord[];
  readonly games: readonly SessionGame[];
  readonly isOrganizer?: boolean;
  readonly isHost?: boolean;
  readonly isMember?: boolean;
  readonly canReviseCompletedSession?: boolean;
  readonly currentViewerPlayerId?: string | null;
  readonly isFromProfile?: boolean;
  readonly initialMatchType?: "doubles" | "singles" | "2v1";
}

export function OpenPlayManagerClient({
  groupId,
  groupName,
  session,
  players,
  attendance = [],
  games,
  isOrganizer = false,
  isHost = false,
  isMember = false,
  canReviseCompletedSession = false,
  currentViewerPlayerId = null,
  isFromProfile = false,
  initialMatchType = "doubles",
}: OpenPlayManagerClientProps) {
  const router = useRouter();
  const isHydrated = useHydrated();

  // Local state for instant UI updates without waiting for router.refresh()
  const [prevSession, setPrevSession] = useState(session);
  const [currentSession, setCurrentSession] = useState(session);
  const [sessionName, setSessionName] = useState(session.name ?? null);
  if (session !== prevSession) {
    setPrevSession(session);
    setCurrentSession(session);
    setSessionName(session.name ?? null);
  }
  const effectiveSessionName = sessionName ?? currentSession.name ?? null;
  const formattedDate = isHydrated ? formatSessionDate(currentSession.startedAt) : "";
  const initialSessionName = effectiveSessionName || formattedDate;

  const roster = useOpenPlayRoster({ sessionId: session.id, players, attendance });
  const { localPlayers, localAttendance, playerMap, presentPlayerIds, checkedInPlayers } = roster;

  const pinnedPlayerIds = usePinnedPlayerIds(groupId, localPlayers);
  const dismissedDuplicates = useDismissedDuplicates(session.id);

  // Group players not yet checked in
  const availableRosterPlayers = useMemo(
    () =>
      sortPlayersWithPinned(
        localPlayers.filter((p) => !presentPlayerIds.has(p.id) && p.active),
        pinnedPlayerIds,
      ),
    [localPlayers, presentPlayerIds, pinnedPlayerIds],
  );

  const isViewerCheckedIn = Boolean(
    currentViewerPlayerId && presentPlayerIds.has(currentViewerPlayerId),
  );

  const isSessionActive = currentSession.status === "active";
  const canManage = Boolean(isOrganizer || isHost);
  const canRevise = Boolean(canManage || canReviseCompletedSession);
  const canEditOrDelete = isSessionActive ? (canManage || isMember) : canRevise;

  const [prevGames, setPrevGames] = useState(games);
  const [localGames, setLocalGames] = useState<readonly SessionGame[]>(games);
  if (games !== prevGames) {
    setPrevGames(games);
    setLocalGames(mergeServerGames(games, localGames));
  }

  const [deletedMatchIds, setDeletedMatchIds] = useState<Set<string>>(() => new Set());
  const [gamesFilter, setGamesFilter] = useState<"all" | "my_games">("all");

  // Every game except deleted/cancelled ones
  const allMatches = useMemo(
    () => listOpenPlayGames(localGames, playerMap, deletedMatchIds),
    [localGames, playerMap, deletedMatchIds],
  );
  const gameGroups = useMemo(() => gamesAsGroup(localGames), [localGames]);
  const completedMatches = useMemo(() => allMatches.filter((m) => m.status === "completed"), [allMatches]);
  const numberedMatches = useMemo(() => numberGames(allMatches), [allMatches]);
  const visibleMatches = useMemo(
    () => filterGames(numberedMatches, gamesFilter, currentViewerPlayerId),
    [numberedMatches, gamesFilter, currentViewerPlayerId],
  );
  const duplicateMatchPairs = useMemo(() => duplicateGamePairs(allMatches), [allMatches]);
  const openPlayPlayerStats = useMemo(
    () => openPlayStandings(checkedInPlayers, completedMatches, playerMap),
    [checkedInPlayers, completedMatches, playerMap],
  );
  const viewerSessionStats = viewerStanding(openPlayPlayerStats, currentViewerPlayerId, playerMap);
  const viewerRatingChange = useMemo(
    () => computeViewerRatingChange(gameGroups, currentViewerPlayerId, deletedMatchIds),
    [gameGroups, deletedMatchIds, currentViewerPlayerId],
  );

  const [showReviseSession, setShowReviseSession] = useState(false);
  const [reviseTab, setReviseTab] = useState<"game" | "players">("game");

  const durationFormatted = sessionDuration(currentSession);
  const viewerAttendance = currentViewerPlayerId
    ? localAttendance.find((a) => a.playerId === currentViewerPlayerId)
    : undefined;
  const viewerTimeRange = viewerTimeRangeIn(
    currentSession,
    viewerAttendance,
    currentViewerPlayerId,
    viewerSessionStats?.gamesPlayed ?? 0,
  );

  // The record-a-game form: format, player slots, scores and the Rotate cycle.
  const gameForm = useOpenPlayGameForm({
    initialMatchType,
    viewerPlayerId: currentViewerPlayerId,
    presentPlayerIds,
    selectablePlayers: checkedInPlayers,
  });

  // Add-player sheet & checked-in chip overflow
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isAddSheetOpen, setIsAddSheetOpen] = useState(false);
  const viewerAccountId = currentViewerPlayerId
    ? playerMap.get(currentViewerPlayerId)?.accountId ?? null
    : null;
  const canViewPlayerRating = (p: PlayerRecord) =>
    p.id === currentViewerPlayerId || canViewGroupPlayerDetails(p, viewerAccountId, isMember || isOrganizer || isHost);
  const displayedCheckedInPlayers = useMemo(() => {
    if (!currentViewerPlayerId) return checkedInPlayers;
    return [...checkedInPlayers].sort(
      (a, b) => Number(b.id === currentViewerPlayerId) - Number(a.id === currentViewerPlayerId),
    );
  }, [checkedInPlayers, currentViewerPlayerId]);
  // Stable across renders (checkedInPlayers is a new array whenever attendance recomputes).
  const chipsKey = displayedCheckedInPlayers.map((p) => `${p.id}:${p.name}:${canViewPlayerRating(p) ? p.rating : ""}`).join("|");
  const chips = useChipOverflow(displayedCheckedInPlayers, chipsKey);

  const [isJoining, setIsJoining] = useState(false);
  const [error, setRawError] = useState<string | null>(null);
  const notices = useOpenPlayNotices();
  const { successToast, guestAddedPopup, showToast } = notices;
  const setError = (message: string | null) => {
    if (message && isStaleSessionError(message)) {
      setRawError(null);
      notices.showToastOnly("Session updated — syncing latest changes…");
      router.refresh();
      return;
    }
    setRawError(message);
  };
  const triggerOpenPlaySync = useOpenPlaySync({
    groupId,
    sessionId: session.id,
    isSessionActive,
    currentSessionStatus: currentSession.status,
    router,
    setLocalPlayers: roster.setLocalPlayers,
    setLocalAttendance: roster.setLocalAttendance,
    setLocalGames,
    setCurrentSession,
  });

  const checkIns = useOpenPlayCheckIns({
    groupId,
    sessionId: session.id,
    viewerPlayerId: currentViewerPlayerId,
    roster,
    setError,
    setIsJoining,
    showToast,
    showGuestAdded: notices.showGuestAdded,
    removeFromGameForm: gameForm.removePlayer,
    triggerSync: triggerOpenPlaySync,
  });

  // Rotate Partners (Split & Switch): the next partner split for the same four players.
  const handleRotatePartners = () => {
    setError(null);
    if (!gameForm.rotate()) {
      setError("Please select 4 players first to rotate partners.");
      return;
    }
    showToast("Partners rotated!");
  };

  // The edit-a-recorded-game form.
  const gameEdit = useOpenPlayGameEdit({ checkedInPlayers, games: allMatches, playerMap });

  const gameActions = useOpenPlayGameActions({
    groupId,
    sessionId: session.id,
    isSessionActive,
    isViewerCheckedIn,
    presentPlayerIds,
    allMatches,
    gameForm,
    gameEdit,
    setLocalGames,
    setDeletedMatchIds,
    setCurrentSession,
    closeReviseSession: () => setShowReviseSession(false),
    setError,
    showToast,
    triggerSync: triggerOpenPlaySync,
  });

  const scrollHeader = formatOpenPlayScrollHeader({
    isSessionActive,
    sessionName: effectiveSessionName,
    gameCount: completedMatches.length,
  });

  const showLeaveSession = Boolean(isSessionActive && isViewerCheckedIn && currentViewerPlayerId);
  const showOrganizerOptions = Boolean(isOrganizer || isHost);
  const handleLeaveSession = () => {
    if (currentViewerPlayerId) void checkIns.removePlayer(currentViewerPlayerId);
  };

  return (
    <div className="space-y-6 min-w-0 w-full">
      {/* Dismissable Guest Added Popup */}
      {guestAddedPopup && !successToast && (
        <Toast
          testId="guest-added-popup"
          role="status"
          onDismiss={notices.dismissGuestAdded}
        >
          <span>Added &quot;{guestAddedPopup}&quot; to the roster.</span>
        </Toast>
      )}

      {/* Toast Notification */}
      {successToast && (
        <Toast
          role="status"
          onDismiss={notices.dismissToast}
        >
          <span>{successToast}</span>
        </Toast>
      )}

      <SessionScrollHeader
        groupId={groupId}
        isFromProfile={isFromProfile}
        title={scrollHeader.title}
        statusLabel={scrollHeader.statusLabel}
        isLive={scrollHeader.isLive}
        rightSlot={
          showLeaveSession || showOrganizerOptions ? (
            <div className="flex items-center gap-1.5">
              {showLeaveSession && (
                <button
                  type="button"
                  onClick={handleLeaveSession}
                  aria-label="Leave session"
                  data-testid="header-leave-open-play-button"
                  className="relative inline-flex h-9 shrink-0 items-center justify-center rounded-xl border-2 border-ink bg-warning hover:bg-yellow-400 px-3 text-xs font-black text-ink shadow-[var(--shadow-btn-sm)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[var(--shadow-btn-pressed)] transition-[transform,background-color,box-shadow] cursor-pointer select-none [-webkit-touch-callout:none] touch-manipulation before:absolute before:-inset-y-1 before:inset-x-0 before:content-['']"
                >
                  Leave
                </button>
              )}
              {showOrganizerOptions && (
                <SessionOptionsMenu
                  groupId={groupId}
                  sessionId={session.id}
                  sessionName={sessionName}
                  sessionDate={currentSession.startedAt}
                  sessionType="open_play"
                  redirectTo={isFromProfile ? "/players" : `/g/${groupId}`}
                  onEndSession={isSessionActive && canManage ? gameActions.requestEnd : undefined}
                  onImportPlayers={() => setIsImportModalOpen(true)}
                  onRenamed={(newName) => setSessionName(newName)}
                  onDateUpdated={(updated) => setCurrentSession(updated)}
                  dataTestId="header-open-play-options-menu-button"
                  ariaLabel="Open session options"
                  buttonClassName={`${MOBILE_SCROLL_ICON_BUTTON_CLASS} text-lg font-black leading-none`}
                />
              )}
            </div>
          ) : undefined
        }
      >
        <OpenPlayTopBar
          groupId={groupId}
          sessionId={session.id}
          sessionName={sessionName}
          sessionDate={currentSession.startedAt}
          isFromProfile={isFromProfile}
          showLeave={showLeaveSession}
          showOptions={isOrganizer || isHost}
          onLeave={handleLeaveSession}
          onEndSession={isSessionActive && canManage ? gameActions.requestEnd : undefined}
          onImportPlayers={() => setIsImportModalOpen(true)}
          onRenamed={(newName) => setSessionName(newName)}
          onDateUpdated={(updated) => setCurrentSession(updated)}
        />
      </SessionScrollHeader>

      {/* Session Header Card / Unboxed Completed Header */}
      <OpenPlaySessionHeader
          isSessionActive={isSessionActive}
          groupId={groupId}
          sessionId={session.id}
          groupName={groupName}
          initialSessionName={initialSessionName}
          sessionName={sessionName}
          canEditName={isOrganizer || isHost}
          startedAt={currentSession.startedAt}
          endedAt={currentSession.endedAt}
          durationFormatted={durationFormatted}
          gameCount={completedMatches.length}
          playerCount={openPlayPlayerStats.length}
          viewerSessionStats={viewerSessionStats}
          viewerRatingChange={viewerRatingChange}
          viewerTimeRange={viewerTimeRange}
          error={error}
          onRenamed={(newName) => setSessionName(newName)}
        />

      {currentSession.status === "completed" && (
        <SessionHighlights rounds={gameGroups} players={localPlayers} excludedMatchIds={deletedMatchIds} />
      )}

      {currentSession.status === "completed" && (
        <SessionStandingsCard stats={openPlayPlayerStats} />
      )}

      {/* Prominent Join Open Play Banner for group members not checked in */}
      {isSessionActive && isMember && !isViewerCheckedIn && (
        <JoinOpenPlayBanner isJoining={isJoining} onJoin={checkIns.join} />
      )}

      {/* Attendance & Players + Add Game: tabbed BottomSheet when completed */}
      {!isSessionActive && canRevise && (
        <ReviseSessionButton
          isOpen={showReviseSession}
          onOpen={() => {
            setReviseTab("game");
            setShowReviseSession(true);
          }}
        />
      )}

      {(isSessionActive || canRevise) && (
        <ReviseSessionContainer
          inSheet={!isSessionActive}
          isOpen={showReviseSession}
          onClose={() => setShowReviseSession(false)}
          reviseTab={reviseTab}
          onSelectTab={setReviseTab}
          playerCount={checkedInPlayers.length}
        >
          <div className={isSessionActive ? "grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 items-start" : "space-y-6"}>
            {/* Attendance & Players Section */}
            {(isSessionActive || reviseTab === "players") && (
              <CheckedInPlayersSection
                isSessionActive={isSessionActive}
                canRevise={canRevise}
                isOrganizer={isOrganizer}
                checkedInCount={checkedInPlayers.length}
                visibleChipPlayers={chips.visibleItems}
                viewerPlayerId={currentViewerPlayerId}
                canViewPlayerRating={canViewPlayerRating}
                chipsRef={chips.chipsRef}
                chipOverflowed={chips.chipOverflowed}
                chipsExpanded={chips.chipsExpanded}
                onToggleChips={chips.toggleChips}
                onOpenAddSheet={() => setIsAddSheetOpen(true)}
                onRemovePlayer={checkIns.removePlayer}
              />
            )}

            {/* Primary Games Section */}
            {(isSessionActive || reviseTab === "game") && (
              <div className="space-y-6">
                <SubmitGameCard
                  isSessionActive={isSessionActive}
                  isViewerCheckedIn={isViewerCheckedIn}
                  selectablePlayerCount={checkedInPlayers.length}
                  matchType={gameForm.matchType}
                  canRotate={gameForm.canRotate}
                  t1p1={gameForm.t1p1}
                  t1p2={gameForm.t1p2}
                  t2p1={gameForm.t2p1}
                  t2p2={gameForm.t2p2}
                  hasT1P2={gameForm.hasT1P2}
                  hasT2P2={gameForm.hasT2P2}
                  t1Score={gameForm.t1Score}
                  t2Score={gameForm.t2Score}
                  isT1Winner={gameForm.isT1Winner}
                  isT2Winner={gameForm.isT2Winner}
                  isSubmittingGame={gameActions.isSubmittingGame}
                  celebratePickleId={gameActions.celebratePickleId}
                  getSlotOptions={gameForm.getSlotOptions}
                  onChangeMatchType={gameForm.changeMatchType}
                  onClearSlots={gameForm.clearSlots}
                  onRotatePartners={handleRotatePartners}
                  onSubmit={gameActions.submitGame}
                  onSelectWinner={gameForm.selectWinner}
                  onSelectPlayer={gameForm.selectPlayer}
                  onT1ScoreChange={gameForm.setT1Score}
                  onT2ScoreChange={gameForm.setT2Score}
                />
              </div>
            )}
          </div>
        </ReviseSessionContainer>
      )}

      <GamesPlayedSection
        isSessionActive={isSessionActive}
        completedCount={completedMatches.length}
        totalCount={allMatches.length}
        showFilter={allMatches.length > 0 && Boolean(currentViewerPlayerId)}
        filter={gamesFilter}
        onFilterChange={setGamesFilter}
        visibleGames={visibleMatches}
        renderGame={({ match: m, gameNumber }) =>
          gameEdit.editingMatchId === m.id ? (
            <OpenPlayGameEditForm
              key={m.id}
              match={m}
              gameNumber={gameNumber}
              editMatchType={gameEdit.editMatchType}
              editT1p1={gameEdit.editT1p1}
              editT1p2={gameEdit.editT1p2}
              editT2p1={gameEdit.editT2p1}
              editT2p2={gameEdit.editT2p2}
              editHasT1P2={gameEdit.editHasT1P2}
              editHasT2P2={gameEdit.editHasT2P2}
              editT1Score={gameEdit.editT1Score}
              editT2Score={gameEdit.editT2Score}
              isSavingEdit={gameEdit.isSavingEdit}
              getSlotOptions={gameEdit.getSlotOptions}
              onPickDoubles={gameEdit.pickDoubles}
              onPickSingles={gameEdit.pickSingles}
              onPick2v1={gameEdit.pick2v1}
              onSelectPlayer={gameEdit.selectPlayer}
              onT1ScoreChange={gameEdit.setEditT1Score}
              onT2ScoreChange={gameEdit.setEditT2Score}
              onSubmit={gameActions.saveEdit}
              onCancel={gameActions.cancelEdit}
            />
          ) : (
            <OpenPlayGameCard
              key={m.id}
              match={m}
              gameNumber={gameNumber}
              sessionId={session.id}
              isOrganizer={isOrganizer}
              isHost={isHost}
              canEditOrDelete={canEditOrDelete}
              currentViewerPlayerId={currentViewerPlayerId}
              duplicateMatchPairs={duplicateMatchPairs}
              dismissedDuplicates={dismissedDuplicates}
              onEdit={gameActions.startEdit}
              onDelete={gameActions.requestDelete}
            />
          )
        }
      />

      <OpenPlayConfirmDialog
        pending={gameActions.pendingConfirm}
        disabled={gameActions.isEnding}
        onClose={gameActions.cancelConfirm}
        onConfirm={gameActions.confirm}
      />

      {gameActions.pendingDuplicate && (
        <DuplicateWarningModal
          team1Score={gameActions.pendingDuplicate.team1Score}
          team2Score={gameActions.pendingDuplicate.team2Score}
          onCancel={gameActions.cancelDuplicate}
          onConfirm={gameActions.confirmDuplicate}
        />
      )}

      {(isSessionActive || canRevise) && (
        <AddPlayerSheet
          isOpen={isAddSheetOpen}
          onClose={() => setIsAddSheetOpen(false)}
          groupId={groupId}
          mode="session"
          canManageAccounts={canManage}
          rosterPlayers={availableRosterPlayers}
          canViewRating={canViewPlayerRating}
          onAddRosterPlayer={checkIns.addRosterPlayer}
          onAddAccount={checkIns.addAccount}
          onAddSharedGuest={checkIns.addSharedGuest}
          onAddGuest={checkIns.addGuest}
        />
      )}

      {(isOrganizer || isHost) && (
        <OpenPlayImportSheet
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          groupId={groupId}
          sessionId={session.id}
          existingPlayers={localPlayers}
          sessionPlayerIds={presentPlayerIds}
          onImported={(importedPlayers, summaryMessage) => {
            roster.addImported(importedPlayers);
            setIsImportModalOpen(false);
            showToast(summaryMessage);
          }}
        />
      )}
    </div>
  );
}
