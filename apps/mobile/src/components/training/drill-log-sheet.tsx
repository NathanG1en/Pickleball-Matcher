import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";

import type { TrainingResultItem } from "@relly/api-client";
import type { ChallengeTemplateRecord } from "@relly/core";
import { borders, colors, radii, typography } from "@relly/design-tokens";
import {
  BoltIcon,
  BottomSheet,
  Button,
  CalendarIcon,
  PlayIcon,
  RellyMascot,
  RellyText,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { hardShadow } from "@/lib/hard-shadow";

function getTodayDateStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate(),
  ).padStart(2, "0")}`;
}

function formatToggleDateLabel(dateStr: string, todayStr: string): string {
  if (dateStr === todayStr) return "Today";
  const parts = dateStr.split("-").map(Number);
  if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }
  return dateStr;
}

function formatMetricInputLabel(challenge: ChallengeTemplateRecord): string {
  if (challenge.trackingFormat === "timed") return "Duration (Seconds)";
  if (challenge.trackingFormat === "wins") {
    if (challenge.scoreUnit === "points") return "Points Won";
    if (challenge.scoreUnit === "games") return "Games Won";
    return "Wins";
  }
  const unit = challenge.scoreUnit.trim();
  if (!unit) return "Score";
  return unit.charAt(0).toUpperCase() + unit.slice(1);
}

function formatMetricShort(challenge: ChallengeTemplateRecord, val: number): string {
  if (challenge.trackingFormat === "accuracy") return `${Math.round(val)}%`;
  if (challenge.trackingFormat === "timed") return `${val}s`;
  return `${val} ${challenge.scoreUnit || "reps"}`;
}

function splitInstructionBullets(instructions: string): readonly string[] {
  const lines = instructions
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-•*\d.)\s]+/, "").trim())
    .filter(Boolean);
  if (lines.length > 1) return lines;
  const sentences = instructions
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return sentences.length > 1 ? sentences : [instructions.trim()];
}

export interface DrillLogSheetProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly challenge: ChallengeTemplateRecord | null;
  /** Optional list of drills for choosing a drill (used by This Week `+ Log Drill`). */
  readonly selectableDrills?: readonly ChallengeTemplateRecord[];
  readonly onSelectChallenge?: (drill: ChallengeTemplateRecord) => void;
  readonly planItemId?: string | null;
  readonly targetBenchmark?: number | null;
  readonly personalBest?: number | null;
  readonly recentResults?: readonly TrainingResultItem[];
  readonly initialDateStr?: string;
}

/**
 * 1:1 match of `DrillPreviewDrawer` + `InlineResultLogger` (`drawerMode`) in
 * `apps/web/src/components/training/drill-preview-drawer.tsx` & `inline-result-logger.tsx`.
 */
export function DrillLogSheet({
  visible,
  onClose,
  challenge,
  selectableDrills,
  onSelectChallenge,
  planItemId = null,
  targetBenchmark = null,
  personalBest = null,
  recentResults = [],
  initialDateStr,
}: DrillLogSheetProps) {
  const { api } = useAuth();
  const queryClient = useQueryClient();
  const todayStr = getTodayDateStr();

  const [activeTab, setActiveTab] = useState<"log" | "history">("log");
  const [showInstructions, setShowInstructions] = useState(false);
  const [showDrillPicker, setShowDrillPicker] = useState(false);
  const [scorePrimary, setScorePrimary] = useState(10);
  const [scoreSecondary, setScoreSecondary] = useState(20);
  const [tallyMode, setTallyMode] = useState(false);
  const [practiceDate, setPracticeDate] = useState(initialDateStr ?? todayStr);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [notes, setNotes] = useState("");
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [celebrating, setCelebrating] = useState<{
    readonly pointsEarned: number;
    readonly isPersonalBest: boolean;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Built-in stopwatch for timed drills
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const timerStartRef = useRef<number | null>(null);

  const lastResult = recentResults[0] ?? null;

  useEffect(() => {
    if (!visible || !challenge) return;
    // Opening the sheet starts a fresh form. It stays mounted so it can animate closed.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveTab("log");
    setShowInstructions(false);
    setShowDrillPicker(false);
    setCelebrating(null);
    setErrorMsg(null);
    setTallyMode(false);
    setTimerRunning(false);
    setElapsedMs(0);
    timerStartRef.current = null;
    setNotes("");
    setShowNoteInput(false);
    setPracticeDate(initialDateStr ?? todayStr);
    setShowDatePicker(false);

    if (lastResult) {
      setScorePrimary(lastResult.scorePrimary);
      setScoreSecondary(
        challenge.trackingFormat === "accuracy" ? (lastResult.scoreSecondary ?? 20) : 0,
      );
    } else if (challenge.trackingFormat === "accuracy") {
      setScorePrimary(15);
      setScoreSecondary(20);
    } else if (challenge.trackingFormat === "timed") {
      setScorePrimary(30);
      setScoreSecondary(0);
    } else {
      setScorePrimary(challenge.defaultTargetGoal ?? 10);
      setScoreSecondary(0);
    }
    // Only opening it or changing drill resets the form; new results must not clear what is typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, challenge?.id, initialDateStr]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      if (timerStartRef.current !== null) {
        setElapsedMs(Date.now() - timerStartRef.current);
      }
    }, 100);
    return () => clearInterval(id);
  }, [timerRunning]);

  const recordMutation = useMutation({
    mutationFn: async () => {
      if (!challenge) throw new Error("No drill selected");
      return api.training.recordResult({
        challengeId: challenge.id,
        planItemId,
        scorePrimary: Number(scorePrimary),
        scoreSecondary:
          challenge.trackingFormat === "accuracy" ? Number(scoreSecondary) : undefined,
        notes: notes.trim() || null,
        practiceDate,
      });
    },
    onSuccess: (res) => {
      setErrorMsg(null);
      setNotes("");
      setShowInstructions(false);
      setCelebrating({
        pointsEarned: res.pointsEarned,
        isPersonalBest: res.isPersonalBest,
      });
      void queryClient.invalidateQueries({ queryKey: ["training"] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : "Unable to save attempt.");
    },
  });

  const instructionBullets = useMemo(
    () => (challenge?.instructions ? splitInstructionBullets(challenge.instructions) : []),
    [challenge],
  );

  if (!challenge) return null;

  const isAccuracy = challenge.trackingFormat === "accuracy";
  const isTimed = challenge.trackingFormat === "timed";
  const effectiveTarget = targetBenchmark ?? challenge.defaultTargetGoal ?? null;
  const targetSubtitle =
    effectiveTarget != null
      ? `Target: ${formatMetricShort(challenge, effectiveTarget)}`
      : undefined;
  const hasHelp = Boolean(challenge.instructions || challenge.videoUrl);
  const calculatedAccuracy =
    isAccuracy && scoreSecondary > 0
      ? Math.round((Math.min(scorePrimary, scoreSecondary) / scoreSecondary) * 100)
      : null;

  const lastDisplay = lastResult
    ? isAccuracy && lastResult.scoreSecondary
      ? `${lastResult.scorePrimary}/${lastResult.scoreSecondary}`
      : formatMetricShort(challenge, lastResult.metricValue)
    : null;
  const pbDisplay = personalBest != null ? formatMetricShort(challenge, personalBest) : null;

  // Quick date options (Today, Yesterday, 2 days ago) for native date selection
  const quickDates = [0, 1, 2, 3].map((daysAgo) => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    const str = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate(),
    ).padStart(2, "0")}`;
    return {
      value: str,
      label:
        daysAgo === 0
          ? "Today"
          : daysAgo === 1
            ? "Yesterday"
            : d.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    };
  });

  function handleToggleTimer() {
    if (timerRunning) {
      const total =
        timerStartRef.current !== null ? Date.now() - timerStartRef.current : elapsedMs;
      setTimerRunning(false);
      setElapsedMs(total);
      setScorePrimary(Math.max(0.1, Math.round(total / 100) / 10));
    } else {
      timerStartRef.current = Date.now() - elapsedMs;
      setTimerRunning(true);
    }
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={challenge.title.toUpperCase()}
      subtitle={targetSubtitle}
      footer={
        !celebrating && activeTab === "log" ? (
          <Button
            label="Save Attempt"
            size="lg"
            loading={recordMutation.isPending}
            onPress={() => recordMutation.mutate()}
          />
        ) : undefined
      }
    >
      {/* Optional Drill Selector (when launched from This Week `+ Log Drill`) */}
      {selectableDrills && selectableDrills.length > 1 && onSelectChallenge && !celebrating ? (
        <View style={styles.selectorWrap}>
          <Pressable
            onPress={() => setShowDrillPicker((v) => !v)}
            accessibilityRole="button"
          >
            <View style={styles.selectorBtn}>
              <RellyText variant="bold" style={styles.selectorLabel} numberOfLines={1}>
                Drill: {challenge.title}
              </RellyText>
              <RellyText variant="extrabold" style={styles.selectorAction}>
                {showDrillPicker ? "Done" : "Change"}
              </RellyText>
            </View>
          </Pressable>
          {showDrillPicker ? (
            <ScrollView style={styles.drillPickerList} nestedScrollEnabled>
              {selectableDrills.map((d) => {
                const active = d.id === challenge.id;
                return (
                  <Pressable
                    key={d.id}
                    onPress={() => {
                      onSelectChallenge(d);
                      setShowDrillPicker(false);
                    }}
                  >
                    <View style={[styles.drillPickerRow, active && styles.drillPickerRowActive]}>
                      <RellyText variant="bold" style={styles.drillPickerText} numberOfLines={1}>
                        {d.title}
                      </RellyText>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}
        </View>
      ) : null}

      {/* Top Helper Row: Segmented [ Log Attempt | History ] + `?` Help toggle */}
      {!celebrating ? (
        <View style={styles.topControlsRow}>
          <View style={styles.segmentedBar}>
            {(["log", "history"] as const).map((tab) => {
              const active = activeTab === tab;
              return (
                <Pressable
                  key={tab}
                  style={styles.flex}
                  onPress={() => setActiveTab(tab)}
                  accessibilityRole="tab"
                >
                  <View style={[styles.segItem, active && styles.segItemActive]}>
                    <RellyText
                      variant="bold"
                      style={[styles.segText, !active && styles.segTextMuted]}
                    >
                      {tab === "log" ? "Log Attempt" : "History"}
                    </RellyText>
                  </View>
                </Pressable>
              );
            })}
          </View>

          {hasHelp ? (
            <Pressable
              onPress={() => setShowInstructions((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel="How to practice"
            >
              <View style={[styles.helpBtn, showInstructions && styles.helpBtnActive]}>
                <RellyText variant="extrabold" style={styles.helpBtnText}>
                  ?
                </RellyText>
              </View>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* Celebration Screen matching `DrillPreviewDrawer` */}
      {celebrating ? (
        <View style={styles.celebrateWrap}>
          <RellyMascot pose="celebrate" size={110} />
          <View style={styles.celebrateTextWrap}>
            <RellyText variant="display" style={styles.celebrateTitle}>
              {celebrating.isPersonalBest ? "NEW PERSONAL BEST!" : "ATTEMPT LOGGED!"}
            </RellyText>
            <View style={styles.celebrateXpRow}>
              <BoltIcon size={18} fill={colors.accent} />
              <RellyText variant="display" style={styles.celebrateXp}>
                +{celebrating.pointsEarned} XP
              </RellyText>
            </View>
          </View>
          <Button
            label="Record Another Attempt"
            size="lg"
            onPress={() => setCelebrating(null)}
          />
        </View>
      ) : (
        <>
          {/* Toggleable How to Practice card */}
          {showInstructions && hasHelp ? (
            <View style={styles.instructionsCard}>
              <View style={styles.instructionsHeader}>
                <RellyText variant="extrabold" style={styles.instructionsTitle}>
                  How to practice
                  {challenge.recommendedDurationMinutes
                    ? ` · ${challenge.recommendedDurationMinutes} min`
                    : ""}
                </RellyText>
                {challenge.videoUrl ? (
                  <Pressable onPress={() => void Linking.openURL(challenge.videoUrl!)}>
                    <View style={styles.watchDemoPill}>
                      <PlayIcon size={10} color={colors.ink} />
                      <RellyText variant="extrabold" style={styles.watchDemoText}>
                        Watch Demo
                      </RellyText>
                    </View>
                  </Pressable>
                ) : null}
              </View>
              {instructionBullets.map((step, i) => (
                <RellyText key={i} variant="body" style={styles.instructionBullet}>
                  • {step}
                </RellyText>
              ))}
            </View>
          ) : null}

          {activeTab === "log" ? (
            <View style={styles.logBody}>
              {errorMsg ? (
                <View style={styles.errorBox}>
                  <RellyText variant="bold" style={styles.errorText}>
                    {errorMsg}
                  </RellyText>
                </View>
              ) : null}

              {/* ACCURACY FORMAT */}
              {isAccuracy ? (
                <View style={styles.sectionGap}>
                  {(lastDisplay || pbDisplay) ? (
                    <View style={styles.contextRow}>
                      {lastDisplay ? (
                        <RellyText variant="bold" style={styles.contextText}>
                          Last: {lastDisplay}
                        </RellyText>
                      ) : null}
                      {pbDisplay ? (
                        <RellyText variant="bold" style={styles.contextText}>
                          PB: {pbDisplay}
                        </RellyText>
                      ) : null}
                    </View>
                  ) : null}

                  <View style={styles.presetRow}>
                    <View style={styles.presetGroup}>
                      {[10, 20, 25, 50].map((preset) => {
                        const active = !tallyMode && scoreSecondary === preset;
                        return (
                          <Pressable
                            key={preset}
                            onPress={() => {
                              setTallyMode(false);
                              setScoreSecondary(preset);
                              setScorePrimary((p) => Math.min(p, preset));
                            }}
                          >
                            <View style={[styles.presetBtn, active && styles.presetBtnActive]}>
                              <RellyText
                                variant="mono"
                                style={[
                                  styles.presetText,
                                  active && styles.presetTextActive,
                                ]}
                              >
                                {preset}
                              </RellyText>
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>

                    <Pressable
                      onPress={() => {
                        if (!tallyMode) {
                          setScorePrimary(0);
                          setScoreSecondary(0);
                          setTallyMode(true);
                        } else {
                          if (scoreSecondary === 0) setScoreSecondary(20);
                          setTallyMode(false);
                        }
                      }}
                    >
                      <View style={[styles.presetBtn, tallyMode && styles.presetBtnActive]}>
                        <RellyText
                          variant="bold"
                          style={[styles.presetText, tallyMode && styles.presetTextActive]}
                        >
                          {tallyMode ? "Manual" : "Live tally"}
                        </RellyText>
                      </View>
                    </Pressable>
                  </View>

                  {tallyMode ? (
                    <View style={styles.tallyRow}>
                      <Pressable
                        style={styles.flex}
                        onPress={() => {
                          setScorePrimary((p) => p + 1);
                          setScoreSecondary((s) => s + 1);
                        }}
                      >
                        <View style={styles.tallyMadeBtn}>
                          <RellyText variant="extrabold" style={styles.tallyBtnText}>
                            +1 Made
                          </RellyText>
                        </View>
                      </Pressable>
                      <Pressable
                        style={styles.flex}
                        onPress={() => setScoreSecondary((s) => s + 1)}
                      >
                        <View style={styles.tallyMissBtn}>
                          <RellyText variant="extrabold" style={styles.tallyBtnText}>
                            +1 Missed
                          </RellyText>
                        </View>
                      </Pressable>
                    </View>
                  ) : (
                    <View style={styles.dualGrid}>
                      <View style={styles.flex}>
                        <RellyText variant="bold" style={styles.smallLabel}>
                          Shots In
                        </RellyText>
                        <View style={styles.compactStepper}>
                          <Pressable
                            onPress={() => setScorePrimary((p) => Math.max(0, p - 1))}
                          >
                            <View style={styles.compactStepWing}>
                              <RellyText variant="extrabold" style={styles.compactStepSym}>
                                −
                              </RellyText>
                            </View>
                          </Pressable>
                          <RellyText variant="mono" style={styles.compactStepVal}>
                            {scorePrimary}
                          </RellyText>
                          <Pressable
                            onPress={() =>
                              setScorePrimary((p) => Math.min(scoreSecondary, p + 1))
                            }
                          >
                            <View style={styles.compactStepWing}>
                              <RellyText variant="extrabold" style={styles.compactStepSym}>
                                +
                              </RellyText>
                            </View>
                          </Pressable>
                        </View>
                      </View>

                      <View style={styles.flex}>
                        <RellyText variant="bold" style={styles.smallLabel}>
                          Total Attempts
                        </RellyText>
                        <View style={styles.compactStepper}>
                          <Pressable
                            onPress={() => setScoreSecondary((s) => Math.max(1, s - 5))}
                          >
                            <View style={styles.compactStepWing}>
                              <RellyText variant="extrabold" style={styles.compactStepSym}>
                                −
                              </RellyText>
                            </View>
                          </Pressable>
                          <RellyText variant="mono" style={styles.compactStepVal}>
                            {scoreSecondary}
                          </RellyText>
                          <Pressable onPress={() => setScoreSecondary((s) => s + 5)}>
                            <View style={styles.compactStepWing}>
                              <RellyText variant="extrabold" style={styles.compactStepSym}>
                                +
                              </RellyText>
                            </View>
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  )}

                  {calculatedAccuracy !== null ? (
                    <View style={styles.accuracyPreview}>
                      <RellyText variant="extrabold" style={styles.accuracyPreviewText}>
                        Result: {scorePrimary}/{scoreSecondary} ({calculatedAccuracy}%)
                      </RellyText>
                    </View>
                  ) : null}
                </View>
              ) : (
                /* STANDARD / STREAK / TIMED / WINS FORMAT (`drawerMode` big stepper) */
                <View style={styles.sectionGap}>
                  {isTimed ? (
                    <View style={styles.stopwatchCard}>
                      <RellyText variant="mono" style={styles.stopwatchVal}>
                        {(elapsedMs / 1000).toFixed(1)}s
                      </RellyText>
                      <View style={styles.stopwatchActions}>
                        {elapsedMs > 0 && !timerRunning ? (
                          <Pressable
                            onPress={() => {
                              setTimerRunning(false);
                              setElapsedMs(0);
                              timerStartRef.current = null;
                            }}
                          >
                            <View style={styles.presetBtn}>
                              <RellyText variant="bold" style={styles.presetText}>
                                Reset
                              </RellyText>
                            </View>
                          </Pressable>
                        ) : null}
                        <Pressable onPress={handleToggleTimer}>
                          <View
                            style={[
                              styles.timerBtn,
                              timerRunning && styles.timerBtnRunning,
                            ]}
                          >
                            <RellyText
                              variant="extrabold"
                              style={[
                                styles.timerBtnText,
                                timerRunning && styles.timerBtnTextRunning,
                              ]}
                            >
                              {timerRunning
                                ? "Stop"
                                : elapsedMs > 0
                                  ? "Resume"
                                  : "Start Timer"}
                            </RellyText>
                          </View>
                        </Pressable>
                      </View>
                    </View>
                  ) : null}

                  <View style={styles.metricHeaderRow}>
                    <RellyText variant="extrabold" style={styles.metricLabel}>
                      {formatMetricInputLabel(challenge)}
                    </RellyText>
                    {(lastDisplay || pbDisplay) ? (
                      <RellyText variant="bold" style={styles.contextText}>
                        {[
                          lastDisplay ? `Last: ${lastDisplay}` : null,
                          pbDisplay ? `PB: ${pbDisplay}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </RellyText>
                    ) : null}
                  </View>

                  <View style={styles.drawerStepper}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Decrease score"
                      onPress={() =>
                        setScorePrimary((p) => Math.max(isTimed ? 1 : 0, p - 1))
                      }
                    >
                      <View style={styles.drawerWingLeft}>
                        <RellyText variant="extrabold" style={styles.drawerWingSym}>
                          −
                        </RellyText>
                      </View>
                    </Pressable>

                    <TextInput
                      value={String(scorePrimary)}
                      onChangeText={(txt) => {
                        const n = Number(txt);
                        if (!Number.isNaN(n)) setScorePrimary(n);
                      }}
                      keyboardType={isTimed ? "decimal-pad" : "number-pad"}
                      style={styles.drawerScoreInput}
                    />

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Increase score"
                      onPress={() => setScorePrimary((p) => p + 1)}
                    >
                      <View style={styles.drawerWingRight}>
                        <RellyText variant="extrabold" style={styles.drawerWingSym}>
                          +
                        </RellyText>
                      </View>
                    </Pressable>
                  </View>
                </View>
              )}

              {/* Compact Optional Controls Row: Date Toggle · + Add note */}
              <View style={styles.optionalRow}>
                <Pressable
                  onPress={() => setShowDatePicker((v) => !v)}
                  accessibilityRole="button"
                >
                  <View style={styles.optionalToggle}>
                    <CalendarIcon size={15} color={colors.mutedStrong} />
                    <RellyText variant="bold" style={styles.optionalToggleText}>
                      {formatToggleDateLabel(practiceDate, todayStr)} ✎
                    </RellyText>
                  </View>
                </Pressable>

                <Pressable
                  onPress={() => setShowNoteInput((v) => !v)}
                  accessibilityRole="button"
                >
                  <RellyText variant="bold" style={styles.optionalToggleText}>
                    {showNoteInput ? "− Hide note" : "+ Add note"}
                  </RellyText>
                </Pressable>
              </View>

              {showDatePicker ? (
                <View style={styles.dateChipsRow}>
                  {quickDates.map((d) => {
                    const active = practiceDate === d.value;
                    return (
                      <Pressable
                        key={d.value}
                        onPress={() => {
                          setPracticeDate(d.value);
                          setShowDatePicker(false);
                        }}
                      >
                        <View style={[styles.presetBtn, active && styles.presetBtnActive]}>
                          <RellyText
                            variant="bold"
                            style={[styles.presetText, active && styles.presetTextActive]}
                          >
                            {d.label}
                          </RellyText>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              {showNoteInput ? (
                <TextInput
                  value={notes}
                  onChangeText={setNotes}
                  placeholder="Optional note (e.g. felt solid on backhand)"
                  placeholderTextColor={colors.muted}
                  maxLength={200}
                  style={styles.noteInput}
                />
              ) : null}
            </View>
          ) : (
            /* HISTORY TAB */
            <View style={styles.historyBody}>
              {recentResults.length === 0 ? (
                <View style={styles.historyEmpty}>
                  <RellyText variant="extrabold" style={styles.historyEmptyTitle}>
                    No attempts logged yet.
                  </RellyText>
                  <RellyText variant="body" style={styles.contextText}>
                    Your first score sets your starting point.
                  </RellyText>
                  <Button
                    label="Log First Attempt"
                    size="md"
                    onPress={() => setActiveTab("log")}
                  />
                </View>
              ) : (
                <>
                  {pbDisplay ? (
                    <View style={styles.pbHeader}>
                      <RellyText variant="bold" style={styles.smallLabel}>
                        PERSONAL BEST
                      </RellyText>
                      <RellyText variant="display" style={styles.pbValue}>
                        {pbDisplay}
                      </RellyText>
                    </View>
                  ) : null}

                  <View style={styles.dividedList}>
                    {recentResults.slice(0, 6).map((r, idx) => (
                      <View
                        key={r.id}
                        style={[styles.historyRow, idx > 0 && styles.rowBorder]}
                      >
                        <View style={styles.flex}>
                          <RellyText variant="extrabold" style={styles.historyScore}>
                            {isAccuracy && r.scoreSecondary
                              ? `${r.scorePrimary}/${r.scoreSecondary} (${Math.round(r.metricValue)}%)`
                              : formatMetricShort(challenge, r.metricValue)}
                          </RellyText>
                          {r.notes ? (
                            <RellyText variant="body" style={styles.contextText} numberOfLines={1}>
                              “{r.notes}”
                            </RellyText>
                          ) : null}
                        </View>
                        <RellyText variant="mono" style={styles.contextText}>
                          {new Date(r.recordedAt).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                          })}
                        </RellyText>
                      </View>
                    ))}
                  </View>
                </>
              )}
            </View>
          )}
        </>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  selectorWrap: { gap: 8 },
  selectorBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    gap: 8,
  },
  selectorLabel: { flex: 1, fontSize: 14, color: colors.ink },
  selectorAction: { fontSize: 12, color: colors.ink, textDecorationLine: "underline" },
  drillPickerList: {
    maxHeight: 160,
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  drillPickerRow: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  drillPickerRowActive: { backgroundColor: colors.accentSoft },
  drillPickerText: { fontSize: 13, color: colors.ink },

  topControlsRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  segmentedBar: {
    flex: 1,
    flexDirection: "row",
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 12,
    padding: 3,
    gap: 4,
  },
  segItem: {
    minHeight: 36,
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
  helpBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: hardShadow(2),
  },
  helpBtnActive: { backgroundColor: colors.accent },
  helpBtnText: { fontSize: 15, color: colors.ink },

  instructionsCard: {
    borderRadius: 16,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    padding: 14,
    gap: 8,
  },
  instructionsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  instructionsTitle: { fontSize: 14, color: colors.ink },
  watchDemoPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  watchDemoText: { fontSize: 11, color: colors.ink },
  instructionBullet: { fontSize: 13, lineHeight: 19, color: colors.mutedStrong },

  celebrateWrap: { alignItems: "center", paddingVertical: 16, gap: 14 },
  celebrateTextWrap: { alignItems: "center", gap: 4 },
  celebrateTitle: { fontSize: 28, lineHeight: 30, color: colors.ink },
  celebrateXpRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  celebrateXp: { fontSize: 20, color: colors.ink },

  logBody: { gap: 14 },
  sectionGap: { gap: 10 },
  errorBox: {
    padding: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#E11D48",
    backgroundColor: "#FFE4E6",
  },
  errorText: { fontSize: 12, color: "#881337" },
  contextRow: { flexDirection: "row", justifyContent: "space-between" },
  contextText: { fontSize: 12, color: colors.mutedStrong },
  smallLabel: { fontSize: 11, color: colors.mutedStrong, marginBottom: 4 },
  metricHeaderRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 8,
  },
  metricLabel: { fontSize: 14, color: colors.ink },

  drawerStepper: {
    flexDirection: "row",
    alignItems: "stretch",
    height: 66,
    borderRadius: 16,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    overflow: "hidden",
  },
  drawerWingLeft: {
    width: 64,
    height: "100%",
    backgroundColor: colors.canvas,
    borderRightWidth: borders.default,
    borderRightColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  drawerWingRight: {
    width: 64,
    height: "100%",
    backgroundColor: colors.canvas,
    borderLeftWidth: borders.default,
    borderLeftColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  drawerWingSym: { fontSize: 24, color: colors.ink },
  drawerScoreInput: {
    flex: 1,
    textAlign: "center",
    fontFamily: "BarlowCondensed_700Bold",
    fontSize: 36,
    color: colors.ink,
    paddingHorizontal: 8,
  },

  presetRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  presetGroup: { flexDirection: "row", gap: 6 },
  presetBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  presetBtnActive: { backgroundColor: colors.ink },
  presetText: { fontSize: 12, color: colors.ink },
  presetTextActive: { color: colors.accent },

  tallyRow: { flexDirection: "row", gap: 10 },
  tallyMadeBtn: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: hardShadow(2),
  },
  tallyMissBtn: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: hardShadow(2),
  },
  tallyBtnText: { fontSize: 14, color: colors.ink },

  dualGrid: { flexDirection: "row", gap: 10 },
  compactStepper: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    height: 44,
    borderRadius: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    overflow: "hidden",
  },
  compactStepWing: {
    width: 38,
    height: "100%",
    backgroundColor: "#E5E5E5",
    alignItems: "center",
    justifyContent: "center",
  },
  compactStepSym: { fontSize: 16, color: colors.ink },
  compactStepVal: { fontSize: 16, color: colors.ink },
  accuracyPreview: {
    backgroundColor: "#F3F4F6",
    borderRadius: 12,
    paddingVertical: 7,
    alignItems: "center",
  },
  accuracyPreviewText: { fontSize: 12, color: colors.ink },

  stopwatchCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  stopwatchVal: { fontSize: 20, color: colors.ink },
  stopwatchActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  timerBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
    boxShadow: hardShadow(2),
  },
  timerBtnRunning: { backgroundColor: colors.ink },
  timerBtnText: { fontSize: 12, color: colors.ink },
  timerBtnTextRunning: { color: colors.accent },

  optionalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 2,
  },
  optionalToggle: { flexDirection: "row", alignItems: "center", gap: 6 },
  optionalToggleText: { fontSize: 13, color: colors.mutedStrong },
  dateChipsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  noteInput: {
    minHeight: 46,
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },

  historyBody: { gap: 12 },
  historyEmpty: { alignItems: "center", paddingVertical: 16, gap: 10 },
  historyEmptyTitle: { fontSize: 15, color: colors.ink },
  pbHeader: { gap: 2 },
  pbValue: { fontSize: 30, lineHeight: 32, color: colors.ink },
  dividedList: { borderTopWidth: 1, borderTopColor: colors.divider },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  historyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    gap: 10,
  },
  historyScore: { fontSize: 14, color: colors.ink },
});
