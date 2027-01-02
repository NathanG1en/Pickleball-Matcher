import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, View } from "react-native";

import type {
  PlayerRecord,
  SessionGame,
  SessionRecord,
  StartedRoundRecord,
} from "@relly/core";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import {
  BackButton,
  BottomSheet,
  Button,
  Card,
  MobileScrollIconButton,
  PageHeader,
  RellyMascot,
  RellyText,
  Screen,
} from "@/components/ui";
import type { RellyPose } from "@/components/ui/relly-mascot";
import { hardShadow } from "@/lib/hard-shadow";

export interface SessionSummaryViewProps {
  readonly groupId: string;
  readonly groupName?: string;
  readonly session: SessionRecord;
  readonly players: readonly PlayerRecord[];
  readonly startedRounds: readonly StartedRoundRecord[];
  readonly games: readonly SessionGame[];
  readonly viewerAccountId?: string | null;
}

interface FlatGame {
  readonly id: string;
  readonly roundNumber?: number;
  readonly courtNumber?: number;
  readonly team1Ids: readonly string[];
  readonly team2Ids: readonly string[];
  readonly team1Score: number | null;
  readonly team2Score: number | null;
  readonly status: string;
}

function formatDuration(startedAt: Date | string, endedAt?: Date | string | null): string {
  const start = new Date(startedAt).getTime();
  const end = endedAt ? new Date(endedAt).getTime() : start;
  const mins = Math.max(1, Math.round((end - start) / 60_000));
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

/**
 * 1:1 match of the Completed Session Summary (both Normal & Open Play) in `docs/pages/sessions.md`:
 * - Unboxed header with lime status dot, display title, duration, and `···` overflow BottomSheet
 * - Compact 4-column (Normal) or 3-column (Open Play) stat bar
 * - Lime `#C6F832` `YOUR SESSION` rating spotlight with dynamic Relly pose (`celebrate`/`tired`/`wave`)
 * - Horizontal snap-scroll Highlights carousel (`Nail-Biter`, `Most Wins`)
 * - Unified white `Standings` card
 * - Flattened `Rounds` / `Games Played` with `All (N) | My Games` toggle and lime viewer highlight
 */
export function SessionSummaryView({
  groupId,
  groupName,
  session,
  players,
  startedRounds,
  games,
  viewerAccountId,
}: SessionSummaryViewProps) {
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "mine">("all");
  const [optionsOpen, setOptionsOpen] = useState(false);

  const isOpenPlay = session.type === "open_play";
  const playerMap = useMemo(() => {
    const map = new Map<string, PlayerRecord>();
    for (const p of players) map.set(p.id, p);
    return map;
  }, [players]);

  const viewerPlayer = useMemo(
    () => (viewerAccountId ? players.find((p) => p.accountId === viewerAccountId) : undefined),
    [players, viewerAccountId],
  );

  const flatGames: readonly FlatGame[] = useMemo(() => {
    if (isOpenPlay) {
      return games.map((g, idx) => ({
        id: g.game.id,
        courtNumber: idx + 1,
        team1Ids: g.matchPlayers.filter((mp) => mp.team === 1).map((mp) => mp.playerId),
        team2Ids: g.matchPlayers.filter((mp) => mp.team === 2).map((mp) => mp.playerId),
        team1Score: g.game.team1Score,
        team2Score: g.game.team2Score,
        status: g.game.status,
      }));
    }
    const list: FlatGame[] = [];
    for (const round of startedRounds) {
      for (const m of round.matches) {
        const mps = round.matchPlayers.filter((mp) => mp.matchId === m.id);
        list.push({
          id: m.id,
          roundNumber: round.round.roundNumber,
          courtNumber: m.courtNumber,
          team1Ids: mps.filter((mp) => mp.team === 1).map((mp) => mp.playerId),
          team2Ids: mps.filter((mp) => mp.team === 2).map((mp) => mp.playerId),
          team1Score: m.team1Score,
          team2Score: m.team2Score,
          status: m.status,
        });
      }
    }
    return list;
  }, [games, isOpenPlay, startedRounds]);

  const completedGames = useMemo(
    () => flatGames.filter((g) => g.status === "completed"),
    [flatGames],
  );
  const cancelledCount = flatGames.length - completedGames.length;

  const activePlayerIds = useMemo(() => {
    const ids = new Set<string>();
    for (const g of completedGames) {
      for (const id of [...g.team1Ids, ...g.team2Ids]) ids.add(id);
    }
    return ids;
  }, [completedGames]);

  const standings = useMemo(() => {
    const map = new Map<string, { wins: number; losses: number }>();
    for (const g of completedGames) {
      const t1Won = (g.team1Score ?? 0) > (g.team2Score ?? 0);
      for (const id of g.team1Ids) {
        const cur = map.get(id) ?? { wins: 0, losses: 0 };
        map.set(id, { wins: cur.wins + (t1Won ? 1 : 0), losses: cur.losses + (t1Won ? 0 : 1) });
      }
      for (const id of g.team2Ids) {
        const cur = map.get(id) ?? { wins: 0, losses: 0 };
        map.set(id, { wins: cur.wins + (t1Won ? 0 : 1), losses: cur.losses + (t1Won ? 1 : 0) });
      }
    }
    return [...map.entries()]
      .map(([id, rec]) => {
        const total = rec.wins + rec.losses;
        return {
          id,
          name: playerMap.get(id)?.name ?? "Player",
          wins: rec.wins,
          losses: rec.losses,
          winPct: total > 0 ? Math.round((rec.wins / total) * 100) : 0,
        };
      })
      .sort((a, b) => b.wins - a.wins || b.winPct - a.winPct || a.name.localeCompare(b.name));
  }, [completedGames, playerMap]);

  const viewerStanding = viewerPlayer
    ? standings.find((s) => s.id === viewerPlayer.id)
    : undefined;
  const viewerPose: RellyPose = !viewerStanding
    ? "wave"
    : viewerStanding.wins > viewerStanding.losses
      ? "celebrate"
      : viewerStanding.losses > viewerStanding.wins
        ? "tired"
        : "wave";

  const nailBiter = useMemo(() => {
    if (completedGames.length === 0) return null;
    return [...completedGames].sort((a, b) => {
      const marginA = Math.abs((a.team1Score ?? 0) - (a.team2Score ?? 0));
      const marginB = Math.abs((b.team1Score ?? 0) - (b.team2Score ?? 0));
      if (marginA !== marginB) return marginA - marginB;
      const sumA = (a.team1Score ?? 0) + (a.team2Score ?? 0);
      const sumB = (b.team1Score ?? 0) + (b.team2Score ?? 0);
      return sumB - sumA;
    })[0]!;
  }, [completedGames]);

  const topWinner = standings[0] ?? null;

  const visibleGames = useMemo(() => {
    if (filter === "all" || !viewerPlayer) return flatGames;
    return completedGames.filter(
      (g) => g.team1Ids.includes(viewerPlayer.id) || g.team2Ids.includes(viewerPlayer.id),
    );
  }, [completedGames, filter, flatGames, viewerPlayer]);

  const duration = formatDuration(session.startedAt, session.endedAt);
  const nonEmptyRoundsCount = startedRounds.filter((r) =>
    r.matches.some((m) => m.status === "completed"),
  ).length;

  function renderTeamNames(ids: readonly string[]) {
    return ids.map((id, idx) => {
      const name = playerMap.get(id)?.name ?? "Player";
      const isViewer = viewerPlayer?.id === id;
      return (
        <RellyText
          key={id}
          variant={isViewer ? "extrabold" : "bold"}
          style={[styles.teamName, isViewer && styles.viewerHighlight]}
        >
          {idx > 0 ? " & " : ""}
          {name}
        </RellyText>
      );
    });
  }

  return (
    <Screen
      scrollHeader={{
        title: session.name || groupName || (isOpenPlay ? "Open Play" : "Session"),
        onBack: () => router.back(),
        backLabel: "Back to group",
        rightSlot: (
          <MobileScrollIconButton
            accessibilityLabel="Open session options"
            onPress={() => setOptionsOpen(true)}
          >
            <RellyText variant="extrabold" style={styles.moreText}>
              ···
            </RellyText>
          </MobileScrollIconButton>
        ),
      }}
    >
      {/* Top Bar: < Back  |  ··· */}
      <PageHeader style={styles.topBar}>
        <BackButton label="Group" />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Session options"
          onPress={() => setOptionsOpen(true)}
        >
          {({ pressed }) => (
            <View
              style={[
                styles.moreBtn,
                {
                  boxShadow: pressed ? hardShadow(1) : hardShadow(2),
                  transform: pressed
                    ? [{ translateX: 1 }, { translateY: 1 }]
                    : [{ translateX: 0 }, { translateY: 0 }],
                },
              ]}
            >
              <RellyText variant="extrabold" style={styles.moreText}>
                ···
              </RellyText>
            </View>
          )}
        </Pressable>
      </PageHeader>

      {/* Unboxed Header */}
      <View style={styles.headerBlock}>
        <View style={styles.eyebrowRow}>
          <View style={styles.limeDot} />
          <RellyText variant="bold" style={styles.eyebrow}>
            {groupName || (isOpenPlay ? "Open Play" : "Group Session")}
          </RellyText>
        </View>
        <RellyText variant="display" style={styles.title}>
          {session.name || new Date(session.startedAt).toLocaleDateString()}
        </RellyText>
        <RellyText variant="body" style={styles.subtitle}>
          {new Date(session.startedAt).toLocaleDateString()} · {duration}
        </RellyText>
      </View>

      {/* Compact Stat Bar */}
      <View style={styles.statBarWrap}>
        {!viewerStanding ? (
          <View style={styles.statPeek}>
            <RellyMascot pose="peek" size={56} hideExclamation />
          </View>
        ) : null}
        <Card style={styles.statBar}>
          {isOpenPlay ? (
            <View style={styles.statGrid}>
              <View style={styles.statCol}>
                <RellyText variant="display" style={styles.statVal}>
                  {duration}
                </RellyText>
                <RellyText variant="body" style={styles.statLbl}>
                  Duration
                </RellyText>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statCol}>
                <RellyText variant="display" style={styles.statVal}>
                  {completedGames.length}
                </RellyText>
                <RellyText variant="body" style={styles.statLbl}>
                  {completedGames.length === 1 ? "Game" : "Games"}
                </RellyText>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statCol}>
                <RellyText variant="display" style={styles.statVal}>
                  {activePlayerIds.size}
                </RellyText>
                <RellyText variant="body" style={styles.statLbl}>
                  {activePlayerIds.size === 1 ? "Player" : "Players"}
                </RellyText>
              </View>
            </View>
          ) : (
            <View style={styles.statGrid}>
              <View style={styles.statCol}>
                <RellyText variant="display" style={styles.statVal}>
                  {session.courtCount}
                </RellyText>
                <RellyText variant="body" style={styles.statLbl}>
                  {session.courtCount === 1 ? "Court" : "Courts"}
                </RellyText>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statCol}>
                <RellyText variant="display" style={styles.statVal}>
                  {nonEmptyRoundsCount}
                </RellyText>
                <RellyText variant="body" style={styles.statLbl}>
                  {nonEmptyRoundsCount === 1 ? "Round" : "Rounds"}
                </RellyText>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statCol}>
                <RellyText variant="display" style={styles.statVal}>
                  {completedGames.length}
                </RellyText>
                <RellyText variant="body" style={styles.statLbl}>
                  {completedGames.length === 1 ? "Game" : "Games"}
                </RellyText>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statCol}>
                <RellyText variant="display" style={styles.statVal}>
                  {activePlayerIds.size}
                </RellyText>
                <RellyText variant="body" style={styles.statLbl}>
                  {activePlayerIds.size === 1 ? "Player" : "Players"}
                </RellyText>
              </View>
            </View>
          )}
        </Card>
      </View>

      {/* YOUR SESSION Rating Spotlight */}
      {viewerStanding ? (
        <View style={styles.spotlightCard}>
          <View style={styles.spotlightTop}>
            <View style={styles.flex}>
              <RellyText variant="extrabold" style={styles.spotlightEyebrow}>
                YOUR SESSION
              </RellyText>
              <RellyText variant="display" style={styles.spotlightRecord}>
                {viewerStanding.wins} {viewerStanding.wins === 1 ? "win" : "wins"} ·{" "}
                {viewerStanding.losses} {viewerStanding.losses === 1 ? "loss" : "losses"} ·{" "}
                {viewerStanding.wins + viewerStanding.losses} games
              </RellyText>
              <RellyText variant="bold" style={styles.spotlightSub}>
                {viewerStanding.winPct}% win rate
              </RellyText>
            </View>
            <RellyMascot pose={viewerPose} size={68} />
          </View>
        </View>
      ) : null}

      {/* Highlights Carousel */}
      {completedGames.length > 0 ? (
        <View style={styles.sectionBlock}>
          <View style={styles.accentHeader}>
            <View style={styles.accentBar} />
            <View>
              <RellyText variant="display" style={styles.sectionTitle}>
                HIGHLIGHTS
              </RellyText>
              <RellyText variant="body" style={styles.sectionSub}>
                {completedGames.length} completed {completedGames.length === 1 ? "game" : "games"}
                {cancelledCount > 0 ? ` · ${cancelledCount} cancelled` : ""}
              </RellyText>
            </View>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.carousel}
          >
            {nailBiter ? (
              <View style={[styles.highlightCard, { backgroundColor: "#FEF9C3" }]}>
                <RellyText variant="extrabold" style={styles.hlEyebrow}>
                  NAIL-BITER
                </RellyText>
                <RellyText variant="display" style={styles.hlScore}>
                  {Math.max(nailBiter.team1Score ?? 0, nailBiter.team2Score ?? 0)}–
                  {Math.min(nailBiter.team1Score ?? 0, nailBiter.team2Score ?? 0)}
                </RellyText>
                <RellyText variant="bold" style={styles.hlCopy}>
                  {nailBiter.team1Ids.map((id) => playerMap.get(id)?.name ?? "Player").join(" & ")}{" "}
                  vs{" "}
                  {nailBiter.team2Ids.map((id) => playerMap.get(id)?.name ?? "Player").join(" & ")}
                </RellyText>
              </View>
            ) : null}

            {topWinner ? (
              <View style={[styles.highlightCard, { backgroundColor: "#ECFDF5" }]}>
                <RellyText variant="extrabold" style={styles.hlEyebrow}>
                  MOST WINS
                </RellyText>
                <RellyText variant="display" style={styles.hlScore}>
                  {topWinner.name}
                </RellyText>
                <RellyText variant="bold" style={styles.hlCopy}>
                  {topWinner.wins} – {topWinner.losses} · {topWinner.winPct}% win rate
                </RellyText>
              </View>
            ) : null}
          </ScrollView>
        </View>
      ) : null}

      {/* Standings Card */}
      {standings.length > 0 ? (
        <Card style={styles.standingsCard}>
          <View style={styles.accentHeader}>
            <View style={styles.accentBar} />
            <View>
              <RellyText variant="display" style={styles.sectionTitle}>
                STANDINGS
              </RellyText>
              <RellyText variant="body" style={styles.sectionSub}>
                {standings.length} players
              </RellyText>
            </View>
          </View>

          {standings.map((row, idx) => (
            <View
              key={row.id}
              style={[styles.standingRow, idx > 0 && styles.standingRowBorder]}
            >
              <RellyText variant="extrabold" style={styles.standingName}>
                {row.name}
              </RellyText>
              <View style={styles.standingRight}>
                <View style={styles.wlPill}>
                  <RellyText variant="mono" style={styles.wlText}>
                    {row.wins}–{row.losses}
                  </RellyText>
                </View>
                <RellyText variant="mono" style={styles.pctText}>
                  {row.winPct}%
                </RellyText>
              </View>
            </View>
          ))}
        </Card>
      ) : null}

      {/* Flattened Rounds / Games Played */}
      <View style={styles.sectionBlock}>
        <View style={styles.gamesHeaderRow}>
          <View style={styles.accentHeader}>
            <View style={styles.accentBar} />
            <RellyText variant="display" style={styles.sectionTitle}>
              {isOpenPlay ? "GAMES PLAYED" : "ROUNDS"}
            </RellyText>
          </View>

          {viewerPlayer ? (
            <View style={styles.filterPillWrap}>
              <Pressable onPress={() => setFilter("all")}>
                <View style={[styles.filterItem, filter === "all" && styles.filterItemActive]}>
                  <RellyText variant="bold" style={styles.filterText}>
                    All ({completedGames.length})
                  </RellyText>
                </View>
              </Pressable>
              <Pressable onPress={() => setFilter("mine")}>
                <View style={[styles.filterItem, filter === "mine" && styles.filterItemActive]}>
                  <RellyText variant="bold" style={styles.filterText}>
                    My Games
                  </RellyText>
                </View>
              </Pressable>
            </View>
          ) : null}
        </View>

        {visibleGames.length === 0 ? (
          <Card style={styles.emptyCard}>
            <RellyMascot pose="confused" size={80} />
            <RellyText variant="extrabold" style={styles.emptyTitle}>
              No games recorded
            </RellyText>
          </Card>
        ) : (
          <View style={styles.gameList}>
            {visibleGames.map((g, idx) => {
              if (g.status !== "completed") {
                return (
                  <View key={g.id} style={styles.cancelledStrip}>
                    <RellyText variant="body" style={styles.cancelledText}>
                      {isOpenPlay ? `Game ${idx + 1}` : `Round ${g.roundNumber} · Court ${g.courtNumber}`} — Cancelled
                    </RellyText>
                  </View>
                );
              }
              const t1Won = (g.team1Score ?? 0) > (g.team2Score ?? 0);
              return (
                <Card key={g.id} style={styles.matchCard}>
                  <RellyText variant="extrabold" style={styles.matchMeta}>
                    {isOpenPlay
                      ? `GAME ${idx + 1}`
                      : `ROUND ${g.roundNumber} · COURT ${g.courtNumber}`}
                  </RellyText>
                  <View style={styles.teamRow}>
                    <View style={styles.teamNames}>{renderTeamNames(g.team1Ids)}</View>
                    <View style={[styles.scoreBox, t1Won && styles.scoreBoxWon]}>
                      <RellyText variant="mono" style={styles.scoreVal}>
                        {g.team1Score ?? 0}
                      </RellyText>
                    </View>
                  </View>
                  <View style={styles.teamRow}>
                    <View style={styles.teamNames}>{renderTeamNames(g.team2Ids)}</View>
                    <View style={[styles.scoreBox, !t1Won && styles.scoreBoxWon]}>
                      <RellyText variant="mono" style={styles.scoreVal}>
                        {g.team2Score ?? 0}
                      </RellyText>
                    </View>
                  </View>
                </Card>
              );
            })}
          </View>
        )}
      </View>

      {/* Session Options BottomSheet */}
      <BottomSheet
        visible={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        title="SESSION OPTIONS"
      >
        <Button
          label="Share Session Link"
          variant="secondary"
          onPress={() => {
            setOptionsOpen(false);
            void Share.share({
              message: `View session summary on Relly: https://relly.app/g/${groupId}/sessions/${session.id}`,
            });
          }}
        />
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  moreBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  moreText: { fontSize: 18, color: colors.ink },
  headerBlock: { gap: 4 },
  eyebrowRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  limeDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: colors.ink,
  },
  eyebrow: { fontSize: 13, color: colors.mutedStrong },
  title: { fontSize: 34, lineHeight: 36, color: colors.ink },
  subtitle: { fontSize: 13, color: colors.mutedStrong },
  statBarWrap: { position: "relative" },
  statPeek: { position: "absolute", top: -32, right: 14, zIndex: 2 },
  statBar: { borderRadius: 20, paddingVertical: 14 },
  statGrid: { flexDirection: "row", alignItems: "center" },
  statCol: { flex: 1, alignItems: "center", gap: 2 },
  statDivider: { width: 1, height: 38, backgroundColor: colors.divider },
  statVal: { fontSize: 24, lineHeight: 26, color: colors.ink },
  statLbl: { fontSize: 11, color: colors.mutedStrong },
  spotlightCard: {
    backgroundColor: "#C6F832",
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 20,
    padding: 16,
  },
  spotlightTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  flex: { flex: 1 },
  spotlightEyebrow: { fontSize: 11, letterSpacing: 0.6, color: colors.ink },
  spotlightRecord: { fontSize: 22, lineHeight: 24, color: colors.ink, marginTop: 2 },
  spotlightSub: { fontSize: 13, color: colors.ink, opacity: 0.78, marginTop: 2 },
  sectionBlock: { gap: 12 },
  accentHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  accentBar: {
    width: 6,
    height: 28,
    borderRadius: 3,
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: colors.ink,
  },
  sectionTitle: { fontSize: 22, lineHeight: 24, color: colors.ink },
  sectionSub: { fontSize: 12, color: colors.mutedStrong },
  carousel: { gap: 12, paddingRight: 16 },
  highlightCard: {
    width: 260,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 20,
    padding: 16,
    gap: 6,
  },
  hlEyebrow: { fontSize: 11, letterSpacing: 0.6, color: colors.mutedStrong },
  hlScore: { fontSize: 28, lineHeight: 30, color: colors.ink },
  hlCopy: { fontSize: 13, color: colors.ink },
  standingsCard: { gap: 10, borderRadius: 20 },
  standingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
  },
  standingRowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  standingName: { fontSize: 15, color: colors.ink },
  standingRight: { flexDirection: "row", alignItems: "center", gap: 10 },
  wlPill: {
    backgroundColor: colors.canvas,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  wlText: { fontSize: 13, color: colors.ink },
  pctText: { fontSize: 13, color: colors.mutedStrong, width: 38, textAlign: "right" },
  gamesHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  filterPillWrap: {
    flexDirection: "row",
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 10,
    backgroundColor: colors.white,
    padding: 2,
    gap: 2,
  },
  filterItem: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 7 },
  filterItemActive: { backgroundColor: colors.accent, borderWidth: 1.5, borderColor: colors.ink },
  filterText: { fontSize: 12, color: colors.ink },
  emptyCard: { alignItems: "center", gap: 8, paddingVertical: spacing.lg, borderRadius: 20 },
  emptyTitle: { fontSize: 15, color: colors.ink },
  gameList: { gap: 10 },
  cancelledStrip: {
    backgroundColor: "#F3F4F6",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  cancelledText: { fontSize: 13, color: colors.mutedStrong },
  matchCard: { gap: 8, borderRadius: 18, padding: 14 },
  matchMeta: { fontSize: 11, letterSpacing: 0.6, color: colors.mutedStrong },
  teamRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  teamNames: { flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center" },
  teamName: { fontSize: 14, color: colors.ink },
  viewerHighlight: { backgroundColor: "#C6F832", paddingHorizontal: 4, borderRadius: 4 },
  scoreBox: {
    minWidth: 38,
    height: 32,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  scoreBoxWon: { backgroundColor: "#C6F832" },
  scoreVal: { fontSize: 15, color: colors.ink },
});
