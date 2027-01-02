import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { toTitleCase, type PlayerRecord, type StartedRoundRecord } from "@relly/core";
import { borders, colors, radii, tints } from "@relly/design-tokens";
import { RellyText, ShadowPressable } from "@/components/ui";
import { GamesFilterPills, SectionHeading, SessionEmptyState, type GamesFilter } from "../session-parts";

const INITIAL_ROUNDS = 3;
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** Every round of a finished session, three at first, with a filter for the viewer's games. */
export function SessionRounds({
  rounds,
  countedRounds,
  completedGames,
  playerMap,
  viewerPlayerId,
  renderMatch,
}: {
  readonly rounds: readonly StartedRoundRecord[];
  /** Rounds with at least one match that wasn't cancelled. */
  readonly countedRounds: number;
  readonly completedGames: number;
  readonly playerMap: ReadonlyMap<string, PlayerRecord>;
  readonly viewerPlayerId: string | null;
  readonly renderMatch: (round: StartedRoundRecord, match: StartedRoundRecord["matches"][number]) => ReactNode;
}) {
  const [filter, setFilter] = useState<GamesFilter>("all");
  const [showAll, setShowAll] = useState(false);
  const shownRounds = filter === "my_games" && viewerPlayerId ? roundsWithPlayer(rounds, viewerPlayerId) : rounds;
  const visible = showAll ? shownRounds : shownRounds.slice(0, INITIAL_ROUNDS);

  return (
    <View style={styles.section}>
      <SectionHeading
        title="Rounds"
        subtitle={`${plural(completedGames, "completed game")} across ${plural(countedRounds, "round")}`}
        right={
          rounds.length > 0 && viewerPlayerId ? (
            <GamesFilterPills
              label="Filter rounds"
              count={countedRounds}
              value={filter}
              onChange={(next) => {
                setFilter(next);
                setShowAll(false);
              }}
            />
          ) : null
        }
      />
      {shownRounds.length === 0 ? (
        <SessionEmptyState
          message={
            rounds.length === 0 ? "No rounds played in this session." : "You didn't play in any rounds this session."
          }
        />
      ) : (
        <View style={styles.rounds}>
          {visible.map((round) => (
            <View key={round.round.id} style={styles.round}>
              <View style={styles.roundTop}>
                <View style={styles.badge}>
                  <RellyText variant="display" style={styles.badgeText}>Round {round.round.roundNumber}</RellyText>
                </View>
                <View style={styles.rule} />
                {round.round.status !== "completed" ? (
                  <View style={styles.progress}>
                    <RellyText variant="bold" style={styles.progressText}>In Progress</RellyText>
                  </View>
                ) : null}
              </View>
              {filter === "all" && (round.sits ?? []).length > 0 ? (
                <RellyText variant="bold" style={styles.sits}>
                  Sitting out:{" "}
                  {round.sits.map(({ playerId }) => toTitleCase(playerMap.get(playerId)?.name ?? playerId)).join(", ")}
                </RellyText>
              ) : null}
              <View style={styles.matches}>{round.matches.map((match) => renderMatch(round, match))}</View>
            </View>
          ))}
          {shownRounds.length > INITIAL_ROUNDS ? (
            <ShadowPressable shadow={3} onPress={() => setShowAll(!showAll)} style={styles.toggle}>
              <RellyText variant="display" style={styles.toggleText}>
                {showAll ? "Show Fewer Rounds" : `Show All ${shownRounds.length} Rounds`}
              </RellyText>
            </ShadowPressable>
          ) : null}
        </View>
      )}
    </View>
  );
}

function roundsWithPlayer(rounds: readonly StartedRoundRecord[], playerId: string): StartedRoundRecord[] {
  return rounds
    .map((round) => ({
      ...round,
      matches: round.matches.filter(
        (match) =>
          match.status !== "cancelled" &&
          (round.matchPlayers ?? []).some((entry) => entry.matchId === match.id && entry.playerId === playerId),
      ),
    }))
    .filter((round) => round.matches.length > 0);
}

const styles = StyleSheet.create({
  section: { gap: 20 },
  rounds: { gap: 24 },
  round: { gap: 12 },
  roundTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  badge: { paddingHorizontal: 10, paddingVertical: 2, borderRadius: 8, backgroundColor: colors.ink },
  badgeText: { fontSize: 14, lineHeight: 20, textTransform: "uppercase", color: colors.white },
  rule: { flex: 1, height: 2, backgroundColor: tints.neutralBorder },
  progress: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.warning,
  },
  progressText: { fontSize: 11, color: colors.ink },
  sits: { fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
  matches: { gap: 10 },
  toggle: {
    alignItems: "center",
    paddingVertical: 12,
    borderRadius: radii.card,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  toggleText: { fontSize: 14, lineHeight: 20, letterSpacing: 0.6, textTransform: "uppercase", color: colors.ink },
});
