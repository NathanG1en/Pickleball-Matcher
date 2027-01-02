import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import { computeViewerRatingChange, formatSessionDate, type StartedRoundRecord } from "@relly/core";
import { buildSessionPlayerStats, viewerSessionStat } from "@relly/core/sessions/session-stats";
import { spacing } from "@relly/design-tokens";
import { BackButton, MobileScrollStatusPill, PageHeader, Screen } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { requestError, toSessionPlayer, useSessionCache, type SessionSnapshot } from "../session-data";
import { SessionNameEditor } from "../session-name-editor";
import { useSessionBack } from "../session-navigation";
import { SessionOptionsDialogs } from "../session-options-dialogs";
import { SessionOptionsMenu, type SessionOption } from "../session-options-menu";
import { SessionErrorBox } from "../session-parts";
import { HistoricalMatchCard } from "./historical-match-card";
import { PersonalSessionCard } from "./personal-session-card";
import { SessionHighlights } from "./session-highlights";
import { SessionRounds } from "./session-rounds";
import { StandingsCard } from "./standings-card";
import { countLabel, SummaryHeader, SummaryStats } from "./summary-header";

const OPTIONS: readonly SessionOption[] = ["rename", "duplicate", "delete"];

/** A finished structured session: stats, the viewer's card, highlights, standings and rounds. */
export function RegularSessionSummary({ groupId, data }: { readonly groupId: string; readonly data: SessionSnapshot }) {
  const { session, viewer, attendance, startedRounds: rounds, groupName } = data;
  const { api } = useAuth();
  const cache = useSessionCache(groupId, session.id);
  const back = useSessionBack(groupId);
  const [option, setOption] = useState<SessionOption | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const canManage = viewer.isOrganizer || viewer.isHost;
  const players = useMemo(() => data.players.map(toSessionPlayer), [data.players]);
  const playerMap = useMemo(() => new Map(players.map((player) => [player.id, player])), [players]);
  const standings = useMemo(
    () => buildSessionPlayerStats(attendance, players, rounds),
    [attendance, players, rounds],
  );
  const viewerStats = viewerSessionStat(standings, viewer.playerId, players);
  const matches = rounds.flatMap((round) => round.matches);
  const completedGames = matches.filter((match) => match.status === "completed").length;
  const cancelledGames = matches.filter((match) => match.status === "cancelled").length;
  const countedRounds = rounds.filter(
    ({ round, matches: inRound }) => round.status !== "cancelled" && inRound.some((m) => m.status !== "cancelled"),
  ).length;

  async function change(action: () => Promise<unknown>, fallback: string): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await action();
      await cache.refresh();
      return true;
    } catch (caught) {
      setError(requestError(caught, fallback));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveScore(match: StartedRoundRecord["matches"][number], team1: string, team2: string) {
    if (!team1 || !team2) {
      setError("Enter both scores.");
      return false;
    }
    return change(
      () =>
        api.sessions.updateMatch(groupId, session.id, match.id, {
          team1Score: Number(team1),
          team2Score: Number(team2),
          matchVersion: match.version,
        }),
      "Failed to update match.",
    );
  }

  return (
    <View style={styles.flex}>
      <Screen
        scrollHeader={{
          title: session.name?.trim() || groupName?.trim() || "Session",
          onBack: back.goBack,
          backLabel: back.headerLabel,
          rightSlot: canManage ? (
            <SessionOptionsMenu compact options={OPTIONS} onSelect={setOption} />
          ) : (
            <MobileScrollStatusPill label="Completed" />
          ),
        }}
      >
        <PageHeader style={styles.topBar}>
          <BackButton label={back.label} onPress={back.goBack} />
          {canManage ? <SessionOptionsMenu options={OPTIONS} onSelect={setOption} /> : null}
        </PageHeader>
        <View style={styles.body}>
          <SummaryHeader
            groupName={groupName}
            session={session}
            title={
              <SessionNameEditor
                groupId={groupId}
                sessionId={session.id}
                name={session.name || formatSessionDate(session.startedAt)}
                canEdit={canManage}
                size="page"
                cache={cache}
              />
            }
          />
          <SummaryStats
            peek={!viewerStats}
            stats={[
              countLabel(session.courtCount, "Court"),
              countLabel(countedRounds, "Round"),
              { ...countLabel(completedGames, "Game"), note: cancelledGames > 0 ? `${cancelledGames} cancelled` : undefined },
              countLabel(standings.length, "Player"),
            ]}
          />
          <SessionErrorBox message={error} />
          {viewerStats ? (
            <PersonalSessionCard stats={viewerStats} ratingChange={computeViewerRatingChange(rounds, viewer.playerId)} />
          ) : null}
          <SessionHighlights rounds={rounds} players={players} />
          <StandingsCard stats={standings} />
          <SessionRounds
            rounds={rounds}
            countedRounds={countedRounds}
            completedGames={completedGames}
            playerMap={playerMap}
            viewerPlayerId={viewer.playerId}
            renderMatch={(round, match) => (
              <HistoricalMatchCard
                key={match.id}
                round={round}
                match={match}
                courtCount={session.courtCount}
                playerMap={playerMap}
                viewerPlayerId={viewer.playerId}
                canManage={canManage}
                canRevise={viewer.canRevise}
                busy={busy}
                onSave={saveScore}
                onCancelMatch={(cancelled) =>
                  change(() => api.sessions.cancelMatch(groupId, session.id, cancelled.id), "Failed to cancel match.")
                }
              />
            )}
          />
        </View>
      </Screen>
      <SessionOptionsDialogs option={option} onClose={() => setOption(null)} groupId={groupId} session={session} cache={cache} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  body: { gap: spacing.xl, marginTop: spacing.sm },
});
