import { useMemo, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { computeViewerRatingChange, formatSessionDate } from "@relly/core";
import {
  duplicateGamePairs,
  filterGames,
  gamesAsGroup,
  listOpenPlayGames,
  numberGames,
  openPlayStandings,
  sessionDuration,
  viewerStanding,
  viewerTimeRange,
} from "@relly/core/open-play/open-play-games";
import { isStaleSessionError } from "@relly/core/sessions/stale-session";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { ImportPlayersSheet } from "@/components/groups/roster-sheets";
import {
  BackButton,
  BottomSheet,
  Button,
  ConfirmDialog,
  MobileScrollStatusPill,
  PageHeader,
  PencilIcon,
  RellyText,
  Screen,
  SegmentedTabs,
  ShadowPressable,
  Toast,
  useToast,
} from "@/components/ui";
import { SessionOutbox } from "@/components/offline/session-outbox";
import type { SessionSaves } from "@/hooks/use-offline-scores";
import { useAuth } from "@/lib/auth-context";
import { useDismissedDuplicates } from "@/lib/dismissed-duplicates";
import { requestError, toSessionPlayer, useSessionCache, type SessionSnapshot } from "../session-data";
import { SessionNameEditor } from "../session-name-editor";
import { useSessionBack } from "../session-navigation";
import { SessionOptionsDialogs } from "../session-options-dialogs";
import { SessionOptionsMenu, type SessionOption } from "../session-options-menu";
import { GamesFilterPills, SectionHeading, SessionEmptyState, SessionErrorBox, type GamesFilter } from "../session-parts";
import { PersonalSessionCard } from "../summary/personal-session-card";
import { SessionHighlights } from "../summary/session-highlights";
import { StandingsCard } from "../summary/standings-card";
import { countLabel, SummaryHeader, SummaryStats } from "../summary/summary-header";
import { AddPlayerSheet } from "./add-player-sheet";
import { CheckedInPlayers } from "./checked-in-players";
import { GameCard } from "./game-card";
import { GameEditForm } from "./game-edit-form";
import { SubmitGameCard } from "./submit-game-card";
import { useCheckIns } from "./use-check-ins";
import { useGameActions } from "./use-game-actions";
import { useGameEdit } from "./use-game-edit";
import { useGameForm } from "./use-game-form";

const NO_DELETED_GAMES: ReadonlySet<string> = new Set();

/** An open play session, live or finished, as its host, an organizer, a member or a visitor sees it. */
export function OpenPlaySessionView({
  groupId,
  data,
  saves,
}: {
  readonly groupId: string;
  readonly data: SessionSnapshot;
  readonly saves: SessionSaves;
}) {
  const { session, viewer, attendance, groupName } = data;
  const { api } = useAuth();
  const cache = useSessionCache(groupId, session.id);
  const back = useSessionBack(groupId);
  const { toast, show: showToast, dismiss: dismissToast } = useToast();
  const { dismissed, dismiss: dismissDuplicate } = useDismissedDuplicates(session.id);

  const [error, setRawError] = useState<string | null>(null);
  const [filter, setFilter] = useState<GamesFilter>("all");
  const [option, setOption] = useState<SessionOption | null>(null);
  const [deletingGameId, setDeletingGameId] = useState<string | null>(null);
  const [isEnding, setIsEnding] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [reviseTab, setReviseTab] = useState<"game" | "players" | null>(null);

  function setError(message: string | null) {
    if (isStaleSessionError(message)) {
      showToast("Session updated — syncing latest changes…");
      void cache.refresh();
      return;
    }
    setRawError(message);
  }

  const isActive = session.status === "active";
  const canManage = viewer.isOrganizer || viewer.isHost;
  const canRevise = canManage || viewer.canRevise;
  const canEditGames = isActive ? canManage || viewer.isMember : canRevise;
  const viewerPlayerId = viewer.playerId;

  const players = useMemo(() => data.players.map(toSessionPlayer), [data.players]);
  const playerMap = useMemo(() => new Map(players.map((player) => [player.id, player])), [players]);
  const presentPlayerIds = useMemo(
    () => new Set(attendance.filter((record) => record.leftRound === null).map((record) => record.playerId)),
    [attendance],
  );
  const activePlayers = useMemo(
    () =>
      players
        .filter((player) => player.active)
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })),
    [players],
  );
  const checkedInPlayers = activePlayers.filter((player) => presentPlayerIds.has(player.id));
  const isViewerCheckedIn = viewerPlayerId !== null && presentPlayerIds.has(viewerPlayerId);

  const serverGames = useMemo(() => data.games ?? [], [data.games]);
  const games = useMemo(() => listOpenPlayGames(serverGames, playerMap, NO_DELETED_GAMES), [serverGames, playerMap]);
  const gameGroups = useMemo(() => gamesAsGroup(serverGames), [serverGames]);
  const completedGames = games.filter((game) => game.status === "completed");
  const numberedGames = numberGames(games);
  const visibleGames = filterGames(numberedGames, filter, viewerPlayerId);
  const duplicates = useMemo(() => duplicateGamePairs(games), [games]);

  const form = useGameForm({ viewerPlayerId, isViewerCheckedIn, players: checkedInPlayers });
  const edit = useGameEdit(checkedInPlayers, playerMap);
  const checkIns = useCheckIns({
    groupId,
    sessionId: session.id,
    viewerPlayerId,
    cache,
    setError,
    showToast,
    onRemoved: form.removePlayer,
  });
  const gameActions = useGameActions({
    groupId,
    sessionId: session.id,
    sessionName: session.name?.trim() || formatSessionDate(session.startedAt),
    saves,
    playerName: (playerId) => playerMap.get(playerId)?.name ?? "Unknown player",
    isViewerCheckedIn,
    presentPlayerIds,
    games,
    form,
    edit,
    cache,
    setError,
    showToast,
    onRecorded: () => setReviseTab(null),
  });

  function rotate() {
    setError(null);
    if (form.rotate()) showToast("Partners rotated!");
    else setError("Please select 4 players first to rotate partners.");
  }

  async function endSession() {
    setIsEnding(true);
    setError(null);
    try {
      await api.openPlay.end(groupId, session.id);
      await cache.refresh();
    } catch (caught) {
      setError(requestError(caught, "Failed to end session."));
    } finally {
      setOption(null);
      setIsEnding(false);
    }
  }

  const options: SessionOption[] = isActive
    ? ["import", "rename", "date", "duplicate", "end", "delete"]
    : ["import", "rename", "date", "duplicate", "delete"];
  const canLeave = isActive && isViewerCheckedIn;
  const leave = () => void (viewerPlayerId && checkIns.remove(viewerPlayerId));
  const gamesLabel = `${completedGames.length} ${completedGames.length === 1 ? "game" : "games"}`;

  const nameEditor = (
    <SessionNameEditor
      groupId={groupId}
      sessionId={session.id}
      name={session.name || formatSessionDate(session.startedAt)}
      canEdit={canManage}
      size={isActive ? "card" : "page"}
      cache={cache}
    />
  );
  const playersSection = (
    <CheckedInPlayers
      players={[...checkedInPlayers].sort((a, b) => Number(b.id === viewerPlayerId) - Number(a.id === viewerPlayerId))}
      viewerPlayerId={viewerPlayerId}
      canRemove={isActive && viewer.isOrganizer}
      inSheet={!isActive}
      onAdd={() => setIsAddOpen(true)}
      onRemove={(playerId) => void checkIns.remove(playerId)}
    />
  );
  const gameSection = (
    <SubmitGameCard
      form={form}
      isSessionActive={isActive}
      isViewerCheckedIn={isViewerCheckedIn}
      playerCount={checkedInPlayers.length}
      isSubmitting={gameActions.isSubmitting}
      pickled={gameActions.pickled}
      onDismissPickled={gameActions.dismissPickled}
      onRotate={rotate}
      onSubmit={() => void gameActions.submit()}
    />
  );
  // iOS shows a modal over another only from inside it, so a finished session's sheet holds these.
  const overlays = (
    <>
      <AddPlayerSheet
        visible={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        groupId={groupId}
        members={activePlayers
          .filter((player) => !presentPlayerIds.has(player.id))
          .sort((a, b) => Number(b.pinned ?? false) - Number(a.pinned ?? false))}
        canAddAccounts={canManage}
        checkIns={checkIns}
      />
      <ConfirmDialog
        visible={gameActions.duplicate !== null}
        onClose={gameActions.cancelDuplicate}
        onConfirm={gameActions.confirmDuplicate}
        title="Same game?"
        description={`Same players and score (${gameActions.duplicate?.team1Score}–${gameActions.duplicate?.team2Score}) already logged.`}
        cancelLabel="It's a Duplicate"
        confirmLabel="It's a New Game"
        variant="primary"
        stackedActions
      />
    </>
  );

  return (
    <View style={styles.flex}>
      {/* A new key puts the summary at its top when the session ends. */}
      <Screen
        key={session.status}
        scrollHeader={{
          title: session.name?.trim() || "Open Play",
          onBack: back.goBack,
          backLabel: back.headerLabel,
          rightSlot:
            canLeave || canManage ? (
              <>
                {canLeave ? (
                  <ShadowPressable accessibilityLabel="Leave session" hitSlop={4} onPress={leave} style={styles.leaveCompact}>
                    <RellyText variant="extrabold" style={styles.leaveCompactText}>Leave</RellyText>
                  </ShadowPressable>
                ) : null}
                {canManage ? <SessionOptionsMenu compact options={options} onSelect={setOption} /> : null}
              </>
            ) : (
              <MobileScrollStatusPill
                label={isActive || completedGames.length > 0 ? gamesLabel : "Ended"}
                tone={isActive ? "live" : "neutral"}
              />
            ),
        }}
      >
        <PageHeader style={styles.topBar}>
          <BackButton label={back.label} onPress={back.goBack} />
          <View style={styles.topActions}>
            {canLeave ? (
              <ShadowPressable onPress={leave} style={styles.leave}>
                <RellyText variant="bold" style={styles.leaveText}>Leave Session</RellyText>
              </ShadowPressable>
            ) : null}
            {canManage ? <SessionOptionsMenu options={options} onSelect={setOption} /> : null}
          </View>
        </PageHeader>

        <View style={styles.body}>
          <SessionOutbox saves={saves} />
          {isActive ? (
            <>
              <View style={styles.headerCard}>
                <View style={styles.headerCopy}>
                  {nameEditor}
                  <RellyText variant="bold" style={styles.headerMeta}>
                    {groupName ?? "Group"}
                    {session.name ? ` · Started ${new Date(session.startedAt).toLocaleDateString()}` : ""}
                    {" · Auto-ends after 4 hrs of inactivity"}
                  </RellyText>
                </View>
                <SessionErrorBox message={error} />
              </View>
              {viewer.isMember && !isViewerCheckedIn ? (
                <View style={styles.join}>
                  <RellyText variant="display" style={styles.joinTitle}>Join Open Play</RellyText>
                  <Button
                    label={checkIns.isJoining ? "Joining..." : "Join Open Play"}
                    variant="dark"
                    disabled={checkIns.isJoining}
                    onPress={() => void checkIns.join()}
                  />
                </View>
              ) : null}
              {playersSection}
              {gameSection}
            </>
          ) : (
            <FinishedSummary
              data={data}
              title={nameEditor}
              error={error}
              standings={openPlayStandings(checkedInPlayers, completedGames, playerMap)}
              completedGames={completedGames.length}
              playerMap={playerMap}
              gameGroups={gameGroups}
              onRevise={canRevise ? () => setReviseTab("game") : undefined}
            />
          )}

          <View style={styles.games}>
            <SectionHeading
              title="Games Played"
              subtitle={`${completedGames.length} completed game${completedGames.length === 1 ? "" : "s"}`}
              right={
                games.length > 0 && viewerPlayerId ? (
                  <GamesFilterPills label="Filter games" count={games.length} value={filter} onChange={setFilter} />
                ) : null
              }
            />
            {visibleGames.length === 0 ? (
              <NoGames isActive={isActive} hasGames={games.length > 0} />
            ) : (
              <View style={styles.gameList}>
                {visibleGames.map((game) => {
                  const { match, gameNumber } = game;
                  if (edit.fields?.game.id === match.id) {
                    return (
                      <GameEditForm
                        key={match.id}
                        edit={edit}
                        fields={edit.fields}
                        gameNumber={gameNumber}
                        isSaving={gameActions.isSaving}
                        error={error}
                        onSave={() => void gameActions.saveEdit()}
                        onCancel={() => {
                          edit.stop();
                          setError(null);
                        }}
                      />
                    );
                  }
                  const pair = canManage ? duplicates.get(match.id) : undefined;
                  const showPair = pair && !dismissed.has(match.id) && !dismissed.has(pair.otherMatchId);
                  return (
                    <GameCard
                      key={match.id}
                      game={game}
                      viewerPlayerId={viewerPlayerId}
                      canEdit={canEditGames}
                      duplicateOf={showPair ? pair.duplicateOfGameNumber : null}
                      onDismissDuplicate={() => pair && dismissDuplicate(match.id, pair.otherMatchId)}
                      onEdit={(next) => {
                        edit.start(next);
                        setError(null);
                      }}
                      onDelete={setDeletingGameId}
                    />
                  );
                })}
              </View>
            )}
          </View>
        </View>
      </Screen>

      {isActive ? (
        overlays
      ) : (
        <BottomSheet visible={reviseTab !== null} onClose={() => setReviseTab(null)} title="REVISE SESSION">
          <SegmentedTabs
            tone="accent"
            value={reviseTab ?? "game"}
            onChange={setReviseTab}
            options={[
              { value: "game", label: "Add Game" },
              { value: "players", label: `Players (${checkedInPlayers.length})` },
            ]}
          />
          <SessionErrorBox message={error} />
          {reviseTab === "players" ? playersSection : gameSection}
          {overlays}
        </BottomSheet>
      )}
      <ImportPlayersSheet
        visible={option === "import"}
        onClose={() => setOption(null)}
        groupId={groupId}
        sessionId={session.id}
        onImported={(message) => {
          showToast(message);
          void cache.refresh();
        }}
      />
      <ConfirmDialog
        visible={option === "end"}
        onClose={() => setOption(null)}
        onConfirm={() => void endSession()}
        title="End this session?"
        description="Players won't be able to log more games. A session can't be reopened after it ends."
        cancelLabel="Keep playing"
        confirmLabel="End session"
        busy={isEnding}
      />
      <ConfirmDialog
        visible={deletingGameId !== null}
        onClose={() => setDeletingGameId(null)}
        onConfirm={() => {
          if (deletingGameId) void gameActions.remove(deletingGameId);
          setDeletingGameId(null);
        }}
        title="Delete this game?"
        description="The result is removed from this session and from everyone's stats."
        cancelLabel="Keep game"
        confirmLabel="Delete game"
      />
      <SessionOptionsDialogs option={option} onClose={() => setOption(null)} groupId={groupId} session={session} cache={cache} />
      <Toast toast={toast} onDismiss={dismissToast} />
    </View>
  );
}

