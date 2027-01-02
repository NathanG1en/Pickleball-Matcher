import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Circle, Line, Polyline } from "react-native-svg";

import type {
  ProfileRangeStats,
  ProfileRecentGameItem,
  ProfileSessionHistoryItem,
} from "@relly/api-client";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { Card, ChevronRightIcon, RellyText } from "@/components/ui";

const INITIAL_VISIBLE = 4;

const STAT_RANGES = [
  { key: "7d", label: "W", text: "last 7 days" },
  { key: "30d", label: "M", text: "last 30 days" },
  { key: "90d", label: "3M", text: "last 3 months" },
  { key: "all", label: "All", text: "all time" },
] as const;

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"] as const;

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatSigned(value: number, decimals = 1, suffix = ""): string {
  const abs = Math.abs(value).toFixed(decimals);
  if (value > 0) return `+${abs}${suffix}`;
  if (value < 0) return `-${abs}${suffix}`;
  return `${abs}${suffix}`;
}

export function ProfileActivityTab({
  recentGames,
  history,
}: {
  readonly recentGames: readonly ProfileRecentGameItem[];
  readonly history: readonly ProfileSessionHistoryItem[];
}) {
  const router = useRouter();
  const [showAllGames, setShowAllGames] = useState(false);
  const [showAllSessions, setShowAllSessions] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "calendar">("list");

  const visibleGames = showAllGames ? recentGames : recentGames.slice(0, INITIAL_VISIBLE);
  const visibleSessions = showAllSessions ? history : history.slice(0, INITIAL_VISIBLE);

  // Current month calendar cells
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const firstDow = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const activeDaySet = new Set(
    history
      .map((h) => new Date(h.startedAt))
      .filter((d) => d.getFullYear() === year && d.getMonth() === month)
      .map((d) => d.getDate()),
  );

  return (
    <View style={styles.stack}>
      {/* RECENT RESULTS (`recent-results-card.tsx`) */}
      <Card style={styles.sectionCard}>
        <RellyText variant="display" style={styles.sectionTitle}>
          RECENT RESULTS
        </RellyText>
        {recentGames.length === 0 ? (
          <RellyText variant="body" style={styles.bodyCopy}>
            No recent games yet.
          </RellyText>
        ) : (
          <>
            <View style={styles.dividedList}>
              {visibleGames.map((game, idx) => {
                const oppText =
                  game.opponents.length > 0
                    ? `vs. ${game.opponents.join(" & ")}`
                    : "Opponents unavailable";
                const meta = [
                  game.partner ? `w/ ${game.partner}` : null,
                  formatShortDate(game.completedAt),
                ]
                  .filter(Boolean)
                  .join(" · ");

                return (
                  <View
                    key={game.matchId}
                    style={[styles.gameRow, idx > 0 && styles.rowBorder]}
                  >
                    <View style={[styles.wlBadge, game.won ? styles.wlWin : styles.wlLoss]}>
                      <RellyText variant="extrabold" style={styles.wlBadgeText}>
                        {game.won ? "W" : "L"}
                      </RellyText>
                    </View>
                    <View style={styles.flex}>
                      <RellyText variant="bold" style={styles.gameTitle} numberOfLines={1}>
                        {oppText}
                      </RellyText>
                      <RellyText variant="mono" style={styles.gameMeta} numberOfLines={1}>
                        {meta}
                      </RellyText>
                    </View>
                    <RellyText variant="mono" style={styles.gameScore}>
                      {game.ownScore}–{game.oppScore}
                    </RellyText>
                  </View>
                );
              })}
            </View>
            {recentGames.length > INITIAL_VISIBLE ? (
              <Pressable onPress={() => setShowAllGames((v) => !v)} accessibilityRole="button">
                <View style={styles.showMoreBtn}>
                  <RellyText variant="bold" style={styles.showMoreText}>
                    {showAllGames ? "Show fewer" : `View all ${recentGames.length} games`}
                  </RellyText>
                </View>
              </Pressable>
            ) : null}
          </>
        )}
      </Card>

      {/* PAST SESSIONS (`player-activity-view.tsx`) */}
      <Card style={styles.sectionCard}>
        <RellyText variant="display" style={styles.sectionTitle}>
          PAST SESSIONS
        </RellyText>

        <View style={styles.segmentedBar}>
          <Pressable
            style={styles.flex}
            onPress={() => setViewMode("list")}
            accessibilityRole="button"
          >
            <View style={[styles.segItem, viewMode === "list" && styles.segItemActive]}>
              <RellyText
                variant="bold"
                style={[styles.segText, viewMode !== "list" && styles.segTextMuted]}
              >
                List
              </RellyText>
            </View>
          </Pressable>
          <Pressable
            style={styles.flex}
            onPress={() => setViewMode("calendar")}
            accessibilityRole="button"
          >
            <View style={[styles.segItem, viewMode === "calendar" && styles.segItemActive]}>
              <RellyText
                variant="bold"
                style={[styles.segText, viewMode !== "calendar" && styles.segTextMuted]}
              >
                Calendar
              </RellyText>
            </View>
          </Pressable>
        </View>

        {viewMode === "calendar" ? (
          <View style={styles.calBox}>
            <RellyText variant="extrabold" style={styles.calMonth}>
              {now.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
            </RellyText>
            <View style={styles.calRow}>
              {WEEKDAYS.map((w, i) => (
                <RellyText key={i} variant="bold" style={styles.calHead}>
                  {w}
                </RellyText>
              ))}
            </View>
            <View style={styles.calGrid}>
              {Array.from({ length: firstDow }).map((_, i) => (
                <View key={`pad-${i}`} style={styles.calCell} />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const day = idx + 1;
                const hasSession = activeDaySet.has(day);
                return (
                  <View key={day} style={styles.calCell}>
                    <View style={[styles.calDayCircle, hasSession && styles.calDayActive]}>
                      <RellyText variant="bold" style={styles.calDayNum}>
                        {day}
                      </RellyText>
                    </View>
                    {hasSession ? <View style={styles.calBar} /> : null}
                  </View>
                );
              })}
            </View>
          </View>
        ) : history.length === 0 ? (
          <RellyText variant="body" style={styles.bodyCopy}>
            Sessions you attend will show up here.
          </RellyText>
        ) : (
          <>
            <View style={styles.dividedList}>
              {visibleSessions.map((item, idx) => (
                <Pressable
                  key={`${item.groupId}-${item.sessionId}`}
                  accessibilityRole="button"
                  onPress={() =>
                    router.push({
                      pathname: "/g/[groupId]/sessions/[sessionId]",
                      params: { groupId: item.groupId, sessionId: item.sessionId },
                    })
                  }
                >
                  <View style={[styles.sessionRow, idx > 0 && styles.rowBorder]}>
                    <View style={styles.flex}>
                      <RellyText variant="extrabold" style={styles.gameTitle} numberOfLines={1}>
                        {item.sessionName ? `${item.sessionName} · ` : ""}
                        {new Date(item.startedAt).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </RellyText>
                      <RellyText variant="body" style={styles.gameMeta} numberOfLines={1}>
                        {item.groupName}
                        {item.sessionType === "open_play" ? " (Open Play)" : ""} · {item.wins}W –{" "}
                        {item.losses}L
                      </RellyText>
                    </View>
                    <ChevronRightIcon size={18} color={colors.ink} />
                  </View>
                </Pressable>
              ))}
            </View>
            {history.length > INITIAL_VISIBLE ? (
              <Pressable onPress={() => setShowAllSessions((v) => !v)} accessibilityRole="button">
                <View style={styles.showMoreBtn}>
                  <RellyText variant="bold" style={styles.showMoreText}>
                    {showAllSessions ? "Show fewer" : `View all ${history.length} sessions`}
                  </RellyText>
                </View>
              </Pressable>
            ) : null}
          </>
        )}
      </Card>
    </View>
  );
}

export function ProfileInsightsTab({
  history,
  peakDupr,
  ranges,
  defaultRange = "all",
}: {
  readonly history: readonly ProfileSessionHistoryItem[];
  readonly peakDupr: number | null;
  readonly ranges?: Record<string, ProfileRangeStats>;
  readonly defaultRange?: "7d" | "30d" | "90d" | "all";
}) {
  const [selectedRange, setSelectedRange] = useState<"7d" | "30d" | "90d" | "all">(defaultRange);
  const stats = ranges?.[selectedRange];
  const hasAnyAllTimeGames = (ranges?.all?.gamesPlayed ?? 0) > 0;
  const activeMeta = STAT_RANGES.find((r) => r.key === selectedRange) ?? STAT_RANGES[3];

  const ratingPoints = [...history].reverse().map((h) => h.ratingAfter);
  const chartPoints = (() => {
    if (ratingPoints.length < 2) return null;
    const min = Math.min(...ratingPoints) - 0.05;
    const max = Math.max(...ratingPoints) + 0.05;
    const span = Math.max(0.1, max - min);
    return ratingPoints.map((val, idx) => ({
      x: 16 + (idx / (ratingPoints.length - 1)) * 268,
      y: 88 - ((val - min) / span) * 70,
      val,
    }));
  })();

  const winBarPercent = Math.min(100, Math.max(0, stats?.winRate ?? 0));
  const expectedPercent =
    stats?.expectedWinRate != null ? Math.min(98, Math.max(2, stats.expectedWinRate)) : null;

  return (
    <View style={styles.stack}>
      {/* RATING OVER TIME (`score-history-chart.tsx`) */}
      <Card style={styles.sectionCard}>
        <View style={styles.headerRow}>
          <RellyText variant="display" style={styles.sectionTitle}>
            RATING OVER TIME
          </RellyText>
          {peakDupr ? (
            <View style={styles.peakPill}>
              <RellyText variant="mono" style={styles.peakText}>
                PEAK {peakDupr.toFixed(2)}
              </RellyText>
            </View>
          ) : null}
        </View>
        {chartPoints ? (
          <View style={styles.chartWrap}>
            <Svg width="100%" height={106} viewBox="0 0 300 106">
              <Line x1={12} y1={24} x2={288} y2={24} stroke="#E5E5E0" strokeDasharray="3,3" />
              <Line x1={12} y1={56} x2={288} y2={56} stroke="#E5E5E0" strokeDasharray="3,3" />
              <Line x1={12} y1={88} x2={288} y2={88} stroke="#E5E5E0" strokeDasharray="3,3" />
              <Polyline
                points={chartPoints.map((p) => `${p.x},${p.y}`).join(" ")}
                fill="none"
                stroke="#000000"
                strokeWidth={2.5}
              />
              {chartPoints.map((pt, idx) => (
                <Circle
                  key={idx}
                  cx={pt.x}
                  cy={pt.y}
                  r={4.2}
                  fill="#CCFF00"
                  stroke="#000000"
                  strokeWidth={1.8}
                />
              ))}
            </Svg>
          </View>
        ) : (
          <RellyText variant="body" style={styles.bodyCopy}>
            Your rating history will appear after your first session.
          </RellyText>
        )}
      </Card>

      {/* STATS (`personal-stats-dashboard.tsx`) */}
      <Card style={styles.sectionCard}>
        <View style={styles.headerRow}>
          <RellyText variant="display" style={styles.sectionTitle}>
            STATS
          </RellyText>
          <View style={styles.rangeBar}>
            {STAT_RANGES.map((r) => {
              const active = selectedRange === r.key;
              return (
                <Pressable
                  key={r.key}
                  onPress={() => setSelectedRange(r.key)}
                  accessibilityRole="button"
                >
                  <View style={[styles.rangeItem, active && styles.rangeItemActive]}>
                    <RellyText variant="bold" style={styles.rangeText}>
                      {r.label}
                    </RellyText>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {!stats || stats.gamesPlayed === 0 ? (
          <View style={styles.emptyRange}>
            <RellyText variant="body" style={styles.bodyCopy}>
              No games played in the {activeMeta.text}.
            </RellyText>
            {selectedRange !== "all" && hasAnyAllTimeGames ? (
              <Pressable onPress={() => setSelectedRange("all")} accessibilityRole="button">
                <View style={styles.showAllBtn}>
                  <RellyText variant="extrabold" style={styles.rangeText}>
                    Show All Time
                  </RellyText>
                </View>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <View style={styles.dividedList}>
            {/* Hero Win Rate + Expected marker bar */}
            <View style={styles.heroStatRow}>
              <View style={styles.heroStatTop}>
                <RellyText variant="display" style={styles.bigPct}>
                  {stats.winRate !== null ? `${stats.winRate}%` : "—"}
                </RellyText>
                <RellyText variant="bold" style={styles.recordLabel}>
                  {stats.wins}W–{stats.losses}L · {stats.sessionsPlayed}{" "}
                  {stats.sessionsPlayed === 1 ? "session" : "sessions"}
                </RellyText>
              </View>
              <View style={styles.barWrap}>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${winBarPercent}%` }]} />
                </View>
                {expectedPercent !== null ? (
                  <View style={[styles.expectedMark, { left: `${expectedPercent}%` }]} />
                ) : null}
              </View>
              {stats.expectedWinRate !== null && stats.winRateVsExpected !== null ? (
                <View style={styles.headerRow}>
                  <RellyText variant="body" style={styles.gameMeta}>
                    {stats.expectedWinRate}% projected
                  </RellyText>
                  <RellyText
                    variant="bold"
                    style={[
                      styles.gameMeta,
                      stats.winRateVsExpected > 0
                        ? { color: "#047857" }
                        : stats.winRateVsExpected < 0
                          ? { color: "#BE123C" }
                          : null,
                    ]}
                  >
                    {formatSigned(stats.winRateVsExpected, 1, "%")} vs. expected
                  </RellyText>
                </View>
              ) : null}
            </View>

            {/* Box-score rows */}
            <View style={[styles.metricRow, styles.rowBorder]}>
              <RellyText variant="bold" style={styles.metricLabel}>
                Avg Opponent Rating
              </RellyText>
              <View style={styles.metricRight}>
                <RellyText variant="display" style={styles.metricVal}>
                  {stats.avgOpponentDupr !== null ? stats.avgOpponentDupr.toFixed(2) : "—"}
                </RellyText>
                {stats.avgOpponentDupr !== null ? (
                  <RellyText variant="body" style={styles.gameMeta}>
                    DUPR
                  </RellyText>
                ) : null}
              </View>
            </View>

            <View style={[styles.metricRow, styles.rowBorder]}>
              <RellyText variant="bold" style={styles.metricLabel}>
                Avg Point Diff
              </RellyText>
              <View style={styles.metricRight}>
                <RellyText variant="display" style={styles.metricVal}>
                  {stats.avgMargin !== null ? formatSigned(stats.avgMargin, 1) : "—"}
                </RellyText>
                {stats.avgScoreFor !== null && stats.avgScoreAgainst !== null ? (
                  <RellyText variant="mono" style={styles.gameMeta}>
                    {stats.avgScoreFor}–{stats.avgScoreAgainst}
                  </RellyText>
                ) : null}
              </View>
            </View>

            <View style={[styles.metricRow, styles.rowBorder]}>
              <RellyText variant="bold" style={styles.metricLabel}>
                vs. Stronger Opponents
              </RellyText>
              <View style={styles.metricRight}>
                <RellyText variant="display" style={styles.metricVal}>
                  {stats.underdogWinRate !== null ? `${stats.underdogWinRate}%` : "—"}
                </RellyText>
                {stats.underdogWins + stats.underdogLosses > 0 ? (
                  <RellyText variant="mono" style={styles.gameMeta}>
                    {stats.underdogWins}W–{stats.underdogLosses}L
                  </RellyText>
                ) : null}
              </View>
            </View>

            <View style={[styles.metricRow, styles.rowBorder]}>
              <RellyText variant="bold" style={styles.metricLabel}>
                Close Games (≤2 pts)
              </RellyText>
              <RellyText variant="display" style={styles.metricVal}>
                {stats.closeWins + stats.closeLosses > 0
                  ? `${stats.closeWins}W–${stats.closeLosses}L`
                  : "—"}
              </RellyText>
            </View>
          </View>
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  sectionCard: { gap: 12, borderRadius: 20 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  sectionTitle: { fontSize: 20, color: colors.ink },
  bodyCopy: { fontSize: 14, lineHeight: 20, color: colors.mutedStrong },
  dividedList: { borderTopWidth: 1, borderTopColor: colors.divider },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  gameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 11,
  },
  sessionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 12,
  },
  wlBadge: {
    width: 26,
    height: 26,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  wlWin: { backgroundColor: colors.accent, borderColor: colors.ink },
  wlLoss: { backgroundColor: colors.white, borderColor: "#D4D4D4" },
  wlBadgeText: { fontSize: 11, color: colors.ink },
  flex: { flex: 1 },
  gameTitle: { fontSize: 14, color: colors.ink },
  gameMeta: { fontSize: 12, color: colors.mutedStrong, marginTop: 2 },
  gameScore: { fontSize: 14, color: colors.ink },
  showMoreBtn: {
    alignItems: "center",
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  showMoreText: { fontSize: 13, color: colors.ink },
  segmentedBar: {
    flexDirection: "row",
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 12,
    padding: 3,
    gap: 4,
  },
  segItem: {
    minHeight: 34,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  segItemActive: {
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: colors.ink,
  },
  segText: { fontSize: 13, color: colors.ink },
  segTextMuted: { color: colors.mutedStrong },
  calBox: { gap: 8 },
  calMonth: { fontSize: 14, color: colors.ink, textAlign: "center" },
  calRow: { flexDirection: "row" },
  calHead: { flex: 1, textAlign: "center", fontSize: 11, color: colors.mutedStrong },
  calGrid: { flexDirection: "row", flexWrap: "wrap" },
  calCell: {
    width: "14.285%",
    alignItems: "center",
    paddingVertical: 5,
    gap: 2,
  },
  calDayCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  calDayActive: {
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: colors.ink,
  },
  calDayNum: { fontSize: 12, color: colors.ink },
  calBar: { width: 14, height: 3, borderRadius: 2, backgroundColor: colors.ink },
  peakPill: {
    backgroundColor: colors.accentSoft,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  peakText: { fontSize: 11, color: colors.ink },
  chartWrap: { paddingVertical: 4 },
  rangeBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 10,
    padding: 3,
    gap: 2,
  },
  rangeItem: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 6 },
  rangeItemActive: {
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: colors.ink,
  },
  rangeText: { fontSize: 12, color: colors.ink },
  emptyRange: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingVertical: spacing.md,
    alignItems: "center",
    gap: 10,
  },
  showAllBtn: {
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  heroStatRow: { paddingVertical: 12, gap: 10 },
  heroStatTop: { flexDirection: "row", alignItems: "baseline", gap: 10 },
  bigPct: { fontSize: 38, lineHeight: 40, color: colors.ink },
  recordLabel: { fontSize: 13, color: colors.mutedStrong },
  barWrap: { position: "relative", height: 12, justifyContent: "center" },
  barTrack: {
    height: 12,
    borderRadius: 6,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: "#F3F4F6",
    overflow: "hidden",
  },
  barFill: { height: "100%", backgroundColor: colors.accent },
  expectedMark: {
    position: "absolute",
    top: -3,
    bottom: -3,
    width: 2.5,
    borderRadius: 2,
    backgroundColor: colors.ink,
  },
  metricRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 11,
    gap: 10,
  },
  metricLabel: { fontSize: 14, color: colors.mutedStrong },
  metricRight: { flexDirection: "row", alignItems: "baseline", gap: 6 },
  metricVal: { fontSize: 22, lineHeight: 24, color: colors.ink },
});
