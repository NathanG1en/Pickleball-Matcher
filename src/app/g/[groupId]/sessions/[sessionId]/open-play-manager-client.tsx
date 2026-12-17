"use client";

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { BackButton } from "@/components/groups/back-button";
import { Toast } from "@/components/ui/toast";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { endSessionWarning } from "@/components/groups/end-session-now-button";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { PickleCelebration, isPickleScore } from "@/components/results/pickle-celebration";
import { SessionNameEditor } from "@/components/sessions/session-name-editor";
import { SessionOptionsMenu } from "@/components/sessions/session-options-menu";
import { FilterablePlayerSelect } from "@/components/groups/filterable-player-select";
import { ImportPlayersPanel } from "@/components/groups/import-players-panel";
import {
  computeViewerRatingChange,
  eloToDupr,
  formatDupr,
  formatSessionDuprDelta,
} from "@/lib/domain/rating-display";
import { toTitleCase } from "@/lib/utils/format-name";
import { SessionHighlights } from "@/components/sessions/session-highlights";
import { MatchTeamNames } from "@/components/sessions/match-team-names";
import {
  sortPlayersWithPinned,
  usePinnedPlayerIds,
} from "@/lib/storage/pinned-players";
import {
  dismissDuplicateWarning,
  useDismissedDuplicates,
} from "@/lib/storage/dismissed-duplicates";
import {
  areGamesDuplicate,
  detectDuplicateMatchPairs,
} from "@/lib/sessions/duplicate-games";
import { useRouter } from "next/navigation";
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
import { buildOpenPlaySyncStamp } from "@/lib/sessions/live-stamp";
import { createIdempotencyKey } from "@/lib/utils/idempotency";
import { markSessionEnded } from "@/lib/animations/session-signoff";
import { isStaleSessionError } from "@/lib/sessions/stale-session";
import type {
  AttendanceRecord,
  MatchPlayerRecord,
  MatchRecord,
  PlayerRecord,
  SessionRecord,
  StartedRoundRecord,
} from "@/lib/domain/types";

import { RatingSlider, RATING_TICKS, type RatingTick } from "@/components/ui/rating-slider";
import { ClientDate, ClientTime } from "@/components/ui/client-date-time";
import { formatSessionDate } from "@/lib/utils/date";
import { useHydrated } from "@/lib/utils/hydration";
import {
  ArrowLeftRightIcon,
  ChevronDownIcon,
  CrownIcon,
  PencilIcon,
  RotateCwIcon,
  UserPlusIcon,
  UsersIcon,
  XIcon,
} from "@/components/ui/icons";
import {
  DISMISS_GUEST_DESC_STORAGE_KEY,
  getGuestDescDismissedSnapshot,
  subscribeGuestDescDismissed,
} from "@/components/groups/group-organizers-panel";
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

function ReviseSessionContainer({
  inSheet,
  isOpen,
  onClose,
  reviseTab,
  onSelectTab,
  playerCount,
  children,
}: {
  readonly inSheet: boolean;
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly reviseTab: "game" | "players";
  readonly onSelectTab: (tab: "game" | "players") => void;
  readonly playerCount: number;
  readonly children: React.ReactNode;
}) {
  if (!inSheet) {
    return <>{children}</>;
  }

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Revise Session"
      dataTestId="revise-session-sheet"
      className="md:max-w-xl"
    >
      <div className="space-y-4">
        <div className="space-y-3">
          <h2 className="font-display text-2xl font-black uppercase tracking-tight text-black leading-none">
            Revise Session
          </h2>
          <div
            className="grid grid-cols-2 rounded-xl border-2 border-[#111] bg-white p-1 gap-1"
            role="tablist"
            aria-label="Revise session sections"
          >
            <button
              type="button"
              role="tab"
              aria-selected={reviseTab === "game"}
              data-testid="revise-tab-game"
              onClick={() => onSelectTab("game")}
              className={`py-2 px-3 rounded-lg text-xs font-black uppercase tracking-wider transition-colors cursor-pointer ${
                reviseTab === "game"
                  ? "bg-[#111] text-white"
                  : "text-neutral-600 hover:text-black"
              }`}
            >
              Add Game
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={reviseTab === "players"}
              data-testid="revise-tab-players"
              onClick={() => onSelectTab("players")}
              className={`py-2 px-3 rounded-lg text-xs font-black uppercase tracking-wider transition-colors cursor-pointer ${
                reviseTab === "players"
                  ? "bg-[#111] text-white"
                  : "text-neutral-600 hover:text-black"
              }`}
            >
              Players ({playerCount})
            </button>
          </div>
        </div>
        {children}
      </div>
    </BottomSheet>
  );
}

