import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import type { TrainingResultItem } from "@relly/api-client";
import type { ChallengeTemplateRecord } from "@relly/core";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { DrillLogSheet } from "@/components/training/drill-log-sheet";
import {
  ArrowUpRightIcon,
  BottomSheet,
  Button,
  CalendarIcon,
  Card,
  FlameIcon,
  RellyText,
} from "@/components/ui";
import { hardShadow } from "@/lib/hard-shadow";

const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"] as const;

function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function formatDayHeading(dateStr: string, todayStr: string): string {
  if (dateStr === todayStr) return "TODAY";
  const [y, m, day] = dateStr.split("-").map(Number);
  const d = new Date(y!, (m ?? 1) - 1, day ?? 1);
  return d
    .toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })
    .toUpperCase();
}

function formatScore(challenge: ChallengeTemplateRecord | undefined, r: TrainingResultItem): string {
  if (!challenge) return String(r.metricValue);
  if (challenge.trackingFormat === "accuracy" && r.scoreSecondary) {
    return `${r.scorePrimary}/${r.scoreSecondary} (${Math.round(r.metricValue)}%)`;
  }
  if (challenge.trackingFormat === "timed") return `${r.metricValue}s`;
  return `${r.metricValue} ${challenge.scoreUnit || "reps"}`;
}

export interface ThisWeekCardProps {
  readonly recentResults: readonly TrainingResultItem[];
  readonly drills: readonly ChallengeTemplateRecord[];
  readonly personalBests: Readonly<Record<string, number>>;
  readonly streakWeeks: number;
}

/**
 * 1:1 match of `TrainingCalendar` + `TrainingCalendarDayInspector` in
 * `apps/web/src/components/training/training-calendar.tsx` &
 * `apps/web/src/components/training/training-calendar-day-inspector.tsx`:
 * - Header: lime calendar icon + `THIS WEEK` + `Calendar ↗` button (opens full month sheet)
 * - Interactive 7-day Sunday–Saturday strip with selectable lime circle, white today ring, and 🔥 flames
 * - Hairline-divided selected day feed (`TODAY` / date + `+ Log Drill` pill + logged attempts list)
 */