function NoGames({ isActive, hasGames }: { readonly isActive: boolean; readonly hasGames: boolean }) {
  const message = hasGames
    ? "You didn't play in any games this session."
    : isActive
      ? "Record your first game above!"
      : "No games played in this session.";
  return isActive ? (
    <RellyText variant="bold" style={styles.noGames}>{message}</RellyText>
  ) : (
    <SessionEmptyState message={message} />
  );
}

/** What a finished session shows above its games. */
function FinishedSummary({
  data: { session, viewer, attendance, groupName },
  title,
  error,
  standings,
  completedGames,
  playerMap,
  gameGroups,
  onRevise,
}: {
  readonly data: SessionSnapshot;
  readonly title: ReactNode;
  readonly error: string | null;
  readonly standings: ReturnType<typeof openPlayStandings>;
  readonly completedGames: number;
  readonly playerMap: Parameters<typeof viewerStanding>[2];
  readonly gameGroups: ReturnType<typeof gamesAsGroup>;
  readonly onRevise?: () => void;
}) {
  const duration = sessionDuration(session);
  const viewerStats = viewerStanding(standings, viewer.playerId, playerMap);
  return (
    <>
      <SummaryHeader groupName={groupName} session={session} title={title} />
      <SummaryStats
        peek={!viewerStats}
        stats={[
          ...(duration ? [{ label: "Duration", value: duration }] : []),
          countLabel(completedGames, "Game"),
          countLabel(standings.length, "Player"),
        ]}
      />
      {viewerStats ? (
        <PersonalSessionCard
          stats={viewerStats}
          ratingChange={computeViewerRatingChange(gameGroups, viewer.playerId)}
          timeRange={viewerTimeRange(
            session,
            attendance.find((record) => record.playerId === viewer.playerId),
            viewer.playerId,
            viewerStats.gamesPlayed,
          )}
        />
      ) : null}
      <SessionErrorBox message={error} />
      <SessionHighlights rounds={gameGroups} players={[...playerMap.values()]} />
      <StandingsCard stats={standings} />
      {onRevise ? (
        <View style={styles.revise}>
          <Button
            label="Revise Session"
            size="lg"
            leftIcon={<PencilIcon size={16} strokeWidth={2.5} />}
            onPress={onRevise}
          />
          <RellyText variant="bold" style={styles.reviseNote}>Log late games, add players, or update check-ins</RellyText>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  topActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  leave: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.warning,
  },
  leaveText: { fontSize: 14, lineHeight: 19, color: colors.ink },
  leaveCompact: {
    height: 36,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.warning,
  },
  leaveCompactText: { fontSize: 12, lineHeight: 16, color: colors.ink },
  body: { gap: spacing.xl, marginTop: spacing.sm },
  headerCard: {
    gap: 16,
    padding: 20,
    borderRadius: radii.card,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
  },
  headerCopy: { gap: 4 },
  headerMeta: { fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
  join: {
    gap: 16,
    padding: 20,
    borderRadius: radii.card,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
  },
  joinTitle: { fontSize: 20, lineHeight: 28, textTransform: "uppercase", color: colors.ink },
  games: { gap: 16 },
  gameList: { gap: 10 },
  noGames: { paddingVertical: 8, textAlign: "center", fontSize: 12, color: colors.mutedStrong },
  revise: { gap: 8 },
  reviseNote: { textAlign: "center", fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
});
