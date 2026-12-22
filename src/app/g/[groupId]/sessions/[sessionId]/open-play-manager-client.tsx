"use client";

import React, { useEffect, useMemo, useState } from "react";
import { BackButton } from "@/components/ui/back-button";
import { Toast } from "@/components/ui/toast";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import {
  AddPlayerSheet,
  type AddGuestInput,
  type AddPlayerResult,
} from "@/components/players/add-player-sheet";
import { canViewGroupPlayerDetails } from "@/lib/players/roster-helpers";
import { addPlayerByAccountIdAction, addGuestAccountToGroupAction, type SearchPlayerResult } from "@/app/actions/players";
import { endSessionWarning } from "@/components/groups/end-session-now-button";
import { isPickleScore } from "@/components/results/pickle-celebration";
import { SessionOptionsMenu } from "@/components/sessions/session-options-menu";
import { ImportPlayersPanel } from "@/components/groups/import-players-panel";
import { computeViewerRatingChange } from "@/lib/domain/rating-display";
import { SessionHighlights } from "@/components/sessions/session-highlights";
import { SessionStandingsCard } from "@/components/sessions/session-summary-parts";
import {
  sortPlayersWithPinned,
  usePinnedPlayerIds,
} from "@/components/players/pinned-players";
import { useDismissedDuplicates } from "@/lib/storage/dismissed-duplicates";
import { areGamesDuplicate } from "@/lib/sessions/duplicate-games";
import {
  duplicateGamePairs,
  filterGames,
  listOpenPlayGames,
  mergeServerGames,
  numberGames,
  openPlayStandings,
  sessionDuration,
  viewerStanding,
  viewerTimeRange as viewerTimeRangeIn,
  type OpenPlayGame,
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

export { DuplicateWarningModal, type DuplicateWarningModalProps } from "@/components/sessions/open-play/duplicate-warning-modal";
import {
  addOpenPlayGuestAction,
  addOpenPlayPlayerAction,
  deleteOpenPlayGameAction,
  endOpenPlaySessionAction,
  joinOpenPlaySessionAction,
  removeOpenPlayPlayerAction,
  submitOpenPlayGameAction,
  updateOpenPlayGameAction,
} from "@/app/actions/open-play";
import { createIdempotencyKey } from "@/lib/utils/idempotency";
import { markSessionEnded } from "@/lib/animations/session-signoff";
import { isStaleSessionError } from "@/lib/sessions/stale-session";
import type {
  SharedGroupGuestSummary,
  AttendanceRecord,
  MatchPlayerRecord,
  MatchRecord,
  PlayerRecord,
  SessionRecord,
  StartedRoundRecord,
} from "@/lib/domain/types";

import { RATING_TICKS, type RatingTick } from "@/components/ui/rating-slider";
import { formatSessionDate } from "@/lib/utils/date";
import { useHydrated } from "@/lib/utils/hydration";
import { PencilIcon } from "@/components/ui/icons";
export { RATING_TICKS, type RatingTick };

export interface OpenPlayManagerClientProps {
  readonly groupId: string;
  readonly groupName?: string;
  readonly session: SessionRecord;
  readonly players: readonly PlayerRecord[];
  readonly attendance?: readonly AttendanceRecord[];
  readonly startedRounds: readonly StartedRoundRecord[];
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
  startedRounds,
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
  if (session !== prevSession) {
    setPrevSession(session);
    setCurrentSession(session);
  }
  const [sessionName, setSessionName] = useState(session.name ?? null);
  const formattedDate = isHydrated ? formatSessionDate(currentSession.startedAt) : "";
  const initialSessionName = sessionName || formattedDate;

  const [prevPlayers, setPrevPlayers] = useState(players);
  const [localPlayers, setLocalPlayers] = useState<readonly PlayerRecord[]>(players);
  if (players !== prevPlayers) {
    setPrevPlayers(players);
    const serverIds = new Set(players.map((p) => p.id));
    const pendingLocal = localPlayers.filter((p) => !serverIds.has(p.id));
    setLocalPlayers([...players, ...pendingLocal]);
  }

  const [prevAttendance, setPrevAttendance] = useState(attendance);
  const [localAttendance, setLocalAttendance] = useState<readonly AttendanceRecord[]>(attendance);
  if (attendance !== prevAttendance) {
    setPrevAttendance(attendance);
    const serverPids = new Set(attendance.map((a) => a.playerId));
    const pendingLocal = localAttendance.filter((a) => !serverPids.has(a.playerId));
    setLocalAttendance([...attendance, ...pendingLocal]);
  }

  // Maps
  const playerMap = useMemo(() => new Map<string, PlayerRecord>(localPlayers.map((p) => [p.id, p])), [localPlayers]);

  // Checked-in players
  const presentAttendance = localAttendance.filter((a) => a.leftRound === null);
  const presentPlayerIds = useMemo(() => new Set(presentAttendance.map((a) => a.playerId)), [presentAttendance]);
  const checkedInPlayers = useMemo(
    () =>
      localPlayers
        .filter((p) => presentPlayerIds.has(p.id) && p.active)
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })),
    [localPlayers, presentPlayerIds],
  );

  const pinnedPlayerIds = usePinnedPlayerIds(groupId, localPlayers);
  const dismissedDuplicates = useDismissedDuplicates(session.id);

  const [pendingDuplicateSubmission, setPendingDuplicateSubmission] = useState<{
    team1Ids: string[];
    team2Ids: string[];
    team1Score: number;
    team2Score: number;
    existingGameNumber: number;
    existingMatchId: string;
  } | null>(null);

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

  const selectableGamePlayers = checkedInPlayers;

  const [prevStartedRounds, setPrevStartedRounds] = useState(startedRounds);
  const [localStartedRounds, setLocalStartedRounds] = useState<readonly StartedRoundRecord[]>(startedRounds);
  if (startedRounds !== prevStartedRounds) {
    setPrevStartedRounds(startedRounds);
    setLocalStartedRounds(mergeServerGames(startedRounds, localStartedRounds));
  }

  const [deletedMatchIds, setDeletedMatchIds] = useState<Set<string>>(() => new Set());
  const [gamesFilter, setGamesFilter] = useState<"all" | "my_games">("all");

  // Games list from started rounds (excludes deleted/cancelled games)
  const allMatches = useMemo(
    () => listOpenPlayGames(localStartedRounds, playerMap, deletedMatchIds),
    [localStartedRounds, playerMap, deletedMatchIds],
  );

  const completedMatches = useMemo(
    () => allMatches.filter((m) => m.status === "completed"),
    [allMatches],
  );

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
    () => computeViewerRatingChange(localStartedRounds, currentViewerPlayerId, deletedMatchIds),
    [localStartedRounds, deletedMatchIds, currentViewerPlayerId],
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
    selectablePlayers: selectableGamePlayers,
  });
  const { matchType, t1p1, t1p2, t2p1, t2p2, hasT1P2, hasT2P2, t1Score, t2Score, setT1Score, setT2Score } = gameForm;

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
  const {
    chipsRef,
    chipsExpanded,
    toggleChips,
    visibleItems: visibleChipPlayers,
    chipOverflowed,
  } = useChipOverflow(displayedCheckedInPlayers, chipsKey);

  // Loading & feedback states
  const [pickledGameId, setPickledGameId] = useState<string | null>(null);
  const [isSubmittingGame, setIsSubmittingGame] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [isEnding, setIsEnding] = useState(false);
  // Styled confirmation for ending the session or deleting a game (no native confirm()).
  const [pendingConfirm, setPendingConfirm] = useState<{ kind: "end" } | { kind: "delete"; matchId: string } | null>(null);
  const [justEndedSession, setJustEndedSession] = useState(false);
  // End sits at the bottom of the page; once the session ends, bring the organizer back up
  // to the completed summary so the sign-off plays in view. Instant, so the animation isn't missed.
  useEffect(() => {
    if (justEndedSession) window.scrollTo({ top: 0, behavior: "auto" });
  }, [justEndedSession]);
  const [error, setRawError] = useState<string | null>(null);
  const { successToast, guestAddedPopup, showToast, showToastOnly, showGuestAdded, dismissGuestAdded, dismissToast } =
    useOpenPlayNotices();
  const setError = (message: string | null) => {
    if (message && isStaleSessionError(message)) {
      setRawError(null);
      showToastOnly("Session updated — syncing latest changes…");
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
    setLocalPlayers,
    setLocalAttendance,
    setLocalStartedRounds,
    setCurrentSession,
  });

  // Handlers
  const handleJoin = async () => {
    setIsJoining(true);
    setError(null);
    try {
      const res = await joinOpenPlaySessionAction({ groupId, sessionId: session.id });
      if (res.ok) {
        if (currentViewerPlayerId) {
          setLocalAttendance((prev) => {
            const filtered = prev.filter((a) => a.playerId !== currentViewerPlayerId);
            return [
              ...filtered,
              {
                sessionId: session.id,
                playerId: currentViewerPlayerId,
                joinedRound: 1,
                leftRound: null,
              },
            ];
          });
        }
        showToast("You joined Open Play!");
        triggerOpenPlaySync();
      } else {
        setError(res.error ?? "Failed to join session.");
      }
    } catch {
      setError("An unexpected error occurred while joining.");
    } finally {
      setIsJoining(false);
    }
  };

  const checkInPlayer = async (playerId: string): Promise<AddPlayerResult> => {
    setError(null);
    try {
      const res = await addOpenPlayPlayerAction({ groupId, sessionId: session.id, playerId });
      if (!res.ok) return { ok: false, error: res.error ?? "Failed to add player." };
      setLocalAttendance((prev) => {
        const filtered = prev.filter((a) => a.playerId !== playerId);
        return [
          ...filtered,
          { sessionId: session.id, playerId, joinedRound: 1, leftRound: null },
        ];
      });
      triggerOpenPlaySync();
      return { ok: true };
    } catch {
      return { ok: false, error: "An unexpected error occurred while adding player." };
    }
  };

  const handleAddRosterPlayer = async (player: PlayerRecord): Promise<AddPlayerResult> => {
    const res = await checkInPlayer(player.id);
    if (res.ok) showToast(`Added ${player.name} to session!`);
    return res;
  };

  const checkInNewMember = async (player: PlayerRecord): Promise<AddPlayerResult> => {
    setLocalPlayers((prev) => (prev.some((p) => p.id === player.id) ? prev : [...prev, player]));
    const res = await checkInPlayer(player.id);
    if (res.ok) showToast(`Added ${player.name} to session!`);
    return res;
  };

  const handleAddAccount = async (account: SearchPlayerResult): Promise<AddPlayerResult> => {
    const res = await addPlayerByAccountIdAction({ groupId, accountId: account.accountId });
    if (!res.ok) return { ok: false, error: res.error ?? "Failed to add player." };
    return checkInNewMember(res.data);
  };

  const handleAddSharedGuest = async (guest: SharedGroupGuestSummary): Promise<AddPlayerResult> => {
    const res = await addGuestAccountToGroupAction({ groupId, guestAccountId: guest.guestAccountId });
    if (!res.ok) return { ok: false, error: res.error ?? "Failed to add guest." };
    return checkInNewMember(res.data);
  };

  const handleAddGuest = async (input: AddGuestInput): Promise<AddPlayerResult> => {
    setError(null);
    try {
      const res = await addOpenPlayGuestAction({
        groupId,
        sessionId: session.id,
        guestName: input.name,
        gender: input.gender,
        initialRating: input.rating,
      });
      if (!res.ok) return { ok: false, error: res.error ?? "Failed to add guest." };
      const guestPlayer = res.data;
      setLocalPlayers((prev) => (prev.some((p) => p.id === guestPlayer.id) ? prev : [...prev, guestPlayer]));
      setLocalAttendance((prev) => [
        ...prev.filter((a) => a.playerId !== guestPlayer.id),
        { sessionId: session.id, playerId: guestPlayer.id, joinedRound: 1, leftRound: null },
      ]);
      triggerOpenPlaySync();
      showGuestAdded(guestPlayer.name);
      return { ok: true };
    } catch {
      return { ok: false, error: "An unexpected error occurred while adding guest." };
    }
  };

  const handleRemovePlayer = async (playerId: string) => {
    setError(null);
    gameForm.removePlayer(playerId);
    try {
      const res = await removeOpenPlayPlayerAction({
        groupId,
        sessionId: session.id,
        playerId,
      });
      if (res.ok) {
        const leftNow = new Date();
        setLocalAttendance((prev) =>
          prev.map((a) => (a.playerId === playerId ? { ...a, leftRound: 1, leftAt: leftNow } : a)),
        );
        showToast(playerId === currentViewerPlayerId ? "You left the session." : "Player removed from session.");
        triggerOpenPlaySync();
      } else {
        setError(res.error ?? "Failed to remove player.");
      }
    } catch {
      setError("An unexpected error occurred.");
    }
  };


  // Rotate Partners (Split & Switch): the next partner split for the same four players.
  const handleRotatePartners = () => {
    setError(null);
    if (!gameForm.rotate()) {
      setError("Please select 4 players first to rotate partners.");
      return;
    }
    showToast("Partners rotated!");
  };

  const handleSubmitGame = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isViewerCheckedIn) {
      setError("You must be checked in to this session to record games.");
      return;
    }

    const team1Ids = hasT1P2 ? [t1p1, t1p2] : [t1p1];
    const team2Ids = hasT2P2 ? [t2p1, t2p2] : [t2p1];

    if (team1Ids.some((id) => !id) || team2Ids.some((id) => !id)) {
      setError("Please select all players for both teams.");
      return;
    }

    const allSelected = [...team1Ids, ...team2Ids];
    if (new Set(allSelected).size !== allSelected.length) {
      setError("A player cannot be selected more than once in the same game.");
      return;
    }

    if (allSelected.some((id) => !presentPlayerIds.has(id))) {
      setError("All players in a game must be currently checked in to the open play session.");
      return;
    }

    const s1 = parseInt(t1Score, 10);
    const s2 = parseInt(t2Score, 10);
    if (isNaN(s1) || isNaN(s2) || s1 < 0 || s2 < 0) {
      setError("Please enter valid scores (non-negative whole numbers).");
      return;
    }

    if (s1 === s2) {
      setError("Scores cannot be tied. Enter two different scores.");
      return;
    }

    // Check for potential duplicate in existing completed games
    const candidateMatch = {
      team1PlayerIds: team1Ids,
      team2PlayerIds: team2Ids,
      team1Score: s1,
      team2Score: s2,
    };

    let existingDuplicateIdx = -1;
    let existingDuplicateMatch: (typeof allMatches)[0] | null = null;
    for (let i = 0; i < allMatches.length; i++) {
      const m = allMatches[i];
      if (m.status !== "completed" || m.team1Score === null || m.team2Score === null) continue;
      if (areGamesDuplicate(candidateMatch, m)) {
        existingDuplicateIdx = i;
        existingDuplicateMatch = m;
        break;
      }
    }

    if (existingDuplicateMatch) {
      setPendingDuplicateSubmission({
        team1Ids,
        team2Ids,
        team1Score: s1,
        team2Score: s2,
        existingGameNumber: existingDuplicateIdx + 1,
        existingMatchId: existingDuplicateMatch.id,
      });
      return;
    }

    await executeGameSubmission(team1Ids, team2Ids, s1, s2);
  };

  const executeGameSubmission = async (
    team1Ids: string[],
    team2Ids: string[],
    s1: number,
    s2: number
  ) => {
    // Optimistic match generation for instant feedback
    const optimisticMatchId = createIdempotencyKey("opt");
    const targetRoundId = localStartedRounds[0]?.round.id ?? `rnd_${session.id}`;
    const courtNumber = 1;

    const optimisticMatch: MatchRecord = {
      id: optimisticMatchId,
      roundId: targetRoundId,
      courtNumber,
      status: "completed",
      team1Score: s1,
      team2Score: s2,
      completedAt: new Date(),
      version: 1,
      rated: team1Ids.length === 2 && team2Ids.length === 2,
    };

    const optimisticMatchPlayers: MatchPlayerRecord[] = [
      ...team1Ids.map((p) => ({
        matchId: optimisticMatchId,
        playerId: p,
        team: 1 as const,
        ratingBefore: null,
        ratingAfter: null,
      })),
      ...team2Ids.map((p) => ({
        matchId: optimisticMatchId,
        playerId: p,
        team: 2 as const,
        ratingBefore: null,
        ratingAfter: null,
      })),
    ];

    setLocalStartedRounds((prev) => {
      if (prev.length === 0) {
        const newSr: StartedRoundRecord = {
          round: {
            id: targetRoundId,
            sessionId: session.id,
            roundNumber: 1,
            status: "started",
            seed: 0,
            scoreBreakdown: {
              playingTime: 0,
              consecutiveSit: 0,
              partnerRepeat: 0,
              skillBalance: 0,
              opponentRepeat: 0,
              tieBreak: 0,
              total: 0,
            },
            createdAt: new Date(),
            startedAt: new Date(),
            completedAt: null,
            version: 1,
          },
          matches: [optimisticMatch],
          matchPlayers: optimisticMatchPlayers,
          sits: [],
        };
        return [newSr];
      }
      return prev.map((sr) =>
        sr.round.id === targetRoundId || prev.length === 1
          ? {
              ...sr,
              matches: [...sr.matches.filter((m) => m.id !== optimisticMatchId), optimisticMatch],
              matchPlayers: [
                ...sr.matchPlayers.filter((mp) => mp.matchId !== optimisticMatchId),
                ...optimisticMatchPlayers,
              ],
            }
          : sr
      );
    });

    setT1Score("");
    setT2Score("");
    setIsSubmittingGame(true);
    const rollbackOptimisticGame = (message: string) => {
      setLocalStartedRounds((prev) =>
        prev.map((sr) => ({
          ...sr,
          matches: sr.matches.filter((m) => m.id !== optimisticMatchId),
          matchPlayers: sr.matchPlayers.filter((mp) => mp.matchId !== optimisticMatchId),
        }))
      );
      setPickledGameId(null);
      setT1Score(String(s1));
      setT2Score(String(s2));
      setError(message);
    };
    try {
      const res = await submitOpenPlayGameAction({
        groupId,
        sessionId: session.id,
        team1PlayerIds: team1Ids,
        team2PlayerIds: team2Ids,
        team1Score: s1,
        team2Score: s2,
      });

      if (res.ok) {
        const newMatch = res.data;
        gameForm.rememberSubmitted({
          matchType,
          team1PlayerIds: team1Ids,
          team2PlayerIds: team2Ids,
        });
        setLocalStartedRounds((prev) =>
          prev.map((sr) => ({
            ...sr,
            matches: sr.matches.map((m) => (m.id === optimisticMatchId ? newMatch : m)),
            matchPlayers: sr.matchPlayers.map((mp) =>
              mp.matchId === optimisticMatchId ? { ...mp, matchId: newMatch.id } : mp
            ),
          }))
        );
        showToast("Game submitted successfully!");
        triggerOpenPlaySync();
        if (!isSessionActive) {
          setShowReviseSession(false);
        }
        if (isPickleScore(newMatch.team1Score, newMatch.team2Score)) {
          setPickledGameId(newMatch.id);
        } else {
          setPickledGameId(null);
        }
      } else {
        // Rollback optimistic update
        rollbackOptimisticGame(res.error ?? "Failed to submit game.");
      }
    } catch {
      rollbackOptimisticGame("An unexpected error occurred while submitting game.");
    } finally {
      setIsSubmittingGame(false);
    }
  };

  const handleCancelDuplicateSubmission = () => {
    setPendingDuplicateSubmission(null);
    setT1Score("");
    setT2Score("");
    showToast("Submission cancelled — game was already recorded.");
  };

  const handleConfirmDuplicateSubmission = async () => {
    if (!pendingDuplicateSubmission) return;
    const { team1Ids, team2Ids, team1Score, team2Score } = pendingDuplicateSubmission;
    setPendingDuplicateSubmission(null);
    await executeGameSubmission(team1Ids, team2Ids, team1Score, team2Score);
  };

  // The edit-a-recorded-game form.
  const gameEdit = useOpenPlayGameEdit({ checkedInPlayers, games: allMatches, playerMap });
  const { editingMatchId, editHasT1P2, editHasT2P2, editT1p1, editT1p2, editT2p1, editT2p2, editT1Score, editT2Score, setIsSavingEdit } =
    gameEdit;

  const handleStartEdit = (match: OpenPlayGame) => {
    gameEdit.startEdit(match);
    setError(null);
  };

  const handleCancelEdit = () => {
    gameEdit.stopEdit();
    setError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMatchId) return;
    setError(null);

    const team1Ids = editHasT1P2 ? [editT1p1, editT1p2] : [editT1p1];
    const team2Ids = editHasT2P2 ? [editT2p1, editT2p2] : [editT2p1];

    if (team1Ids.some((id) => !id) || team2Ids.some((id) => !id)) {
      setError("Please select all players for both teams.");
      return;
    }

    const allSelected = [...team1Ids, ...team2Ids];
    if (new Set(allSelected).size !== allSelected.length) {
      setError("A player cannot be selected more than once in the same game.");
      return;
    }

    const editingMatch = allMatches.find((m) => m.id === editingMatchId);
    const existingMatchPids = new Set(
      editingMatch ? [...editingMatch.team1PlayerIds, ...editingMatch.team2PlayerIds] : [],
    );
    if (allSelected.some((id) => !presentPlayerIds.has(id) && !existingMatchPids.has(id))) {
      setError("All players in a game must be currently checked in to the open play session.");
      return;
    }

    const s1 = parseInt(editT1Score, 10);
    const s2 = parseInt(editT2Score, 10);
    if (isNaN(s1) || isNaN(s2) || s1 < 0 || s2 < 0) {
      setError("Please enter valid scores (non-negative whole numbers).");
      return;
    }

    if (s1 === s2) {
      setError("Scores cannot be tied. Enter two different scores.");
      return;
    }

    setIsSavingEdit(true);
    try {
      const res = await updateOpenPlayGameAction({
        groupId,
        sessionId: session.id,
        matchId: editingMatchId,
        team1PlayerIds: team1Ids,
        team2PlayerIds: team2Ids,
        team1Score: s1,
        team2Score: s2,
      });

      if (res.ok) {
        const updatedMatchId = editingMatchId;
        const updatedMatchPlayers: MatchPlayerRecord[] = [
          ...team1Ids.map((p) => ({ matchId: updatedMatchId, playerId: p, team: 1 as const, ratingBefore: null, ratingAfter: null })),
          ...team2Ids.map((p) => ({ matchId: updatedMatchId, playerId: p, team: 2 as const, ratingBefore: null, ratingAfter: null })),
        ];

        setLocalStartedRounds((prev) =>
          prev.map((sr) => ({
            ...sr,
            matches: sr.matches.map((m) =>
              m.id === updatedMatchId
                ? { ...m, team1Score: s1, team2Score: s2, rated: team1Ids.length === 2 && team2Ids.length === 2 }
                : m
            ),
            matchPlayers: [
              ...sr.matchPlayers.filter((mp) => mp.matchId !== updatedMatchId),
              ...updatedMatchPlayers,
            ],
          }))
        );

        if (pickledGameId === editingMatchId) setPickledGameId(null);
        gameEdit.stopEdit();
        showToast("Game updated successfully!");
        triggerOpenPlaySync();
      } else {
        setError(res.error ?? "Failed to update game.");
      }
    } catch {
      setError("An unexpected error occurred while updating the game.");
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDeleteMatch = (matchId: string) => {
    setPendingConfirm({ kind: "delete", matchId });
  };

  const performDeleteMatch = async (matchId: string) => {
    setDeletedMatchIds((prev) => new Set([...prev, matchId]));
    try {
      const res = await deleteOpenPlayGameAction({
        groupId,
        sessionId: session.id,
        matchId,
      });
      if (res.ok) {
        if (pickledGameId === matchId) setPickledGameId(null);
        showToast("Game deleted.");
        triggerOpenPlaySync();
      } else {
        setDeletedMatchIds((prev) => {
          const next = new Set(prev);
          next.delete(matchId);
          return next;
        });
        setError(res.error ?? "Failed to delete game.");
      }
    } catch {
      setDeletedMatchIds((prev) => {
        const next = new Set(prev);
        next.delete(matchId);
        return next;
      });
      setError("An unexpected error occurred while deleting game.");
    }
  };

  const handleEndSession = () => {
    if (isEnding) return;
    setPendingConfirm({ kind: "end" });
  };

  const performEndSession = async () => {
    setIsEnding(true);
    setError(null);
    try {
      const res = await endOpenPlaySessionAction({ groupId, sessionId: currentSession.id });
      if (res.ok) {
        markSessionEnded(groupId, currentSession.id);
        setCurrentSession((prev) => ({ ...prev, status: "completed", endedAt: new Date() }));
        setPickledGameId(null);
        setJustEndedSession(true);
      } else {
        setError(res.error ?? "Failed to end session.");
      }
    } catch {
      setError("An unexpected error occurred while ending session.");
    } finally {
      setIsEnding(false);
    }
  };

  const celebratePickleId =
    pickledGameId && allMatches.some(match => match.id === pickledGameId && isPickleScore(match.team1Score, match.team2Score))
      ? pickledGameId
      : null;

  return (
    <div className="space-y-6 min-w-0 w-full">
      {/* Dismissable Guest Added Popup */}
      {guestAddedPopup && !successToast && (
        <Toast
          testId="guest-added-popup"
          role="status"
          onDismiss={dismissGuestAdded}
        >
          <span>Added &quot;{guestAddedPopup}&quot; to the roster.</span>
        </Toast>
      )}

      {/* Toast Notification */}
      {successToast && (
        <Toast
          role="status"
          onDismiss={dismissToast}
        >
          <span>{successToast}</span>
        </Toast>
      )}

      {/* Top Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
        <BackButton
          href={isFromProfile ? "/players" : `/g/${groupId}`}
          label={isFromProfile ? "Profile" : "Group"}
          ariaLabel={isFromProfile ? "Go back to profile" : "Go back"}
          title={isFromProfile ? "Back to Profile" : "Back to Group"}
        />
        {(isSessionActive && isViewerCheckedIn && currentViewerPlayerId) || isOrganizer || isHost ? (
          <div className="flex items-center gap-2 shrink-0">
            {isSessionActive && isViewerCheckedIn && currentViewerPlayerId && (
              <button
                type="button"
                onClick={() => handleRemovePlayer(currentViewerPlayerId)}
                data-testid="leave-open-play-button"
                className="inline-flex min-h-11 py-2 shrink-0 items-center justify-center rounded-xl border-2 border-black bg-warning hover:bg-yellow-400 px-3.5 text-sm font-bold leading-tight text-center text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
              >
                Leave Session
              </button>
            )}
            {(isOrganizer || isHost) && (
              <SessionOptionsMenu
                groupId={groupId}
                sessionId={session.id}
                sessionName={sessionName}
                sessionDate={currentSession.startedAt}
                sessionType="open_play"
                redirectTo={isFromProfile ? "/players" : `/g/${groupId}`}
                onEndSession={isSessionActive && canManage ? handleEndSession : undefined}
                onImportPlayers={() => setIsImportModalOpen(true)}
                onRenamed={(newName) => setSessionName(newName)}
                onDateUpdated={(updated) => setCurrentSession(updated)}
              />
            )}
          </div>
        ) : null}
      </div>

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

      {session.status === "completed" && (
        <SessionHighlights rounds={localStartedRounds} players={players} excludedMatchIds={deletedMatchIds} />
      )}

      {session.status === "completed" && (
        <SessionStandingsCard stats={openPlayPlayerStats} />
      )}

      {/* Prominent Join Open Play Banner for group members not checked in */}
      {isSessionActive && isMember && !isViewerCheckedIn && (
        <section className="bg-accent border-2 border-black rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black tracking-tight">
              Join Open Play
            </h2>
            <p className="text-xs sm:text-sm font-bold text-neutral-800">
              Check in to this session to play matches, rotate with partners, and record scores.
            </p>
          </div>
          <button
            type="button"
            onClick={handleJoin}
            disabled={isJoining}
            data-testid="join-open-play-button"
            className="py-3 px-6 rounded-2xl bg-black hover:bg-neutral-800 text-white text-sm sm:text-sm font-bold border-2 border-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-60 cursor-pointer shrink-0 transition-transform"
          >
            {isJoining ? "Joining..." : "Join Open Play"}
          </button>
        </section>
      )}

      {/* Attendance & Players + Add Game: tabbed BottomSheet when completed */}
      {!isSessionActive && canRevise && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setReviseTab("game");
              setShowReviseSession(true);
            }}
            aria-expanded={showReviseSession}
            data-testid="toggle-revise-session"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-2xl border-2 border-black bg-accent hover:bg-accent-hover px-5 py-3.5 text-base font-black text-black shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
          >
            <PencilIcon className="h-4 w-4 shrink-0 stroke-[2.5]" />
            <span>Revise Session</span>
          </button>
          <p className="text-xs font-bold text-neutral-600 text-center sm:text-right">
            Log late games, add players, or update check-ins
          </p>
        </div>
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
      {/* Attendance & Players Section */}
      {(isSessionActive || reviseTab === "players") && (
      <div className={isSessionActive ? "grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 items-start" : "space-y-6"}>
      {/* Checked-in Players Section */}
      <CheckedInPlayersSection
        isSessionActive={isSessionActive}
        canRevise={canRevise}
        isOrganizer={isOrganizer}
        checkedInCount={checkedInPlayers.length}
        visibleChipPlayers={visibleChipPlayers}
        viewerPlayerId={currentViewerPlayerId}
        canViewPlayerRating={canViewPlayerRating}
        chipsRef={chipsRef}
        chipOverflowed={chipOverflowed}
        chipsExpanded={chipsExpanded}
        onToggleChips={toggleChips}
        onOpenAddSheet={() => setIsAddSheetOpen(true)}
        onRemovePlayer={handleRemovePlayer}
      />
      </div>
      )}

      {/* Primary Games Section (Below Attendance & Players) */}
      {(isSessionActive || reviseTab === "game") && (
      <div className="space-y-6">
        {/* Submit Game Section */}
          {(isSessionActive || canRevise) && (
            <SubmitGameCard
              isSessionActive={isSessionActive}
              isMember={isMember}
              isViewerCheckedIn={isViewerCheckedIn}
              isJoining={isJoining}
              selectablePlayerCount={selectableGamePlayers.length}
              matchType={matchType}
              canRotate={gameForm.canRotate}
              t1p1={t1p1}
              t1p2={t1p2}
              t2p1={t2p1}
              t2p2={t2p2}
              hasT1P2={hasT1P2}
              hasT2P2={hasT2P2}
              t1Score={t1Score}
              t2Score={t2Score}
              isT1Winner={gameForm.isT1Winner}
              isT2Winner={gameForm.isT2Winner}
              isSubmittingGame={isSubmittingGame}
              celebratePickleId={celebratePickleId}
              getSlotOptions={gameForm.getSlotOptions}
              onChangeMatchType={gameForm.changeMatchType}
              onClearSlots={gameForm.clearSlots}
              onRotatePartners={handleRotatePartners}
              onJoin={handleJoin}
              onSubmit={handleSubmitGame}
              onSelectWinner={gameForm.selectWinner}
              onSelectPlayer={gameForm.selectPlayer}
              onT1ScoreChange={setT1Score}
              onT2ScoreChange={setT2Score}
            />
      )}
      </div>
      )}
        </ReviseSessionContainer>
      )}

      {/* Games Played Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span
                className="inline-block w-1.5 h-6 rounded-full bg-accent border border-black shrink-0"
                aria-hidden="true"
              />
              <h2 className="font-display text-2xl font-black uppercase tracking-tight text-black leading-none">
                Games Played
              </h2>
            </div>
            <p className="text-xs font-bold text-neutral-700 pl-4">
              {completedMatches.length} completed game{completedMatches.length === 1 ? "" : "s"}
            </p>
          </div>
          {allMatches.length > 0 && currentViewerPlayerId && (
            <div
              className="inline-flex rounded-xl border-2 border-black bg-white p-0.5"
              role="group"
              aria-label="Filter games"
            >
              <button
                type="button"
                onClick={() => setGamesFilter("all")}
                aria-pressed={gamesFilter === "all"}
                className={`px-3 py-1 rounded-lg text-xs font-black transition-colors cursor-pointer ${
                  gamesFilter === "all"
                    ? "bg-black text-white"
                    : "text-neutral-600 hover:text-black"
                }`}
              >
                All ({allMatches.length})
              </button>
              <button
                type="button"
                onClick={() => setGamesFilter("my_games")}
                aria-pressed={gamesFilter === "my_games"}
                className={`px-3 py-1 rounded-lg text-xs font-black transition-colors cursor-pointer ${
                  gamesFilter === "my_games"
                    ? "bg-black text-white"
                    : "text-neutral-600 hover:text-black"
                }`}
              >
                My Games
              </button>
            </div>
          )}
        </div>

        {allMatches.length === 0 ? (
          <p className="text-xs font-bold text-neutral-600 italic py-2">
            No games submitted yet for this session. Record your first game above!
          </p>
        ) : visibleMatches.length === 0 ? (
          <p className="text-sm font-bold text-neutral-600">
            You didn&apos;t play in any games this session.
          </p>
        ) : (
          <div className="space-y-2.5" data-testid="open-play-matches-list">
            {visibleMatches.map(({ match: m, gameNumber }) => {
              if (editingMatchId === m.id) {
                return (
                  <OpenPlayGameEditForm
                    key={m.id}
                    match={m}
                    gameNumber={gameNumber}
                    editMatchType={gameEdit.editMatchType}
                    editT1p1={editT1p1}
                    editT1p2={editT1p2}
                    editT2p1={editT2p1}
                    editT2p2={editT2p2}
                    editHasT1P2={editHasT1P2}
                    editHasT2P2={editHasT2P2}
                    editT1Score={editT1Score}
                    editT2Score={editT2Score}
                    isSavingEdit={gameEdit.isSavingEdit}
                    getSlotOptions={gameEdit.getSlotOptions}
                    onPickDoubles={gameEdit.pickDoubles}
                    onPickSingles={gameEdit.pickSingles}
                    onPick2v1={gameEdit.pick2v1}
                    onSelectPlayer={gameEdit.selectPlayer}
                    onT1ScoreChange={gameEdit.setEditT1Score}
                    onT2ScoreChange={gameEdit.setEditT2Score}
                    onSubmit={handleSaveEdit}
                    onCancel={handleCancelEdit}
                  />
                );
              }
              return (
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
                  onEdit={handleStartEdit}
                  onDelete={handleDeleteMatch}
                />
              );
          })}
          </div>
        )}
      </section>

      <ConfirmDialog
        isOpen={pendingConfirm !== null}
        onClose={() => setPendingConfirm(null)}
        onConfirm={() => {
          const action = pendingConfirm;
          setPendingConfirm(null);
          if (action?.kind === "end") void performEndSession();
          else if (action?.kind === "delete") void performDeleteMatch(action.matchId);
        }}
        disabled={isEnding}
        dataTestId={pendingConfirm?.kind === "end" ? "end-session-dialog" : "delete-game-dialog"}
        title={pendingConfirm?.kind === "end" ? "End this session?" : "Delete this game?"}
        description={
          pendingConfirm?.kind === "end"
            ? endSessionWarning("open_play", 0)
            : "The result is removed from this session and from everyone's stats."
        }
        confirmText={pendingConfirm?.kind === "end" ? "End session" : "Delete game"}
        cancelText={pendingConfirm?.kind === "end" ? "Keep playing" : "Keep game"}
        confirmDataTestId={pendingConfirm?.kind === "end" ? "confirm-end-session-button" : "confirm-delete-game-button"}
        cancelDataTestId={pendingConfirm?.kind === "end" ? "cancel-end-session-button" : undefined}
      />

      {pendingDuplicateSubmission && (
        <DuplicateWarningModal
          team1Score={pendingDuplicateSubmission.team1Score}
          team2Score={pendingDuplicateSubmission.team2Score}
          onCancel={handleCancelDuplicateSubmission}
          onConfirm={handleConfirmDuplicateSubmission}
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
          onAddRosterPlayer={handleAddRosterPlayer}
          onAddAccount={handleAddAccount}
          onAddSharedGuest={handleAddSharedGuest}
          onAddGuest={handleAddGuest}
        />
      )}

      {(isOrganizer || isHost) && (
        <BottomSheet
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          ariaLabel="Import players"
          closeButtonAriaLabel="Close import players dialog"
          dataTestId="session-import-players-sheet"
        >
          <div className="pr-14">
            <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black leading-none">
              Import Players
            </h2>
            <p className="text-xs font-bold text-neutral-600 mt-1">
              Paste a list, copy from another group, or upload a CSV to add players to this session.
            </p>
          </div>
          <ImportPlayersPanel
            groupId={groupId}
            sessionId={session.id}
            existingPlayers={localPlayers}
            sessionPlayerIds={presentPlayerIds}
            onImported={(importedPlayers, summaryMessage) => {
              setLocalPlayers((prev) => {
                const existingIds = new Set(prev.map((p) => p.id));
                const newlyCreated = importedPlayers.filter((p) => !existingIds.has(p.id));
                return newlyCreated.length > 0 ? [...prev, ...newlyCreated] : prev;
              });
              setLocalAttendance((prev) => {
                const importedIds = new Set(importedPlayers.map((p) => p.id));
                const retained = prev.filter((a) => !importedIds.has(a.playerId));
                return [
                  ...retained,
                  ...importedPlayers.map((p) => ({
                    sessionId: session.id,
                    playerId: p.id,
                    joinedRound: 1,
                    leftRound: null,
                  })),
                ];
              });
              setIsImportModalOpen(false);
              showToast(summaryMessage);
            }}
          />
        </BottomSheet>
      )}
    </div>
  );
}