export function ThisWeekCard({
  recentResults,
  drills,
  personalBests,
  streakWeeks,
}: ThisWeekCardProps) {
  const today = useMemo(() => new Date(), []);
  const todayStr = useMemo(() => toDateStr(today), [today]);

  const [selectedDateStr, setSelectedDateStr] = useState(todayStr);
  const [calendarModalOpen, setCalendarModalOpen] = useState(false);
  const [logSheetOpen, setLogSheetOpen] = useState(false);
  const [selectedDrill, setSelectedDrill] = useState<ChallengeTemplateRecord | null>(null);

  const drillById = useMemo(() => new Map(drills.map((d) => [d.id, d])), [drills]);

  const resultsByDate = useMemo(() => {
    const map = new Map<string, TrainingResultItem[]>();
    for (const r of recentResults) {
      const key = toDateStr(new Date(r.recordedAt));
      const list = map.get(key);
      if (list) list.push(r);
      else map.set(key, [r]);
    }
    return map;
  }, [recentResults]);

  const currentWeekDays = useMemo(() => {
    const sunday = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - today.getDay(),
    );
    return Array.from({ length: 7 }, (_, i) => {
      const date = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + i);
      const dateStr = toDateStr(date);
      const attempts = resultsByDate.get(dateStr) ?? [];
      return {
        dateStr,
        dayNumber: date.getDate(),
        letter: WEEKDAY_LETTERS[i]!,
        isToday: dateStr === todayStr,
        hasActivity: attempts.length > 0,
      };
    });
  }, [today, todayStr, resultsByDate]);

  const selectedAttempts = resultsByDate.get(selectedDateStr) ?? [];
  const selectedLabel = formatDayHeading(selectedDateStr, todayStr);
  const canLogSelectedDate = selectedDateStr <= todayStr && drills.length > 0;

  // Month grid for full calendar sheet
  const monthYear = today.getFullYear();
  const monthIdx = today.getMonth();
  const firstDow = new Date(monthYear, monthIdx, 1).getDay();
  const daysInMonth = new Date(monthYear, monthIdx + 1, 0).getDate();

  function openLogForSelectedDay() {
    if (!selectedDrill && drills[0]) {
      setSelectedDrill(drills[0]);
    }
    setLogSheetOpen(true);
  }

  return (
    <>
      <Card style={styles.sectionCard}>
        {/* Header: Icon + THIS WEEK + Calendar ↗ */}
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <View style={styles.limeIconBox}>
              <CalendarIcon size={16} color={colors.ink} />
            </View>
            <RellyText variant="display" style={styles.cardTitle}>
              THIS WEEK
            </RellyText>
          </View>

          <Button
            label="Calendar"
            variant="secondary"
            size="sm"
            rightIcon={<ArrowUpRightIcon size={14} color={colors.ink} />}
            onPress={() => setCalendarModalOpen(true)}
          />
        </View>

        {/* Interactive 7-day strip */}
        <View style={styles.weekRow}>
          {currentWeekDays.map((day) => {
            const isSelected = selectedDateStr === day.dateStr;
            return (
              <Pressable
                key={day.dateStr}
                onPress={() => setSelectedDateStr(day.dateStr)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                style={styles.dayCol}
              >
                <RellyText
                  variant={isSelected || day.isToday ? "extrabold" : "bold"}
                  style={[
                    styles.dayLabel,
                    (isSelected || day.isToday) && styles.dayLabelActive,
                  ]}
                >
                  {day.letter}
                </RellyText>
                <View
                  style={[
                    styles.dayCircle,
                    day.isToday && !isSelected && styles.dayCircleToday,
                    isSelected && styles.dayCircleSelected,
                  ]}
                >
                  <RellyText variant="extrabold" style={styles.dayNum}>
                    {day.dayNumber}
                  </RellyText>
                </View>
                <View style={styles.flameSlot}>
                  {day.hasActivity ? <FlameIcon size={14} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Hairline-divided Selected Day Feed */}
        <View style={styles.dayInspector}>
          <View style={styles.inspectorHeader}>
            <RellyText variant="display" style={styles.inspectorDate}>
              {selectedLabel}
            </RellyText>

            {canLogSelectedDate ? (
              <Pressable onPress={openLogForSelectedDay} accessibilityRole="button">
                {({ pressed }) => (
                  <View
                    style={[
                      styles.logDrillPill,
                      {
                        boxShadow: pressed ? hardShadow(1) : hardShadow(2),
                        transform: pressed
                          ? [{ translateX: 1 }, { translateY: 1 }]
                          : [{ translateX: 0 }, { translateY: 0 }],
                      },
                    ]}
                  >
                    <RellyText variant="bold" style={styles.logDrillText}>
                      + Log Drill
                    </RellyText>
                  </View>
                )}
              </Pressable>
            ) : null}
          </View>

          {selectedAttempts.length > 0 ? (
            <View style={styles.attemptList}>
              {selectedAttempts.map((r) => {
                const drill = drillById.get(r.challengeId);
                const timeStr = new Date(r.recordedAt).toLocaleTimeString(undefined, {
                  hour: "numeric",
                  minute: "2-digit",
                });
                return (
                  <View key={r.id} style={styles.attemptCard}>
                    <RellyText variant="bold" style={styles.attemptTitle} numberOfLines={1}>
                      {drill?.title ?? "Practice Drill"}
                    </RellyText>
                    <RellyText variant="body" style={styles.attemptMeta}>
                      <RellyText variant="extrabold" style={styles.attemptScore}>
                        {formatScore(drill, r)}
                      </RellyText>{" "}
                      · {timeStr}
                    </RellyText>
                    {r.notes ? (
                      <RellyText variant="body" style={styles.attemptNote}>
                        “{r.notes}”
                      </RellyText>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ) : (
            <RellyText variant="body" style={styles.emptyDayCopy}>
              No training drills logged on {selectedLabel.toLowerCase()}.
            </RellyText>
          )}
        </View>
      </Card>

      {/* Full Calendar BottomSheet */}
      <BottomSheet
        visible={calendarModalOpen}
        onClose={() => setCalendarModalOpen(false)}
        title={today
          .toLocaleDateString(undefined, { month: "long", year: "numeric" })
          .toUpperCase()}
        subtitle={`${streakWeeks} ${streakWeeks === 1 ? "week" : "weeks"} streak`}
      >
        <View style={styles.calRow}>
          {WEEKDAY_LETTERS.map((w, i) => (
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
            const dayNum = idx + 1;
            const dateStr = toDateStr(new Date(monthYear, monthIdx, dayNum));
            const hasActivity = (resultsByDate.get(dateStr)?.length ?? 0) > 0;
            const isSelected = selectedDateStr === dateStr;
            return (
              <Pressable
                key={dayNum}
                style={styles.calCell}
                onPress={() => {
                  setSelectedDateStr(dateStr);
                  setCalendarModalOpen(false);
                }}
              >
                <View
                  style={[
                    styles.calDayCircle,
                    hasActivity && styles.calDayActivity,
                    isSelected && styles.calDaySelected,
                  ]}
                >
                  <RellyText variant="bold" style={styles.dayNum}>
                    {dayNum}
                  </RellyText>
                </View>
              </Pressable>
            );
          })}
        </View>
      </BottomSheet>

      {/* Log Drill Sheet for the selected date */}
      <DrillLogSheet
        visible={logSheetOpen}
        onClose={() => setLogSheetOpen(false)}
        challenge={selectedDrill ?? drills[0] ?? null}
        selectableDrills={drills}
        onSelectChallenge={setSelectedDrill}
        personalBest={
          (selectedDrill ?? drills[0])
            ? (personalBests[(selectedDrill ?? drills[0])!.id] ?? null)
            : null
        }
        recentResults={
          (selectedDrill ?? drills[0])
            ? recentResults.filter((r) => r.challengeId === (selectedDrill ?? drills[0])!.id)
            : []
        }
        initialDateStr={selectedDateStr}
      />
    </>
  );
}

const styles = StyleSheet.create({
  sectionCard: { gap: 14, borderRadius: 20 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  limeIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: { fontSize: 22, lineHeight: 24, color: colors.ink },

  weekRow: { flexDirection: "row", justifyContent: "space-between" },
  dayCol: { flex: 1, alignItems: "center", gap: 5 },
  dayLabel: { fontSize: 12, color: colors.mutedStrong },
  dayLabelActive: { color: colors.ink },
  dayCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  dayCircleToday: {
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
  },
  dayCircleSelected: {
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
  },
  dayNum: { fontSize: 14, color: colors.ink },
  flameSlot: { height: 16, alignItems: "center", justifyContent: "center" },
  flameIcon: { fontSize: 13, lineHeight: 15 },

  dayInspector: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: 12,
    gap: 10,
  },
  inspectorHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  inspectorDate: { fontSize: 20, lineHeight: 22, color: colors.ink },
  logDrillPill: {
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  logDrillText: { fontSize: 12, color: colors.ink },

  attemptList: { gap: 8 },
  attemptCard: {
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 10,
    gap: 2,
  },
  attemptTitle: { fontSize: 14, color: colors.ink },
  attemptMeta: { fontSize: 12, color: colors.mutedStrong },
  attemptScore: { fontSize: 12, color: colors.ink },
  attemptNote: { fontSize: 12, color: colors.mutedStrong, fontStyle: "italic", marginTop: 2 },
  emptyDayCopy: {
    fontSize: 13,
    color: colors.mutedStrong,
    textAlign: "center",
    paddingVertical: 8,
  },

  calRow: { flexDirection: "row" },
  calHead: { flex: 1, textAlign: "center", fontSize: 11, color: colors.mutedStrong },
  calGrid: { flexDirection: "row", flexWrap: "wrap" },
  calCell: { width: "14.285%", alignItems: "center", paddingVertical: 5 },
  calDayCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  calDayActivity: { backgroundColor: colors.accentSoft },
  calDaySelected: {
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
  },
});