export interface DuplicateWarningModalProps {
  readonly team1Score: number;
  readonly team2Score: number;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

export function DuplicateWarningModal({
  team1Score,
  team2Score,
  onCancel,
  onConfirm,
}: DuplicateWarningModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      role="presentation"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="duplicate-game-title"
        className="w-full max-w-md space-y-4 rounded-2xl border-2 border-[#111] bg-[#FFFDF7] p-6 sm:p-7 shadow-[4px_4px_0px_0px_#111]"
      >
        <h2 id="duplicate-game-title" className="font-display text-2xl font-black uppercase tracking-tight">
          Same game?
        </h2>
        <p className="text-sm font-bold text-neutral-700 leading-relaxed">
          A game with these players and score ({team1Score}–{team2Score}) is already in this session.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
          <button
            type="button"
            onClick={onCancel}
            data-testid="duplicate-modal-cancel-button"
            className="rounded-2xl border-2 border-black bg-white hover:bg-neutral-100 px-4 py-3 text-center text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer"
          >
            It&apos;s a Duplicate
          </button>
          <button
            type="button"
            onClick={onConfirm}
            data-testid="duplicate-modal-confirm-button"
            className="rounded-2xl border-2 border-black bg-[#ccff00] hover:bg-[#b8eb00] px-4 py-3 text-center text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer"
          >
            It&apos;s a New Game
          </button>
        </div>
      </section>
    </div>
  );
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
    const serverMatchIds = new Set(startedRounds.flatMap((sr) => sr.matches.map((m) => m.id)));
    const pendingLocalMatches = localStartedRounds.flatMap((sr) =>
      sr.matches.filter((m) => !serverMatchIds.has(m.id))
    );
    const pendingLocalMatchPlayers = localStartedRounds.flatMap((sr) =>
      sr.matchPlayers.filter((mp) => !serverMatchIds.has(mp.matchId))
    );
    if (startedRounds.length > 0) {
      setLocalStartedRounds(
        startedRounds.map((sr, idx) =>
          idx === 0
            ? {
                ...sr,
                matches: [...sr.matches, ...pendingLocalMatches],
                matchPlayers: [...sr.matchPlayers, ...pendingLocalMatchPlayers],
              }
            : sr
        )
      );
    } else if (pendingLocalMatches.length > 0) {
      setLocalStartedRounds(localStartedRounds);
    } else {
      setLocalStartedRounds(startedRounds);
    }
  }

  const [deletedMatchIds, setDeletedMatchIds] = useState<Set<string>>(() => new Set());
  const [gamesFilter, setGamesFilter] = useState<"all" | "my_games">("all");

  // Games list from started rounds (excludes deleted/cancelled games)
  const allMatches = useMemo(() => localStartedRounds.flatMap((sr) =>
    sr.matches
      .filter((m) => m.status !== "cancelled" && !deletedMatchIds.has(m.id))
      .map((m) => {
        const t1MPs = sr.matchPlayers.filter((mp) => mp.matchId === m.id && mp.team === 1);
        const t2MPs = sr.matchPlayers.filter((mp) => mp.matchId === m.id && mp.team === 2);
        const t1 = t1MPs.map((mp) => playerMap.get(mp.playerId)?.name ?? mp.playerId);
        const t2 = t2MPs.map((mp) => playerMap.get(mp.playerId)?.name ?? mp.playerId);
        return {
          ...m,
          team1PlayerIds: t1MPs.map((mp) => mp.playerId),
          team2PlayerIds: t2MPs.map((mp) => mp.playerId),
          team1Names: t1,
          team2Names: t2,
        };
      }),
  ), [localStartedRounds, playerMap, deletedMatchIds]);

  const completedMatches = useMemo(
    () => allMatches.filter((m) => m.status === "completed"),
    [allMatches],
  );

  const numberedMatches = useMemo(
    () => allMatches.map((m, idx) => ({ match: m, gameNumber: idx + 1 })),
    [allMatches],
  );

  const visibleMatches = useMemo(() => {
    if (gamesFilter === "my_games" && currentViewerPlayerId) {
      return numberedMatches.filter(
        ({ match }) =>
          match.team1PlayerIds.includes(currentViewerPlayerId) ||
          match.team2PlayerIds.includes(currentViewerPlayerId),
      );
    }
    return numberedMatches;
  }, [numberedMatches, gamesFilter, currentViewerPlayerId]);

  const duplicateMatchPairs = useMemo(() => {
    const candidates = allMatches
      .map((m, idx) => ({
        id: m.id,
        gameNumber: idx + 1,
        team1PlayerIds: m.team1PlayerIds,
        team2PlayerIds: m.team2PlayerIds,
        team1Score: m.team1Score,
        team2Score: m.team2Score,
        completedAt: m.completedAt,
      }))
      .filter((m) => m.team1Score !== null && m.team2Score !== null);
    return detectDuplicateMatchPairs(candidates);
  }, [allMatches]);

  const openPlayPlayerStats = useMemo(() => {
    const participantIds = new Set<string>();
    for (const p of checkedInPlayers) {
      participantIds.add(p.id);
    }
    for (const m of completedMatches) {
      for (const id of [...m.team1PlayerIds, ...m.team2PlayerIds]) {
        participantIds.add(id);
      }
    }

    return Array.from(participantIds)
      .map((pId) => {
        const player = playerMap.get(pId);
        let gamesPlayed = 0;
        let wins = 0;
        let losses = 0;

        for (const m of completedMatches) {
          if (m.team1Score === null || m.team2Score === null) continue;
          const isT1 = m.team1PlayerIds.includes(pId);
          const isT2 = m.team2PlayerIds.includes(pId);
          if (!isT1 && !isT2) continue;
          gamesPlayed += 1;
          if (isT1 && m.team1Score > m.team2Score) wins += 1;
          else if (isT2 && m.team2Score > m.team1Score) wins += 1;
          else losses += 1;
        }

        const winRate = gamesPlayed > 0 ? Math.round((wins / gamesPlayed) * 100) : 0;
        return {
          id: pId,
          name: player?.name ?? pId,
          gamesPlayed,
          wins,
          losses,
          winRate,
        };
      })
      .sort((a, b) => b.wins - a.wins || b.winRate - a.winRate || a.name.localeCompare(b.name));
  }, [checkedInPlayers, completedMatches, playerMap]);

  const viewerSessionStats = currentViewerPlayerId
    ? openPlayPlayerStats.find((stat) => stat.id === currentViewerPlayerId) ?? {
        id: currentViewerPlayerId,
        name: playerMap.get(currentViewerPlayerId)?.name ?? "You",
        gamesPlayed: 0,
        wins: 0,
        losses: 0,
        winRate: 0,
      }
    : null;

  const viewerRatingChange = useMemo(
    () => computeViewerRatingChange(localStartedRounds, currentViewerPlayerId, deletedMatchIds),
    [localStartedRounds, deletedMatchIds, currentViewerPlayerId],
  );

  const [showReviseSession, setShowReviseSession] = useState(false);
  const [reviseTab, setReviseTab] = useState<"game" | "players">("game");

  const formatDurationMinutes = (startMs: number, endMs: number): string => {
    const diffMinutes = Math.max(1, Math.round((endMs - startMs) / (1000 * 60)));
    const hours = Math.floor(diffMinutes / 60);
    const mins = diffMinutes % 60;
    return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
  };

  let durationFormatted: string | null = null;
  if (currentSession.endedAt && currentSession.startedAt) {
    const startMs = new Date(currentSession.startedAt).getTime();
    const endMs = new Date(currentSession.endedAt).getTime();
    durationFormatted = formatDurationMinutes(startMs, endMs);
  }

  const viewerAttendance = currentViewerPlayerId
    ? localAttendance.find((a) => a.playerId === currentViewerPlayerId)
    : undefined;

  let viewerTimeRange: { start: Date; end: Date; durationFormatted: string } | null = null;
  if (
    currentSession.endedAt &&
    currentSession.startedAt &&
    currentViewerPlayerId &&
    (viewerAttendance || (viewerSessionStats && viewerSessionStats.gamesPlayed > 0))
  ) {
    const sessionStartMs = new Date(currentSession.startedAt).getTime();
    const sessionEndMs = new Date(currentSession.endedAt).getTime();
    const rawJoinedMs = viewerAttendance?.joinedAt
      ? new Date(viewerAttendance.joinedAt).getTime()
      : sessionStartMs;
    const rawLeftMs = viewerAttendance?.leftAt
      ? new Date(viewerAttendance.leftAt).getTime()
      : sessionEndMs;
    const clampedStartMs = Math.min(sessionEndMs, Math.max(sessionStartMs, rawJoinedMs));
    const clampedEndMs = Math.min(sessionEndMs, Math.max(clampedStartMs, rawLeftMs));
    viewerTimeRange = {
      start: new Date(clampedStartMs),
      end: new Date(clampedEndMs),
      durationFormatted: formatDurationMinutes(clampedStartMs, clampedEndMs),
    };
  }

  // User/client-local match submission state
  const isViewerPresent = Boolean(
    currentViewerPlayerId && presentPlayerIds.has(currentViewerPlayerId),
  );

  const [matchType, setMatchType] = useState<"doubles" | "singles" | "2v1">(initialMatchType);
  const [twoVOneSoloTeam, setTwoVOneSoloTeam] = useState<1 | 2>(2);
  const hasT1P2 = matchType === "doubles" || (matchType === "2v1" && twoVOneSoloTeam === 2);
  const hasT2P2 = matchType === "doubles" || (matchType === "2v1" && twoVOneSoloTeam === 1);
  const [t1p1, setT1p1] = useState(() => (isViewerPresent && currentViewerPlayerId ? currentViewerPlayerId : ""));
  const [t1p2, setT1p2] = useState("");
  const [t2p1, setT2p1] = useState("");
  const [t2p2, setT2p2] = useState("");
  const [t1Score, setT1Score] = useState("");
  const [t2Score, setT2Score] = useState("");
  const [rotateBase, setRotateBase] = useState<[string, string, string, string] | null>(null);

  // Local record of the most recent game submitted by this user/device in this session
  const [lastSubmittedGame, setLastSubmittedGame] = useState<{
    matchType: "doubles" | "singles" | "2v1";
    team1PlayerIds: string[];
    team2PlayerIds: string[];
  } | null>(null);

  const parsedT1 = parseInt(t1Score, 10);
  const parsedT2 = parseInt(t2Score, 10);
  const isT1Winner = !isNaN(parsedT1) && (isNaN(parsedT2) ? parsedT1 >= 11 : parsedT1 > parsedT2);
  const isT2Winner = !isNaN(parsedT2) && (isNaN(parsedT1) ? parsedT2 >= 11 : parsedT2 > parsedT1);

  const handleSelectWinner = (team: 1 | 2) => {
    if (team === 1) {
      setT1Score("11");
      const curT2 = parseInt(t2Score, 10);
      if (curT2 >= 11) {
        setT2Score("");
      }
    } else {
      setT2Score("11");
      const curT1 = parseInt(t1Score, 10);
      if (curT1 >= 11) {
        setT1Score("");
      }
    }
  };

  // Automatically populate viewer as first player upon joining if not set
  const [hasSetInitialViewer, setHasSetInitialViewer] = useState(() =>
    Boolean(currentViewerPlayerId && presentPlayerIds.has(currentViewerPlayerId)),
  );
  if (!hasSetInitialViewer && currentViewerPlayerId && presentPlayerIds.has(currentViewerPlayerId)) {
    setHasSetInitialViewer(true);
    if (!t1p1) {
      setT1p1(currentViewerPlayerId);
    }
  }

  // Check if a player is selected in another slot in the current match
  const isPlayerSelectedElsewhere = (
    playerId: string,
    currentSlot: "t1p1" | "t1p2" | "t2p1" | "t2p2",
  ) => {
    if (!playerId) return false;
    if (currentSlot !== "t1p1" && t1p1 === playerId) return true;
    if (currentSlot !== "t1p2" && hasT1P2 && t1p2 === playerId) return true;
    if (currentSlot !== "t2p1" && t2p1 === playerId) return true;
    if (currentSlot !== "t2p2" && hasT2P2 && t2p2 === playerId) return true;
    return false;
  };

  const handleSelectGamePlayer = (
    slot: "t1p1" | "t1p2" | "t2p1" | "t2p2",
    playerId: string,
  ) => {
    if (playerId) {
      if (slot !== "t1p1" && t1p1 === playerId) setT1p1("");
      if (slot !== "t1p2" && t1p2 === playerId) setT1p2("");
      if (slot !== "t2p1" && t2p1 === playerId) setT2p1("");
      if (slot !== "t2p2" && t2p2 === playerId) setT2p2("");
    }
    if (slot === "t1p1") setT1p1(playerId);
    else if (slot === "t1p2") setT1p2(playerId);
    else if (slot === "t2p1") setT2p1(playerId);
    else if (slot === "t2p2") setT2p2(playerId);
  };

  const getSlotOptions = (slot: "t1p1" | "t1p2" | "t2p1" | "t2p2") => {
    return selectableGamePlayers.map((p) => ({
      id: p.id,
      name: p.name,
      selectedElsewhere: isPlayerSelectedElsewhere(p.id, slot),
    }));
  };

  // Drawer & Tab state
  const [isPlayersDrawerOpen, setIsPlayersDrawerOpen] = useState(true);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [addPlayerTab, setAddPlayerTab] = useState<"member" | "guest">(() =>
    availableRosterPlayers.length > 0 ? "member" : "guest"
  );

  // Guest / Add player state
  const [guestName, setGuestName] = useState("");
  const [guestGender, setGuestGender] = useState<"male" | "female">("male");
  const [guestRating, setGuestRating] = useState(3.5);

  const isGuestDescDismissed = useSyncExternalStore(
    subscribeGuestDescDismissed,
    getGuestDescDismissedSnapshot,
    getGuestDescDismissedSnapshot
  );

  const handleDismissGuestDesc = () => {
    try {
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(DISMISS_GUEST_DESC_STORAGE_KEY, "true");
        window.dispatchEvent(new Event("pickleball_guest_desc_dismissed"));
      }
    } catch {
      // sessionStorage unavailable
    }
  };

  const rosterPlayerOptions = useMemo(
    () =>
      availableRosterPlayers.map((p) => ({
        id: p.id,
        name: `${p.name} (${formatDupr(p.rating)})`,
        isPinned: pinnedPlayerIds.has(p.id),
      })),
    [availableRosterPlayers, pinnedPlayerIds],
  );

  // Loading & feedback states
  const [pickledGameId, setPickledGameId] = useState<string | null>(null);
  const [isSubmittingGame, setIsSubmittingGame] = useState(false);
  const [isAddingGuest, setIsAddingGuest] = useState(false);
  const [isAddingPlayer, setIsAddingPlayer] = useState(false);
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
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const setError = (message: string | null) => {
    if (message && isStaleSessionError(message)) {
      setRawError(null);
      if (toastTimeoutRef.current !== null) clearTimeout(toastTimeoutRef.current);
      setSuccessToast("Session updated — syncing latest changes…");
      toastTimeoutRef.current = setTimeout(() => {
        setSuccessToast(null);
        toastTimeoutRef.current = null;
      }, 3000);
      router.refresh();
      return;
    }
    setRawError(message);
  };
  const [guestAddedPopup, setGuestAddedPopup] = useState<string | null>(null);
  const guestPopupTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (toastTimeoutRef.current !== null) clearTimeout(toastTimeoutRef.current);
    if (guestPopupTimeoutRef.current !== null) clearTimeout(guestPopupTimeoutRef.current);
  }, []);

  // Live Sync polling effect to keep session state in sync across devices.
  // Polls a GET Route Handler so background sync never blocks Server Action mutations.
  const openPlayStampRef = useRef<string>(
    buildOpenPlaySyncStamp(session, players, attendance, startedRounds),
  );

  useEffect(() => {
    openPlayStampRef.current = buildOpenPlaySyncStamp(
      currentSession,
      localPlayers,
      localAttendance,
      localStartedRounds,
    );
  }, [currentSession, localPlayers, localAttendance, localStartedRounds]);

  useEffect(() => {
    if (!isSessionActive) return;

    let isSubscribed = true;
    let inFlight = false;
    const baseSyncUrl = `/api/groups/${encodeURIComponent(groupId)}/sessions/${encodeURIComponent(session.id)}/open-play-sync`;

    const reviveDate = (value: Date | string | null | undefined): Date | null => {
      if (!value) return null;
      return value instanceof Date ? value : new Date(value);
    };

    const performSync = async () => {
      if (inFlight || (typeof document !== "undefined" && document.hidden)) return;
      inFlight = true;
      try {
        const stampParam = openPlayStampRef.current;
        const url = stampParam
          ? `${baseSyncUrl}?stamp=${encodeURIComponent(stampParam)}`
          : baseSyncUrl;
        const response = await fetch(url, { cache: "no-store" });
        if (!response.ok) return;
        const res = (await response.json()) as {
          ok: boolean;
          unchanged?: boolean;
          stamp?: string;
          data?: {
            session: SessionRecord;
            players: PlayerRecord[];
            attendance: AttendanceRecord[];
            startedRounds: StartedRoundRecord[];
          };
        };
        if (!isSubscribed || !res.ok) return;
        if (res.unchanged || !res.data) {
          if (res.stamp) openPlayStampRef.current = res.stamp;
          return;
        }
        if (res.stamp) openPlayStampRef.current = res.stamp;

        const serverSession: SessionRecord = {
          ...res.data.session,
          startedAt: reviveDate(res.data.session.startedAt) ?? new Date(),
          endedAt: reviveDate(res.data.session.endedAt),
        };
        const serverPlayers: PlayerRecord[] = res.data.players;
        const serverAttendance = res.data.attendance;
        const serverStartedRounds: StartedRoundRecord[] = res.data.startedRounds.map((sr) => ({
          ...sr,
          round: {
            ...sr.round,
            createdAt: reviveDate(sr.round.createdAt) ?? new Date(),
            startedAt: reviveDate(sr.round.startedAt) ?? new Date(),
            completedAt: reviveDate(sr.round.completedAt),
          },
          matches: sr.matches.map((m) => ({
            ...m,
            completedAt: reviveDate(m.completedAt),
          })),
        }));

        setLocalPlayers((prev) => {
          const serverIds = new Set(serverPlayers.map((p) => p.id));
          const pendingLocal = prev.filter((p) => !serverIds.has(p.id));
          return [...serverPlayers, ...pendingLocal];
        });

        setLocalAttendance((prev) => {
          const serverPids = new Set(serverAttendance.map((a) => a.playerId));
          const pendingLocal = prev.filter((a) => !serverPids.has(a.playerId));
          return [...serverAttendance, ...pendingLocal];
        });

        setLocalStartedRounds((prev) => {
          const serverMatchIds = new Set(serverStartedRounds.flatMap((sr) => sr.matches.map((m) => m.id)));
          const pendingLocalMatches = prev.flatMap((sr) =>
            sr.matches.filter((m) => !serverMatchIds.has(m.id) && m.id.startsWith("opt_"))
          );
          const pendingLocalMatchPlayers = prev.flatMap((sr) =>
            sr.matchPlayers.filter((mp) => !serverMatchIds.has(mp.matchId) && mp.matchId.startsWith("opt_"))
          );
          if (serverStartedRounds.length > 0) {
            return serverStartedRounds.map((sr, idx) =>
              idx === 0
                ? {
                    ...sr,
                    matches: [...sr.matches, ...pendingLocalMatches],
                    matchPlayers: [...sr.matchPlayers, ...pendingLocalMatchPlayers],
                  }
                : sr
            );
          }
          return serverStartedRounds;
        });

        if (serverSession.status === "completed" && currentSession.status === "active") {
          setCurrentSession(serverSession);
          router.refresh();
        }
      } catch {
        // Silently catch background poll failures
      } finally {
        inFlight = false;
      }
    };

    const intervalId = setInterval(performSync, 5000);

    const handleVisibilityChange = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        void performSync();
      }
    };

    const handleOnline = () => {
      void performSync();
    };

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("online", handleOnline);
    }

    return () => {
      isSubscribed = false;
      clearInterval(intervalId);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("online", handleOnline);
      }
    };
  }, [groupId, session.id, isSessionActive, router, currentSession.status]);

  const showToast = (msg: string) => {
    if (guestPopupTimeoutRef.current !== null) {
      clearTimeout(guestPopupTimeoutRef.current);
      guestPopupTimeoutRef.current = null;
    }
    setGuestAddedPopup(null);
    if (toastTimeoutRef.current !== null) clearTimeout(toastTimeoutRef.current);
    setSuccessToast(msg);
    toastTimeoutRef.current = setTimeout(() => {
      setSuccessToast(null);
      toastTimeoutRef.current = null;
    }, 3000);
  };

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
      } else {
        setError(res.error ?? "Failed to join session.");
      }
    } catch {
      setError("An unexpected error occurred while joining.");
    } finally {
      setIsJoining(false);
    }
  };

  const handleAddGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim()) return;
    setIsAddingGuest(true);
    setError(null);
    const ratingToAdd = guestRating;
    const genderToAdd = guestGender;
    try {
      const res = await addOpenPlayGuestAction({
        groupId,
        sessionId: session.id,
        guestName: guestName.trim(),
        gender: genderToAdd,
        initialRating: ratingToAdd,
      });
      if (res.ok) {
        const guestPlayer = res.data;
        setLocalPlayers((prev) => {
          if (prev.some((p) => p.id === guestPlayer.id)) return prev;
          return [...prev, guestPlayer];
        });
        setLocalAttendance((prev) => {
          const filtered = prev.filter((a) => a.playerId !== guestPlayer.id);
          return [
            ...filtered,
            {
              sessionId: session.id,
              playerId: guestPlayer.id,
              joinedRound: 1,
              leftRound: null,
            },
          ];
        });
        setGuestName("");
        setGuestGender("male");
        setGuestRating(3.5);
        if (guestPopupTimeoutRef.current !== null) clearTimeout(guestPopupTimeoutRef.current);
        setGuestAddedPopup(guestPlayer.name);
        guestPopupTimeoutRef.current = setTimeout(() => {
          setGuestAddedPopup(null);
          guestPopupTimeoutRef.current = null;
        }, 10000);
      } else {
        setError(res.error ?? "Failed to add guest.");
      }
    } catch {
      setError("An unexpected error occurred while adding guest.");
    } finally {
      setIsAddingGuest(false);
    }
  };

  const handleSelectRosterPlayer = async (playerId: string) => {
    if (!playerId || isAddingPlayer) return;
    setIsAddingPlayer(true);
    setError(null);
    try {
      const res = await addOpenPlayPlayerAction({
        groupId,
        sessionId: session.id,
        playerId,
      });
      if (res.ok) {
        const addedName = playerMap.get(playerId)?.name ?? "Player";
        setLocalAttendance((prev) => {
          const filtered = prev.filter((a) => a.playerId !== playerId);
          return [
            ...filtered,
            {
              sessionId: session.id,
              playerId,
              joinedRound: 1,
              leftRound: null,
            },
          ];
        });
        showToast(`Added ${addedName} to session!`);
      } else {
        setError(res.error ?? "Failed to add player.");
      }
    } catch {
      setError("An unexpected error occurred while adding player.");
    } finally {
      setIsAddingPlayer(false);
    }
  };

  const handleRemovePlayer = async (playerId: string) => {
    setError(null);
    if (t1p1 === playerId) setT1p1("");
    if (t1p2 === playerId) setT1p2("");
    if (t2p1 === playerId) setT2p1("");
    if (t2p2 === playerId) setT2p2("");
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
      } else {
        setError(res.error ?? "Failed to remove player.");
      }
    } catch {
      setError("An unexpected error occurred.");
    }
  };


  // Rotate Partners (Split & Switch) handler
  const canRotate = Boolean(
    (t1p1 && t1p2 && t2p1 && t2p2) ||
      (lastSubmittedGame &&
        lastSubmittedGame.matchType === "doubles" &&
        lastSubmittedGame.team1PlayerIds.length === 2 &&
        lastSubmittedGame.team2PlayerIds.length === 2)
  );

  const handleRotatePartners = () => {
    setError(null);
    let current4: [string, string, string, string] | null = null;
    if (t1p1 && t1p2 && t2p1 && t2p2) {
      current4 = [t1p1, t1p2, t2p1, t2p2];
    } else if (
      lastSubmittedGame &&
      lastSubmittedGame.matchType === "doubles" &&
      lastSubmittedGame.team1PlayerIds.length === 2 &&
      lastSubmittedGame.team2PlayerIds.length === 2
    ) {
      current4 = [
        lastSubmittedGame.team1PlayerIds[0],
        lastSubmittedGame.team1PlayerIds[1],
        lastSubmittedGame.team2PlayerIds[0],
        lastSubmittedGame.team2PlayerIds[1],
      ];
    }

    if (!current4) {
      setError("Please select 4 players first to rotate partners.");
      return;
    }

    const currentSet = new Set(current4);
    let base = rotateBase;
    if (!base || base.length !== 4 || base.some((id) => !currentSet.has(id))) {
      let p1 = current4[0];
      let p2 = current4[1];
      let p3 = current4[2];
      let p4 = current4[3];
      if (currentViewerPlayerId && current4.includes(currentViewerPlayerId) && p1 !== currentViewerPlayerId) {
        const remaining = current4.filter((id) => id !== currentViewerPlayerId);
        p1 = currentViewerPlayerId;
        p2 = remaining[0];
        p3 = remaining[1];
        p4 = remaining[2];
      }
      base = [p1, p2, p3, p4];
      setRotateBase(base);
    }

    const [p1, p2, p3, p4] = base;

    // Determine who is currently partnered with p1
    let currentPartner: string;
    if (t1p1 === p1) currentPartner = t1p2;
    else if (t1p2 === p1) currentPartner = t1p1;
    else if (t2p1 === p1) currentPartner = t2p2;
    else if (t2p2 === p1) currentPartner = t2p1;
    else currentPartner = p2;

    // Cycle combinations: (p1, p2) -> (p1, p3) -> (p1, p4) -> (p1, p2)
    if (currentPartner === p2) {
      // Rotation 1: p1 and p3 vs p2 and p4
      setT1p1(p1);
      setT1p2(p3);
      setT2p1(p2);
      setT2p2(p4);
    } else if (currentPartner === p3) {
      // Rotation 2: p1 and p4 vs p2 and p3
      setT1p1(p1);
      setT1p2(p4);
      setT2p1(p2);
      setT2p2(p3);
    } else {
      // Rotation 3: p1 and p2 vs p3 and p4
      setT1p1(p1);
      setT1p2(p2);
      setT2p1(p3);
      setT2p2(p4);
    }

    setT1Score("");
    setT2Score("");
    showToast("Partners rotated!");
  };

  // Swap sides for singles, doubles, and 2v1
  const canSwapSides =
    matchType === "singles"
      ? Boolean(
          (t1p1 && t2p1) ||
            (lastSubmittedGame && lastSubmittedGame.matchType === "singles")
        )
      : Boolean(
          (t1p1 || t1p2 || t2p1 || t2p2) ||
            (lastSubmittedGame && lastSubmittedGame.matchType === matchType)
        );

  const handleSwapSides = () => {
    setError(null);
    if (matchType === "doubles") {
      let t1_1 = t1p1;
      let t1_2 = t1p2;
      let t2_1 = t2p1;
      let t2_2 = t2p2;

      if (
        !t1_1 &&
        !t1_2 &&
        !t2_1 &&
        !t2_2 &&
        lastSubmittedGame &&
        lastSubmittedGame.matchType === "doubles"
      ) {
        t1_1 = lastSubmittedGame.team1PlayerIds[0] ?? "";
        t1_2 = lastSubmittedGame.team1PlayerIds[1] ?? "";
        t2_1 = lastSubmittedGame.team2PlayerIds[0] ?? "";
        t2_2 = lastSubmittedGame.team2PlayerIds[1] ?? "";
      }

      setT1p1(t2_1);
      setT1p2(t2_2);
      setT2p1(t1_1);
      setT2p2(t1_2);
    } else if (matchType === "2v1") {
      let t1_1 = t1p1;
      let t1_2 = t1p2;
      let t2_1 = t2p1;
      let t2_2 = t2p2;
      let soloTeam = twoVOneSoloTeam;

      if (
        !t1_1 &&
        !t1_2 &&
        !t2_1 &&
        !t2_2 &&
        lastSubmittedGame &&
        lastSubmittedGame.matchType === "2v1"
      ) {
        t1_1 = lastSubmittedGame.team1PlayerIds[0] ?? "";
        t1_2 = lastSubmittedGame.team1PlayerIds[1] ?? "";
        t2_1 = lastSubmittedGame.team2PlayerIds[0] ?? "";
        t2_2 = lastSubmittedGame.team2PlayerIds[1] ?? "";
        soloTeam = lastSubmittedGame.team1PlayerIds.length === 1 ? 1 : 2;
      }

      setT1p1(t2_1);
      setT1p2(t2_2);
      setT2p1(t1_1);
      setT2p2(t1_2);
      setTwoVOneSoloTeam(soloTeam === 2 ? 1 : 2);
    } else {
      let t1_1 = t1p1;
      let t2_1 = t2p1;

      if (
        !t1_1 &&
        !t2_1 &&
        lastSubmittedGame &&
        lastSubmittedGame.matchType === "singles"
      ) {
        t1_1 = lastSubmittedGame.team1PlayerIds[0] ?? "";
        t2_1 = lastSubmittedGame.team2PlayerIds[0] ?? "";
      }

      setT1p1(t2_1);
      setT2p1(t1_1);
    }
    setT1Score("");
    setT2Score("");
    setRotateBase(null);
    showToast("Sides swapped!");
  };

  // Clear slots handler
  const handleClearSlots = () => {
    setT1p1(currentViewerPlayerId && presentPlayerIds.has(currentViewerPlayerId) ? currentViewerPlayerId : "");
    setT1p2("");
    setT2p1("");
    setT2p2("");
    setT1Score("");
    setT2Score("");
    setTwoVOneSoloTeam(2);
    setRotateBase(null);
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
        setLastSubmittedGame({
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
        setError(res.error ?? "Failed to submit game.");
      }
    } catch {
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
      setError("An unexpected error occurred while submitting game.");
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

  // Edit match state and handlers
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);
  const [editMatchType, setEditMatchType] = useState<"doubles" | "singles" | "2v1">("doubles");
  const [editTwoVOneSoloTeam, setEditTwoVOneSoloTeam] = useState<1 | 2>(2);
  const editHasT1P2 = editMatchType === "doubles" || (editMatchType === "2v1" && editTwoVOneSoloTeam === 2);
  const editHasT2P2 = editMatchType === "doubles" || (editMatchType === "2v1" && editTwoVOneSoloTeam === 1);
  const [editT1p1, setEditT1p1] = useState("");
  const [editT1p2, setEditT1p2] = useState("");
  const [editT2p1, setEditT2p1] = useState("");
  const [editT2p2, setEditT2p2] = useState("");
  const [editT1Score, setEditT1Score] = useState("");
  const [editT2Score, setEditT2Score] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const handleStartEdit = (match: (typeof allMatches)[number]) => {
    setEditingMatchId(match.id);
    const t1Len = match.team1PlayerIds.length;
    const t2Len = match.team2PlayerIds.length;
    if (t1Len === 1 && t2Len === 1) {
      setEditMatchType("singles");
      setEditTwoVOneSoloTeam(2);
    } else if (t1Len + t2Len === 3) {
      setEditMatchType("2v1");
      setEditTwoVOneSoloTeam(t1Len === 1 ? 1 : 2);
    } else {
      setEditMatchType("doubles");
      setEditTwoVOneSoloTeam(2);
    }
    setEditT1p1(match.team1PlayerIds[0] ?? "");
    setEditT1p2(match.team1PlayerIds[1] ?? "");
    setEditT2p1(match.team2PlayerIds[0] ?? "");
    setEditT2p2(match.team2PlayerIds[1] ?? "");
    setEditT1Score(String(match.team1Score ?? ""));
    setEditT2Score(String(match.team2Score ?? ""));
    setError(null);
  };

  const handleCancelEdit = () => {
    setEditingMatchId(null);
    setError(null);
  };

  const isEditPlayerSelectedElsewhere = (
    playerId: string,
    currentSlot: "t1p1" | "t1p2" | "t2p1" | "t2p2",
  ) => {
    if (!playerId) return false;
    if (currentSlot !== "t1p1" && editT1p1 === playerId) return true;
    if (currentSlot !== "t1p2" && editHasT1P2 && editT1p2 === playerId) return true;
    if (currentSlot !== "t2p1" && editT2p1 === playerId) return true;
    if (currentSlot !== "t2p2" && editHasT2P2 && editT2p2 === playerId) return true;
    return false;
  };

  const editSelectablePlayers = useMemo(() => {
    if (!editingMatchId) return checkedInPlayers;
    const editingMatch = allMatches.find((m) => m.id === editingMatchId);
    if (!editingMatch) return checkedInPlayers;
    const ids = new Set(checkedInPlayers.map((p) => p.id));
    const list = [...checkedInPlayers];
    for (const pid of [...editingMatch.team1PlayerIds, ...editingMatch.team2PlayerIds]) {
      if (!ids.has(pid)) {
        const p = playerMap.get(pid);
        if (p) {
          ids.add(p.id);
          list.push(p);
        }
      }
    }
    return list.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  }, [checkedInPlayers, editingMatchId, allMatches, playerMap]);

  const handleSelectEditPlayer = (
    slot: "t1p1" | "t1p2" | "t2p1" | "t2p2",
    playerId: string,
  ) => {
    if (playerId) {
      if (slot !== "t1p1" && editT1p1 === playerId) setEditT1p1("");
      if (slot !== "t1p2" && editT1p2 === playerId) setEditT1p2("");
      if (slot !== "t2p1" && editT2p1 === playerId) setEditT2p1("");
      if (slot !== "t2p2" && editT2p2 === playerId) setEditT2p2("");
    }
    if (slot === "t1p1") setEditT1p1(playerId);
    else if (slot === "t1p2") setEditT1p2(playerId);
    else if (slot === "t2p1") setEditT2p1(playerId);
    else if (slot === "t2p2") setEditT2p2(playerId);
  };

  const getEditSlotOptions = (slot: "t1p1" | "t1p2" | "t2p1" | "t2p2") => {
    return editSelectablePlayers.map((p) => ({
      id: p.id,
      name: p.name,
      selectedElsewhere: isEditPlayerSelectedElsewhere(p.id, slot),
    }));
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
        setEditingMatchId(null);
        showToast("Game updated successfully!");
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

  return (
    <div className="space-y-6 min-w-0 w-full">
      {/* Dismissable Guest Added Popup */}
      {guestAddedPopup && !successToast && (
        <Toast
          testId="guest-added-popup"
          role="status"
          onDismiss={() => {
            if (guestPopupTimeoutRef.current !== null) clearTimeout(guestPopupTimeoutRef.current);
            setGuestAddedPopup(null);
          }}
        >
          <span>you have added &quot;{guestAddedPopup}&quot; to the roster</span>
        </Toast>
      )}

      {/* Toast Notification */}
      {successToast && (
        <Toast
          role="status"
          onDismiss={() => {
            if (toastTimeoutRef.current !== null) clearTimeout(toastTimeoutRef.current);
            setSuccessToast(null);
          }}
        >
          <span>{successToast}</span>
        </Toast>
      )}

      {/* Top Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
        <BackButton
          href={isFromProfile ? "/players" : `/g/${groupId}`}
          label={
            <>
              <span className="sm:hidden">← Back</span>
              <span className="hidden sm:inline">{isFromProfile ? "← Back to Profile" : "← Back to Group"}</span>
            </>
          }
          ariaLabel={isFromProfile ? "Go back to profile" : "Go back"}
          className="inline-flex items-center shrink-0 min-h-11 py-2 px-3 rounded-xl bg-white border-2 border-black font-bold text-sm leading-tight text-black shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5 transition-transform cursor-pointer"
        />
        {(isSessionActive && isViewerCheckedIn && currentViewerPlayerId) || isOrganizer || isHost ? (
          <div className="flex items-center gap-2 shrink-0">
            {isSessionActive && isViewerCheckedIn && currentViewerPlayerId && (
              <button
                type="button"
                onClick={() => handleRemovePlayer(currentViewerPlayerId)}
                data-testid="leave-open-play-button"
                className="inline-flex min-h-11 py-2 shrink-0 items-center justify-center rounded-xl border-2 border-black bg-[#fde047] hover:bg-[#facc15] px-3.5 text-sm font-bold leading-tight text-center text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer"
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
      {!isSessionActive ? (
        <div className="space-y-6" data-testid="completed-session-full-view">
          <header className="min-w-0 space-y-1.5">
            {groupName && (
              <div className="flex items-center gap-2">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full bg-[#C6F832] border border-[#111] shrink-0"
                  aria-hidden="true"
                />
                <span className="text-xs font-black text-black/80 uppercase tracking-widest">
                  {groupName}
                </span>
              </div>
            )}
            <SessionNameEditor
              groupId={groupId}
              sessionId={session.id}
              initialName={initialSessionName}
              canEdit={isOrganizer || isHost}
              headingTag="h1"
              className="font-display text-3xl sm:text-4xl font-black uppercase text-black tracking-tight leading-none"
              onRenamed={(newName) => setSessionName(newName)}
            />
            {sessionName && (
              <p className="text-sm font-bold text-neutral-800">
                <ClientDate
                  date={currentSession.startedAt}
                  options={{
                    weekday: "long",
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                  }}
                />
              </p>
            )}
            <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-neutral-700">
              <ClientTime date={currentSession.startedAt} />
              {currentSession.endedAt && (
                <>
                  <span aria-hidden="true">–</span>
                  <ClientTime date={currentSession.endedAt} />
                </>
              )}
              {durationFormatted && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{durationFormatted}</span>
                </>
              )}
            </div>
          </header>

          {/* Quick Stats Grid */}
          <div
            data-testid="open-play-summary-stats"
            className={`grid ${durationFormatted ? "grid-cols-3" : "grid-cols-2"} rounded-2xl border-2 border-[#111] bg-white divide-x-2 divide-black/10 overflow-hidden text-center py-3`}
          >
            {durationFormatted && (
              <div className="px-2" data-testid="open-play-summary-duration">
                <span className="font-display text-xl sm:text-2xl font-black text-black block leading-none">
                  {durationFormatted}
                </span>
                <span className="text-[11px] sm:text-xs font-bold text-neutral-500 uppercase tracking-wider mt-1 block">
                  Duration
                </span>
              </div>
            )}
            <div className="px-2">
              <span className="font-display text-xl sm:text-2xl font-black text-black block leading-none">
                {completedMatches.length}
              </span>
              <span className="text-[11px] sm:text-xs font-bold text-neutral-500 uppercase tracking-wider mt-1 block">
                {completedMatches.length === 1 ? "Game" : "Games"}
              </span>
            </div>
            <div className="px-2">
              <span className="font-display text-xl sm:text-2xl font-black text-black block leading-none">
                {openPlayPlayerStats.length}
              </span>
              <span className="text-[11px] sm:text-xs font-bold text-neutral-500 uppercase tracking-wider mt-1 block">
                {openPlayPlayerStats.length === 1 ? "Player" : "Players"}
              </span>
            </div>
          </div>

          {/* Personal Session View (when a player is signed in) */}
          {viewerSessionStats && (
            <div
              data-testid="personal-session-summary"
              className="p-4 rounded-2xl border-2 border-[#111] bg-[#C6F832]/25 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-black uppercase tracking-wider text-neutral-800">
                  Your Session
                </span>
                <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold text-neutral-700">
                  <span><strong className="font-black text-black">{viewerSessionStats.wins}</strong> {viewerSessionStats.wins === 1 ? "win" : "wins"}</span>
                  <span aria-hidden="true" className="text-neutral-400">·</span>
                  <span><strong className="font-black text-black">{viewerSessionStats.losses}</strong> {viewerSessionStats.losses === 1 ? "loss" : "losses"}</span>
                  <span aria-hidden="true" className="text-neutral-400">·</span>
                  <span><strong className="font-black text-black">{viewerSessionStats.gamesPlayed}</strong> {viewerSessionStats.gamesPlayed === 1 ? "game" : "games"}</span>
                </div>
              </div>
              {viewerTimeRange && (
                <div
                  data-testid="personal-session-duration"
                  className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm font-bold text-neutral-700"
                >
                  <span>
                    You were there{" "}
                    <strong className="font-black text-black">{viewerTimeRange.durationFormatted}</strong>
                  </span>
                  <span aria-hidden="true" className="text-neutral-400">·</span>
                  <span>
                    <ClientTime date={viewerTimeRange.start} />
                    {" – "}
                    <ClientTime date={viewerTimeRange.end} />
                  </span>
                </div>
              )}
              {viewerRatingChange ? (() => {
                const { formatted: deltaFormatted, isPositive, isNegative } = formatSessionDuprDelta(
                  viewerRatingChange.after - viewerRatingChange.before,
                );
                return (
                  <div data-testid="personal-rating-change" className="flex items-baseline gap-2 flex-wrap pt-1 border-t border-black/10">
                    <span className="text-xs font-black uppercase tracking-wider text-neutral-600">
                      Rating
                    </span>
                    <span className="font-display text-2xl sm:text-3xl font-black text-black">
                      {eloToDupr(viewerRatingChange.before).toFixed(3)}
                      <span className="text-neutral-400 mx-1.5 font-normal">→</span>
                      {eloToDupr(viewerRatingChange.after).toFixed(3)}
                    </span>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-black border ${
                        isPositive
                          ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                          : isNegative
                          ? "bg-red-100 text-red-700 border-red-300"
                          : "bg-neutral-100 text-neutral-700 border-neutral-300"
                      }`}
                    >
                      {deltaFormatted}
                    </span>
                  </div>
                );
              })() : (
                <p data-testid="personal-rating-change" className="text-xs sm:text-sm font-bold text-neutral-600 pt-1 border-t border-black/10">
                  No rated doubles games this session, so your rating didn&apos;t change.
                </p>
              )}
            </div>
          )}

          {error && (
            <div role="alert" className="p-3 bg-red-100 border-2 border-red-500 rounded-xl text-red-700 text-xs font-bold">
              {error}
            </div>
          )}
        </div>
      ) : (
        <header className="bg-[#FFFDF7] border-2 border-[#111] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              <SessionNameEditor
                groupId={groupId}
                sessionId={session.id}
                initialName={initialSessionName}
                canEdit={isOrganizer || isHost}
                headingTag="h1"
                className="font-display text-2xl sm:text-3xl font-black uppercase text-black"
                onRenamed={(newName) => setSessionName(newName)}
              />
              <p className="text-xs font-bold text-neutral-600">
                {groupName ?? "Group"}
                {sessionName ? (
                  <>
                    {" · Started "}
                    <ClientDate date={currentSession.startedAt} />
                  </>
                ) : null}
                {" · Auto-ends after 4 hrs of inactivity"}
              </p>
            </div>
          </div>

          {error && (
            <div role="alert" className="p-3 bg-red-100 border-2 border-red-500 rounded-xl text-red-700 text-xs font-bold">
              {error}
            </div>
          )}
        </header>
      )}

      {session.status === "completed" && (
        <SessionHighlights rounds={localStartedRounds} players={players} excludedMatchIds={deletedMatchIds} />
      )}

      {session.status === "completed" && openPlayPlayerStats.length > 0 && (
        <section className="bg-white border-2 border-[#111] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span
                className="inline-block w-1.5 h-6 rounded-full bg-[#C6F832] border border-[#111] shrink-0"
                aria-hidden="true"
              />
              <h2 className="font-display text-2xl font-black uppercase tracking-tight text-black leading-none">
                Standings
              </h2>
            </div>
            <p className="text-xs font-bold text-neutral-700 pl-4">
              {openPlayPlayerStats.length} player{openPlayPlayerStats.length === 1 ? "" : "s"} · Ranked by wins
            </p>
          </div>
          <div className="divide-y-2 divide-neutral-100">
            {openPlayPlayerStats.map((stat) => (
              <div key={stat.id} className="py-2.5 flex items-center justify-between gap-2">
                <span className="font-bold text-black text-sm truncate">
                  {toTitleCase(stat.name)}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-xs font-black px-2 py-0.5 rounded-lg border-2 border-[#111] bg-neutral-50">
                    {stat.wins}W – {stat.losses}L
                  </span>
                  <span className="text-xs font-bold text-neutral-600 tabular-nums w-9 text-right">
                    {stat.gamesPlayed > 0 ? `${stat.winRate}%` : "—"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Prominent Join Open Play Banner for group members not checked in */}
      {isSessionActive && isMember && !isViewerCheckedIn && (
        <section className="bg-[#ccff00] border-2 border-[#111] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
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
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-2xl border-2 border-black bg-[#ccff00] hover:bg-[#b8eb00] px-5 py-3.5 text-base font-black text-black shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-all cursor-pointer"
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
        {/* Add Players Section */}
          {(isSessionActive || canRevise) && (
            <section
              data-testid="add-players-box"
              className={
                isSessionActive
                  ? "bg-[#FFFDF7] border-2 border-[#111] rounded-2xl p-5 sm:p-6 space-y-4"
                  : "space-y-4"
              }
            >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 flex items-center justify-center rounded-xl border-2 border-black bg-[#ccff00] shrink-0">
                <UserPlusIcon className="h-4 w-4 text-black" />
              </div>
              <h2 className="font-display text-xl font-black uppercase text-black">
                Add Players
              </h2>
            </div>

            {/* Mode Switch Tabs (matching roster style) */}
            <div
              className="flex items-center gap-1.5 p-1 bg-[#FFFDF7] border border-neutral-200 rounded-xl w-fit shrink-0"
              role="tablist"
              aria-label="Add player mode"
            >
              <button
                type="button"
                role="tab"
                id="tab-add-member"
                aria-selected={addPlayerTab === "member"}
                aria-controls="tabpanel-add-member"
                data-testid="tab-add-member"
                onClick={() => setAddPlayerTab("member")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-bold rounded-lg transition-all cursor-pointer ${
                  addPlayerTab === "member"
                    ? "bg-black text-white shadow-[1px_1px_0px_0px_rgba(0,0,0,0.4)]"
                    : "text-neutral-800 hover:bg-black/10"
                }`}
              >
                <UsersIcon className="h-3.5 w-3.5 shrink-0" />
                <span>Existing Member</span>
              </button>
              <button
                type="button"
                role="tab"
                id="tab-add-guest"
                aria-selected={addPlayerTab === "guest"}
                aria-controls="tabpanel-add-guest"
                data-testid="tab-add-guest"
                onClick={() => setAddPlayerTab("guest")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-bold rounded-lg transition-all cursor-pointer ${
                  addPlayerTab === "guest"
                    ? "bg-black text-white shadow-[1px_1px_0px_0px_rgba(0,0,0,0.4)]"
                    : "text-neutral-800 hover:bg-black/10"
                }`}
              >
                <UserPlusIcon className="h-3.5 w-3.5 shrink-0" />
                <span>Add Guest</span>
              </button>
            </div>
          </div>

          {/* Tab Panel: Add from Roster */}
          {addPlayerTab === "member" && (
            <div
              role="tabpanel"
              id="tabpanel-add-member"
              aria-labelledby="tab-add-member"
              className="pt-2 border-t-2 border-neutral-200 space-y-2"
            >
              <label className="block text-xs font-bold text-black">
                Add Existing Group Member
              </label>
              {availableRosterPlayers.length > 0 ? (
                <FilterablePlayerSelect
                  ariaLabel="Add Existing Group Member"
                  placeholder={isAddingPlayer ? "Adding player..." : "Select player..."}
                  value=""
                  onChange={(val) => {
                    if (val) {
                      void handleSelectRosterPlayer(val);
                    }
                  }}
                  options={rosterPlayerOptions}
                  dataTestId="roster-player-select"
                  disabled={isAddingPlayer}
                />
              ) : (
                <p className="text-xs font-bold text-neutral-600 italic py-1">
                  All group members are currently checked in.
                </p>
              )}
            </div>
          )}

          {/* Tab Panel: Add Guest */}
          {addPlayerTab === "guest" && (
            <form
              role="tabpanel"
              id="tabpanel-add-guest"
              aria-labelledby="tab-add-guest"
              onSubmit={handleAddGuest}
              className="pt-2 border-t-2 border-neutral-200 space-y-3"
            >
              {!isGuestDescDismissed && (
                <div
                  data-testid="guest-description-banner"
                  className="flex items-center justify-between gap-2 p-2 bg-neutral-100/90 rounded-lg border border-neutral-300 text-neutral-700"
                >
                  <p className="text-xs font-bold text-neutral-600 leading-tight">
                    Adding a guest here will add them to your roster.
                  </p>
                  <button
                    type="button"
                    onClick={handleDismissGuestDesc}
                    aria-label="Dismiss guest description"
                    title="Dismiss"
                    data-testid="dismiss-guest-desc-button"
                    className="p-1 text-neutral-600 hover:text-black rounded hover:bg-neutral-200 transition-colors cursor-pointer shrink-0"
                  >
                    <XIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="guest-name-input"
                  type="text"
                  aria-label="Guest player name"
                  placeholder="Guest player name"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  className="flex-1 min-w-0 bg-white border-2 border-black rounded-xl px-3.5 py-2 text-black font-bold placeholder-neutral-400 text-sm focus:ring-2 focus:ring-[#111] focus:outline-none transition-shadow"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <CustomDropdown
                    id="open-play-guest-gender"
                    ariaLabel="Guest Gender"
                    value={guestGender}
                    onChange={(val) => setGuestGender(val as "male" | "female")}
                    options={[
                      { value: "male", label: "Male" },
                      { value: "female", label: "Female" },
                    ]}
                    sizeVariant="sm"
                    className="flex-1 sm:flex-initial shrink-0"
                  />
                  <button
                    type="submit"
                    disabled={!guestName.trim() || isAddingGuest}
                    className="px-5 py-2 rounded-xl border-2 border-black bg-[#ccff00] text-black hover:bg-[#b8e600] text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 disabled:hover:bg-neutral-200 cursor-pointer shrink-0 transition-colors"
                  >
                    {isAddingGuest ? "Adding..." : "Add"}
                  </button>
                </div>
              </div>

              {/* Sliding Scale for Rating */}
              <div className="bg-white border-2 border-black rounded-xl p-3">
                <RatingSlider
                  id="guest-rating-slider"
                  dataTestId="guest-rating-slider"
                  label="Guest Rating"
                  value={guestRating}
                  onChange={setGuestRating}
                  showDescription={true}
                />
              </div>
            </form>
          )}
        </section>
      )}

      {/* Checked-in Players Section */}
      <section
        data-testid="checked-in-players-box"
        className={
          isSessionActive
            ? `bg-[#FFFDF7] border-2 border-[#111] rounded-2xl p-5 sm:p-6 space-y-4 ${
                !(isSessionActive || canRevise) ? "lg:col-span-2" : ""
              }`
            : "space-y-3 pt-4 border-t-2 border-black/10"
        }
      >
        {/* Header inside the box that toggles the drawer */}
        <button
          type="button"
          onClick={() => setIsPlayersDrawerOpen((prev) => !prev)}
          aria-expanded={isPlayersDrawerOpen}
          aria-controls="checked-in-players-drawer"
          aria-label={isPlayersDrawerOpen ? "Hide players checked in" : "Show players checked in"}
          data-testid="toggle-players-drawer-button"
          className="w-full flex items-center justify-between gap-2 text-left cursor-pointer select-none"
        >
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 flex items-center justify-center rounded-xl border-2 border-black bg-[#ccff00] shrink-0">
              <UsersIcon className="h-4 w-4 text-black" />
            </div>
            <h2 className="font-display text-xl font-black uppercase text-black">
              Checked-in Players ({checkedInPlayers.length})
            </h2>
          </div>

          <ChevronDownIcon
            className={`h-5 w-5 text-black transform transition-transform duration-200 shrink-0 ${
              isPlayersDrawerOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {/* Players Drawer Content */}
        {isPlayersDrawerOpen && (
          <div
            id="checked-in-players-drawer"
            data-testid="checked-in-players-drawer"
            className="space-y-2 pt-2 border-t-2 border-neutral-200"
          >
            {checkedInPlayers.length === 0 ? (
              <p className="text-xs font-bold text-neutral-600 italic py-1">
                No players checked in yet. Join or add players above!
              </p>
            ) : (
              <div className="flex flex-wrap gap-2" data-testid="open-play-attendees">
                {checkedInPlayers.map((p) => {
                  const isViewer = p.id === currentViewerPlayerId;
                  return (
                    <div
                      key={p.id}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border-2 border-black text-xs font-bold ${
                        isViewer ? "bg-[#ccff00]" : "bg-[#FFFDF7]"
                      }`}
                    >
                      <span className="font-black text-black">{p.name}</span>
                      <span className="text-xs text-neutral-600 font-mono">
                        {formatDupr(p.rating)}
                      </span>
                      {isViewer && (
                        <span className="text-xs font-bold bg-black text-white px-1.5 py-0.5 rounded-full">
                          You
                        </span>
                      )}
                      {isSessionActive && isOrganizer && !isViewer && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemovePlayer(p.id);
                          }}
                          title="Remove from session"
                          className="ml-1 text-neutral-600 hover:text-black font-black text-sm cursor-pointer"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>
      </div>
      )}

      {/* Primary Games Section (Below Attendance & Players) */}
      {(isSessionActive || reviseTab === "game") && (
      <div className="space-y-6">
        {/* Submit Game Section */}
          {(isSessionActive || canRevise) && (
            <section
              className={
                isSessionActive
                  ? "bg-[#FFFDF7] border-2 border-[#111] rounded-2xl p-5 sm:p-6 space-y-4"
                  : "space-y-4"
              }
              data-testid="submit-game-card"
            >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg sm:text-xl font-black uppercase text-black">
              {isSessionActive ? "Submit Game" : "Add Game"}
            </h2>

            {/* Match Type Switcher */}
            {isViewerCheckedIn && (
              <div className="flex border-2 border-black rounded-xl overflow-hidden shadow-[2px_2px_0px_0px_#000] shrink-0">
                <button
                  type="button"
                  onClick={() => setMatchType("doubles")}
                  className={`py-1 px-1.5 sm:px-3 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer ${
                    matchType === "doubles" ? "bg-[#ccff00] text-black" : "bg-white text-neutral-600"
                  }`}
                >
                  Doubles (2v2)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMatchType("singles");
                    setT1p2("");
                    setT2p2("");
                  }}
                  className={`py-1 px-1.5 sm:px-3 text-xs sm:text-sm font-bold border-l-2 border-black whitespace-nowrap cursor-pointer ${
                    matchType === "singles" ? "bg-[#ccff00] text-black" : "bg-white text-neutral-600"
                  }`}
                >
                  Singles (1v1)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (matchType !== "2v1") {
                      setMatchType("2v1");
                      setTwoVOneSoloTeam(2);
                      setT2p2("");
                    }
                  }}
                  className={`py-1 px-1.5 sm:px-3 text-xs sm:text-sm font-bold border-l-2 border-black whitespace-nowrap cursor-pointer ${
                    matchType === "2v1" ? "bg-[#ccff00] text-black" : "bg-white text-neutral-600"
                  }`}
                >
                  2v1
                </button>
              </div>
            )}
          </div>

          {!isViewerCheckedIn ? (
            <div className="py-2 text-center space-y-3">
              <p className="text-xs sm:text-sm font-bold text-neutral-700">
                You must be checked in to this session to record games.
              </p>
              {isSessionActive && isMember && (
                <button
                  type="button"
                  onClick={handleJoin}
                  disabled={isJoining}
                  data-testid="join-open-play-submit-button"
                  className="py-2.5 px-5 rounded-xl bg-[#ccff00] hover:bg-[#b8eb00] text-black text-sm font-bold border-2 border-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 disabled:hover:bg-neutral-200 cursor-pointer"
                >
                  {isJoining ? "Joining..." : "Join Open Play to Record Games"}
                </button>
              )}
            </div>
          ) : selectableGamePlayers.length < (matchType === "doubles" ? 4 : matchType === "2v1" ? 3 : 2) ? (
            <p className="text-xs font-bold text-neutral-600 bg-neutral-100 p-3 rounded-xl border border-neutral-300">
              Need at least {matchType === "doubles" ? "4 players" : matchType === "2v1" ? "3 players" : "2 players"} to record a {matchType} game. Add or join players above!
            </p>
          ) : (
            <form onSubmit={handleSubmitGame} className="space-y-4">
              {/* Quick Action Toolbar: Rotate Partners (doubles only), Swap Sides, Clear */}
              <div className="flex items-center gap-1.5 sm:gap-2">
                {matchType === "doubles" && (
                  <button
                    type="button"
                    onClick={handleRotatePartners}
                    disabled={!canRotate}
                    data-testid="rotate-partners-button"
                    title="Split and switch partners between the 4 players"
                    className="inline-flex items-center gap-1 sm:gap-1.5 py-1.5 px-2 sm:px-3 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 text-black text-xs sm:text-xs font-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-all whitespace-nowrap"
                  >
                    <RotateCwIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>Rotate Partners</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSwapSides}
                  disabled={!canSwapSides}
                  data-testid="swap-sides-button"
                  title={
                    matchType === "singles"
                      ? "Swap sides between Player 1 and Player 2"
                      : "Swap sides between Team 1 and Team 2"
                  }
                  className="inline-flex items-center gap-1 sm:gap-1.5 py-1.5 px-2 sm:px-3 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 text-black text-xs sm:text-xs font-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-all whitespace-nowrap"
                >
                  <ArrowLeftRightIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>Swap Sides</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearSlots}
                  data-testid="clear-slots-button"
                  title="Clear all player selections and scores"
                  className="inline-flex items-center gap-1 py-1.5 px-2 sm:px-2.5 rounded-xl border-2 border-black bg-neutral-100 hover:bg-neutral-200 text-neutral-600 hover:text-black text-xs sm:text-xs font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 cursor-pointer transition-all ml-auto whitespace-nowrap"
                >
                  <span>Clear</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Team 1 / Player 1 Card */}
                <div className="p-4 bg-[#ccff00]/20 border-2 border-black rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-black uppercase text-black">
                      {matchType === "singles" ? "Player 1" : "Team 1"}
                    </h3>
                    <button
                      type="button"
                      onClick={() => handleSelectWinner(1)}
                      data-testid="team-1-winner-button"
                      aria-label={matchType === "singles" ? "Select Player 1 as Winner" : "Select Team 1 as Winner"}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-black text-xs sm:text-sm font-bold transition-all cursor-pointer shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 whitespace-nowrap shrink-0 ${
                        isT1Winner
                          ? "bg-black text-[#ccff00]"
                          : "bg-[#fde047] hover:bg-[#facc15] text-black"
                      }`}
                    >
                      <CrownIcon className={`h-3.5 w-3.5 shrink-0 ${isT1Winner ? "fill-current" : ""}`} />
                      <span>{isT1Winner ? "Winner" : "Select Winner"}</span>
                    </button>
                  </div>
                  <div className="space-y-2">
                    <FilterablePlayerSelect
                      ariaLabel={matchType === "singles" ? "Player 1" : "Team 1 Player 1"}
                      placeholder="Select Player 1..."
                      value={t1p1}
                      onChange={(val) => handleSelectGamePlayer("t1p1", val)}
                      options={getSlotOptions("t1p1")}
                      dataTestId="select-team-1-player-1"
                    />

                    {hasT1P2 && (
                      <FilterablePlayerSelect
                        ariaLabel="Team 1 Player 2"
                        placeholder="Select Player 2..."
                        value={t1p2}
                        onChange={(val) => handleSelectGamePlayer("t1p2", val)}
                        options={getSlotOptions("t1p2")}
                        dataTestId="select-team-1-player-2"
                      />
                    )}

                    <div className="pt-2">
                      <label className="block text-xs font-bold text-black mb-1">
                        {matchType === "singles" ? "Player 1 Points" : "Team 1 Points"}
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        min="0"
                        placeholder="e.g. 11"
                        value={t1Score}
                        onChange={(e) => setT1Score(e.target.value)}
                        aria-label={matchType === "singles" ? "Player 1 Score" : "Team 1 Score"}
                        className="w-full p-2.5 rounded-xl border-2 border-black bg-white font-mono font-bold text-base text-center"
                      />
                    </div>
                  </div>
                </div>

                {/* Team 2 / Player 2 Card */}
                <div className="p-4 bg-[#fde047]/20 border-2 border-black rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-black uppercase text-black">
                      {matchType === "singles" ? "Player 2" : "Team 2"}
                    </h3>
                    <button
                      type="button"
                      onClick={() => handleSelectWinner(2)}
                      data-testid="team-2-winner-button"
                      aria-label={matchType === "singles" ? "Select Player 2 as Winner" : "Select Team 2 as Winner"}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-black text-xs sm:text-sm font-bold transition-all cursor-pointer shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 whitespace-nowrap shrink-0 ${
                        isT2Winner
                          ? "bg-black text-[#ccff00]"
                          : "bg-[#fde047] hover:bg-[#facc15] text-black"
                      }`}
                    >
                      <CrownIcon className={`h-3.5 w-3.5 shrink-0 ${isT2Winner ? "fill-current" : ""}`} />
                      <span>{isT2Winner ? "Winner" : "Select Winner"}</span>
                    </button>
                  </div>
                  <div className="space-y-2">
                    <FilterablePlayerSelect
                      ariaLabel={matchType === "singles" ? "Player 2" : "Team 2 Player 1"}
                      placeholder={matchType === "singles" ? "Select Player 2..." : "Select Player 1..."}
                      value={t2p1}
                      onChange={(val) => handleSelectGamePlayer("t2p1", val)}
                      options={getSlotOptions("t2p1")}
                      dataTestId="select-team-2-player-1"
                    />

                    {hasT2P2 && (
                      <FilterablePlayerSelect
                        ariaLabel="Team 2 Player 2"
                        placeholder="Select Player 2..."
                        value={t2p2}
                        onChange={(val) => handleSelectGamePlayer("t2p2", val)}
                        options={getSlotOptions("t2p2")}
                        dataTestId="select-team-2-player-2"
                      />
                    )}

                    <div className="pt-2">
                      <label className="block text-xs font-bold text-black mb-1">
                        {matchType === "singles" ? "Player 2 Points" : "Team 2 Points"}
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        min="0"
                        placeholder="e.g. 9"
                        value={t2Score}
                        onChange={(e) => setT2Score(e.target.value)}
                        aria-label={matchType === "singles" ? "Player 2 Score" : "Team 2 Score"}
                        className="w-full p-2.5 rounded-xl border-2 border-black bg-white font-mono font-bold text-base text-center"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmittingGame}
                data-testid="submit-game-button"
                className="w-full py-3.5 px-6 rounded-xl bg-black hover:bg-neutral-900 text-white text-base font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-60 cursor-pointer transition-all"
              >
                {isSubmittingGame ? "Recording Game..." : isSessionActive ? "Record Game Result" : "Add Game Result"}
              </button>
            </form>
          )}
          {pickledGameId && allMatches.some(match => match.id === pickledGameId && isPickleScore(match.team1Score, match.team2Score)) && (
            <div className="pt-2">
              <PickleCelebration key={pickledGameId} />
            </div>
          )}
        </section>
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
                className="inline-block w-1.5 h-6 rounded-full bg-[#C6F832] border border-[#111] shrink-0"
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
              className="inline-flex rounded-xl border-2 border-[#111] bg-white p-0.5"
              role="group"
              aria-label="Filter games"
            >
              <button
                type="button"
                onClick={() => setGamesFilter("all")}
                aria-pressed={gamesFilter === "all"}
                className={`px-3 py-1 rounded-lg text-xs font-black transition-colors cursor-pointer ${
                  gamesFilter === "all"
                    ? "bg-[#111] text-white"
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
                    ? "bg-[#111] text-white"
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
              const isT1Winner = (m.team1Score ?? 0) > (m.team2Score ?? 0);
              const isCompleted = m.status === "completed";
              const isCancelled = m.status === "cancelled";
              const isEditing = editingMatchId === m.id;

              if (isEditing) {
                return (
                  <form
                    key={m.id}
                    onSubmit={handleSaveEdit}
                    data-testid={`edit-game-form-${m.id}`}
                    className="p-4 bg-[#FFFDF7] border-2 border-black rounded-2xl space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-black">
                          Edit Game {gameNumber}
                        </span>
                        {m.completedAt && (
                          <span className="text-xs font-bold text-neutral-600 flex items-center gap-1">
                            <span>•</span>
                            <ClientTime date={m.completedAt} />
                          </span>
                        )}
                      </div>
                      <div className="flex border-2 border-black rounded-xl overflow-hidden shadow-[1px_1px_0px_0px_#000] shrink-0">
                        <button
                          type="button"
                          onClick={() => setEditMatchType("doubles")}
                          className={`py-0.5 px-2 text-xs sm:text-xs font-bold whitespace-nowrap cursor-pointer ${
                            editMatchType === "doubles" ? "bg-[#ccff00] text-black" : "bg-white text-neutral-600"
                          }`}
                        >
                          Doubles
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditMatchType("singles");
                            setEditT1p2("");
                            setEditT2p2("");
                          }}
                          className={`py-0.5 px-2 text-xs sm:text-xs font-bold border-l-2 border-black whitespace-nowrap cursor-pointer ${
                            editMatchType === "singles" ? "bg-[#ccff00] text-black" : "bg-white text-neutral-600"
                          }`}
                        >
                          Singles
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editMatchType !== "2v1") {
                              setEditMatchType("2v1");
                              setEditTwoVOneSoloTeam(2);
                              setEditT2p2("");
                            }
                          }}
                          className={`py-0.5 px-2 text-xs sm:text-xs font-bold border-l-2 border-black whitespace-nowrap cursor-pointer ${
                            editMatchType === "2v1" ? "bg-[#ccff00] text-black" : "bg-white text-neutral-600"
                          }`}
                        >
                          2v1
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Team 1 / Player 1 */}
                      <div className="p-3 bg-[#ccff00]/20 border-2 border-black rounded-xl space-y-2">
                        <span className="text-xs font-bold text-black block">
                          {editMatchType === "singles" ? "Player 1" : "Team 1"}
                        </span>
                        <FilterablePlayerSelect
                          ariaLabel={editMatchType === "singles" ? "Edit Player 1" : "Edit Team 1 Player 1"}
                          placeholder="Select Player 1..."
                          value={editT1p1}
                          onChange={(val) => handleSelectEditPlayer("t1p1", val)}
                          options={getEditSlotOptions("t1p1")}
                          sizeVariant="sm"
                          dataTestId={`select-edit-team-1-player-1-${m.id}`}
                        />
                        {editHasT1P2 && (
                          <FilterablePlayerSelect
                            ariaLabel="Edit Team 1 Player 2"
                            placeholder="Select Player 2..."
                            value={editT1p2}
                            onChange={(val) => handleSelectEditPlayer("t1p2", val)}
                            options={getEditSlotOptions("t1p2")}
                            sizeVariant="sm"
                            dataTestId={`select-edit-team-1-player-2-${m.id}`}
                          />
                        )}
                        <div>
                          <label className="block text-xs font-bold text-black mb-0.5">Score</label>
                          <input
                            type="number"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            min="0"
                            aria-label={editMatchType === "singles" ? "Edit Player 1 Score" : "Edit Team 1 Score"}
                            value={editT1Score}
                            onChange={(e) => setEditT1Score(e.target.value)}
                            className="w-full p-1.5 rounded-lg border-2 border-black bg-white font-mono font-black text-center text-base"
                          />
                        </div>
                      </div>

                      {/* Team 2 / Player 2 */}
                      <div className="p-3 bg-[#fde047]/20 border-2 border-black rounded-xl space-y-2">
                        <span className="text-xs font-bold text-black block">
                          {editMatchType === "singles" ? "Player 2" : "Team 2"}
                        </span>
                        <FilterablePlayerSelect
                          ariaLabel={editMatchType === "singles" ? "Edit Player 2" : "Edit Team 2 Player 1"}
                          placeholder={editMatchType === "singles" ? "Select Player 2..." : "Select Player 1..."}
                          value={editT2p1}
                          onChange={(val) => handleSelectEditPlayer("t2p1", val)}
                          options={getEditSlotOptions("t2p1")}
                          sizeVariant="sm"
                          dataTestId={`select-edit-team-2-player-1-${m.id}`}
                        />
                        {editHasT2P2 && (
                          <FilterablePlayerSelect
                            ariaLabel="Edit Team 2 Player 2"
                            placeholder="Select Player 2..."
                            value={editT2p2}
                            onChange={(val) => handleSelectEditPlayer("t2p2", val)}
                            options={getEditSlotOptions("t2p2")}
                            sizeVariant="sm"
                            dataTestId={`select-edit-team-2-player-2-${m.id}`}
                          />
                        )}
                        <div>
                          <label className="block text-xs font-bold text-black mb-0.5">Score</label>
                          <input
                            type="number"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            min="0"
                            aria-label={editMatchType === "singles" ? "Edit Player 2 Score" : "Edit Team 2 Score"}
                            value={editT2Score}
                            onChange={(e) => setEditT2Score(e.target.value)}
                            className="w-full p-1.5 rounded-lg border-2 border-black bg-white font-mono font-black text-center text-base"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleCancelEdit}
                        disabled={isSavingEdit}
                        data-testid={`cancel-edit-game-button-${m.id}`}
                        className="py-1 px-3 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 text-sm font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSavingEdit}
                        data-testid={`save-edit-game-button-${m.id}`}
                        className="py-1 px-4 rounded-xl border-2 border-black bg-black text-white hover:bg-neutral-900 text-sm font-bold shadow-[2px_2px_0px_0px_#000] disabled:opacity-60 cursor-pointer"
                      >
                        {isSavingEdit ? "Saving..." : "Save Changes"}
                      </button>
                    </div>
                  </form>
                );
              }

              const isOrganizerOrHost = isOrganizer || isHost;
              const dupInfo = duplicateMatchPairs.get(m.id);
              const isDismissed =
                dupInfo &&
                (dismissedDuplicates.has(m.id) ||
                  dismissedDuplicates.has(dupInfo.otherMatchId));
              const showDuplicateAlert =
                isOrganizerOrHost && Boolean(dupInfo) && !isDismissed;

              if (isCancelled) {
                return (
                  <article
                    key={m.id}
                    className="px-3.5 py-2.5 rounded-xl bg-neutral-100 border-2 border-black/20 text-xs font-bold text-neutral-600 flex items-center justify-between gap-2"
                  >
                    <span>Game {gameNumber} — Deleted</span>
                  </article>
                );
              }

                const isT2Winner = isCompleted && (m.team2Score ?? 0) > (m.team1Score ?? 0);
                const t1Won = isCompleted && isT1Winner;
                const t1Players = m.team1PlayerIds.map((id, playerIdx) => ({
                  id,
                  name: toTitleCase(m.team1Names[playerIdx] ?? id),
                }));
                const t2Players = m.team2PlayerIds.map((id, playerIdx) => ({
                  id,
                  name: toTitleCase(m.team2Names[playerIdx] ?? id),
                }));

                return (
                  <article
                    key={m.id}
                    className="p-3.5 rounded-2xl bg-white border-2 border-[#111] text-xs space-y-2.5"
                  >
                    {showDuplicateAlert && dupInfo && (
                      <div
                        role="alert"
                        data-testid={`duplicate-warning-${m.id}`}
                        className="p-2.5 bg-amber-50 border-2 border-amber-400 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-bold text-amber-900"
                      >
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span aria-hidden="true">⚠️</span>
                          <span>
                            <strong>Potential duplicate:</strong> Matches Game {dupInfo.duplicateOfGameNumber} with the same players and score.
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              dismissDuplicateWarning(session.id, m.id, dupInfo.otherMatchId)
                            }
                            data-testid={`dismiss-duplicate-button-${m.id}`}
                            className="px-2.5 py-1 rounded-lg border-2 border-black bg-white hover:bg-neutral-100 text-xs font-bold shadow-[1px_1px_0px_0px_#000] cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-black">Game {gameNumber}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        {isCompleted && m.completedAt ? (
                          <ClientTime date={m.completedAt} className="text-[11px] font-bold text-neutral-500" />
                        ) : !isCompleted ? (
                          <span className="text-[11px] font-black text-neutral-600">In Play</span>
                        ) : null}
                        {canEditOrDelete && isCompleted && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(m)}
                              data-testid={`edit-game-button-${m.id}`}
                              aria-label="Edit"
                              title="Edit"
                              className="p-1 text-neutral-400 hover:text-black hover:bg-black/5 rounded-lg transition-colors cursor-pointer"
                            >
                              <PencilIcon className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteMatch(m.id)}
                              data-testid={`delete-game-button-${m.id}`}
                              className="px-1.5 py-0.5 text-[11px] font-bold text-red-700 hover:underline cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className={t1Won ? "font-black text-black" : "font-medium text-neutral-700"}>
                          <MatchTeamNames
                            players={t1Players}
                            viewerPlayerId={currentViewerPlayerId}
                            fallbackLabel="Team 1"
                          />
                        </span>
                        <span
                          className={`font-mono text-xs px-2 py-0.5 rounded border-2 border-[#111] font-black tabular-nums ${
                            t1Won ? "bg-[#C6F832] text-black" : "bg-neutral-100 text-neutral-800"
                          }`}
                        >
                          {m.team1Score ?? 0}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className={isT2Winner ? "font-black text-black" : "font-medium text-neutral-700"}>
                          <MatchTeamNames
                            players={t2Players}
                            viewerPlayerId={currentViewerPlayerId}
                            fallbackLabel="Team 2"
                          />
                        </span>
                        <span
                          className={`font-mono text-xs px-2 py-0.5 rounded border-2 border-[#111] font-black tabular-nums ${
                            isT2Winner ? "bg-[#C6F832] text-black" : "bg-neutral-100 text-neutral-800"
                          }`}
                        >
                          {m.team2Score ?? 0}
                        </span>
                      </div>
                    </div>
              </article>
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

      {(isOrganizer || isHost) && (
        <BottomSheet
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          ariaLabel="Import players"
          closeButtonAriaLabel="Close import players dialog"
          dataTestId="session-import-players-sheet"
        >
          <div>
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
