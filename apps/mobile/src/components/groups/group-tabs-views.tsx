import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Switch, TextInput, View } from "react-native";

import {
  ApiClientError,
  type GroupWeeklyPlan,
  type PastSessionSummary,
  type PollSummaryItem,
  type RosterPlayerSummary,
} from "@relly/api-client";
import { formatRelativePollDate } from "@relly/core/polls/format";
import { borders, colors, radii, spacing, typography } from "@relly/design-tokens";
import {
  BellIcon,
  BellOffIcon,
  BottomSheet,
  Button,
  Card,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  LockIcon,
  RellyText,
  TrainingIcon,
} from "@/components/ui";
import { useAlertPreferences } from "@/hooks/use-alert-preferences";
import { useDeviceAlerts } from "@/hooks/use-device-alerts";
import { useAuth } from "@/lib/auth-context";
import { hardShadow } from "@/lib/hard-shadow";

const INITIAL_VISIBLE_SESSIONS = 4;
const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"] as const;

function formatWeekOf(year: number, weekNumber: number): string {
  const jan1 = new Date(year, 0, 1);
  const sunday = new Date(year, 0, 1 - jan1.getDay() + (weekNumber - 1) * 7);
  return sunday.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatPollCommaTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const datePart = formatRelativePollDate(d);
  const timePart = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return `${datePart}, ${timePart}`;
}

/**
 * 1:1 match of `GroupPollsCard` + `GroupNotificationsTrigger` +
 * `PollNotificationPreferencesCard` in `apps/web/src/components/polls/`.
 * Push notification switch logic is left untouched (owned by PR 360).
 */
export function GroupPollsView({
  groupId,
  groupName,
  polls,
  canCreatePoll,
  onNewPoll,
}: {
  readonly groupId: string;
  readonly groupName: string;
  readonly polls: readonly PollSummaryItem[];
  readonly canCreatePoll: boolean;
  readonly onNewPoll: () => void;
}) {
  const router = useRouter();
  const [notifOpen, setNotifOpen] = useState(false);
  const device = useDeviceAlerts();
  const alerts = useAlertPreferences({ groupId });
  const pushEnabled = device.enabled;
  const pushMsg = device.message;

  return (
    <>
      <Card style={styles.sectionCard}>
        <View style={styles.headerRow}>
          <RellyText variant="display" style={styles.sectionTitle}>
            {polls.length > 0 ? `POLLS (${polls.length})` : "POLLS"}
          </RellyText>
          {canCreatePoll ? (
            <View style={styles.headerRight}>
              <Pressable
                onPress={() => setNotifOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Group notification settings"
              >
                {({ pressed }) => (
                  <View
                    style={[
                      styles.bellBtn,
                      pushEnabled && styles.bellBtnOn,
                      {
                        boxShadow: pressed ? hardShadow(1) : hardShadow(2),
                        transform: pressed
                          ? [{ translateX: 1 }, { translateY: 1 }]
                          : [{ translateX: 0 }, { translateY: 0 }],
                      },
                    ]}
                  >
                    {pushEnabled ? (
                      <BellIcon size={17} color={colors.ink} />
                    ) : (
                      <BellOffIcon size={17} color={colors.mutedStrong} />
                    )}
                  </View>
                )}
              </Pressable>
              <Button label="+ New Poll" size="sm" onPress={onNewPoll} />
            </View>
          ) : null}
        </View>

        {polls.length === 0 ? (
          <RellyText variant="bold" style={styles.mutedCopy}>
            Create a court poll or open signup before your next session.
          </RellyText>
        ) : (
          <View style={styles.pollList}>
            {polls.map((poll) => {
              const isOpenSignup = poll.pollType === "open_signup";
              const options = poll.options ?? [];
              const confirmedOpt = poll.confirmedOptionId
                ? options.find((o) => o.id === poll.confirmedOptionId)
                : null;
              const isOpen = poll.votingOpen ?? poll.status === "published";

              const badge =
                poll.status === "draft"
                  ? { label: "DRAFT", style: styles.badgeDraft }
                  : poll.status === "confirmed"
                    ? { label: "CONFIRMED", style: styles.badgeConfirmed }
                    : isOpen
                      ? isOpenSignup
                        ? { label: "OPEN SIGNUP", style: styles.badgeSignup }
                        : { label: "LIVE POLL", style: styles.badgeLive }
                      : { label: "CLOSED", style: styles.badgeClosed };

              const totalResponded = poll.totalResponded ?? 0;
              const audienceCount = poll.audienceCount ?? 0;
              const maxVotes = options.reduce((m, o) => Math.max(m, o.voteCount), 0);
              const denom = Math.max(totalResponded, 1);

              return (
                <Pressable
                  key={poll.id}
                  accessibilityRole="button"
                  onPress={() =>
                    router.push({
                      pathname: "/g/[groupId]/polls/[pollId]",
                      params: { groupId, pollId: poll.id },
                    })
                  }
                >
                  {({ pressed }) => (
                    <View
                      style={[
                        styles.pollCard,
                        {
                          boxShadow: pressed ? hardShadow(1) : hardShadow(2),
                          transform: pressed
                            ? [{ translateX: 1 }, { translateY: 1 }]
                            : [{ translateX: 0 }, { translateY: 0 }],
                        },
                      ]}
                    >
                      <View style={styles.pollTopRow}>
                        <View style={[styles.statusPill, badge.style]}>
                          <RellyText variant="extrabold" style={styles.statusText}>
                            {badge.label}
                          </RellyText>
                        </View>
                        <RellyText variant="bold" style={styles.pollRightMeta} numberOfLines={1}>
                          {poll.status === "confirmed"
                            ? (confirmedOpt?.courtName ?? "Venue set")
                            : isOpenSignup
                              ? `${options.length} ${options.length === 1 ? "slot" : "slots"}`
                              : isOpen || poll.status === "draft"
                                ? `Ends ${formatPollCommaTime(poll.votingDeadline)}`
                                : "Voting closed"}
                        </RellyText>
                      </View>

                      <View style={styles.pollTitleBlock}>
                        <RellyText variant="extrabold" style={styles.pollTitle}>
                          {poll.title ? `${poll.title} · ` : ""}
                          {formatPollCommaTime(poll.playAt)}
                        </RellyText>
                        <RellyText variant="body" style={styles.pollSubMeta}>
                          {totalResponded} of {audienceCount} invited players have{" "}
                          {isOpenSignup ? "responded" : "voted"}
                        </RellyText>
                      </View>

                      {options.length > 0 ? (
                        <View style={styles.barsWrap}>
                          {options.map((opt) => {
                            const pct =
                              totalResponded > 0
                                ? Math.min(100, Math.round((opt.voteCount / denom) * 100))
                                : 0;
                            const isHighlighted =
                              poll.confirmedOptionId === opt.id ||
                              (!poll.confirmedOptionId &&
                                maxVotes > 0 &&
                                opt.voteCount === maxVotes);
                            return (
                              <View key={opt.id} style={styles.barItem}>
                                <View style={styles.barLabelRow}>
                                  <RellyText
                                    variant="bold"
                                    style={styles.barCourtName}
                                    numberOfLines={1}
                                  >
                                    {opt.courtName}
                                  </RellyText>
                                  <RellyText variant="mono" style={styles.barCount}>
                                    {opt.voteCount}{" "}
                                    {isOpenSignup
                                      ? "joined"
                                      : opt.voteCount === 1
                                        ? "vote"
                                        : "votes"}
                                  </RellyText>
                                </View>
                                <View style={styles.barTrack}>
                                  {pct > 0 ? (
                                    <View
                                      style={[
                                        styles.barFill,
                                        {
                                          width: `${pct}%`,
                                          backgroundColor: isHighlighted
                                            ? colors.accent
                                            : colors.ink,
                                        },
                                      ]}
                                    />
                                  ) : null}
                                </View>
                              </View>
                            );
                          })}
                        </View>
                      ) : null}
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        )}
      </Card>

      {/* Group Notification Preferences Sheet (push switch logic preserved for PR 360) */}
      <BottomSheet
        visible={notifOpen}
        onClose={() => setNotifOpen(false)}
        title={`${groupName.toUpperCase()} ALERTS`}
        subtitle={
          pushEnabled
            ? (alerts.error ?? "On for this device · Group settings")
            : "Notifications are off on this device"
        }
      >
        {!pushEnabled ? (
          <View style={styles.notifOffCard}>
            <RellyText variant="extrabold" style={styles.notifTitle}>
              Notifications are off on this device
            </RellyText>
            <RellyText variant="body" style={styles.mutedCopy}>
              Turn them on to receive poll updates and confirmations.
            </RellyText>
            <Button label={device.enableLabel} size="md" loading={device.busy} onPress={device.enable} />
            {pushMsg ? (
              <RellyText variant="bold" style={styles.pollSubMeta}>
                {pushMsg}
              </RellyText>
            ) : null}
          </View>
        ) : (
          <View style={styles.dividedList}>
            <View style={styles.prefRow}>
              <View style={styles.flex}>
                <RellyText variant="extrabold" style={styles.notifTitle}>
                  New courts
                </RellyText>
                <RellyText variant="body" style={styles.pollSubMeta}>
                  When someone suggests a spot
                </RellyText>
              </View>
              <Switch
                value={alerts.preferences.notifyNewCourtProposals}
                disabled={alerts.busy}
                onValueChange={() => alerts.toggle("notifyNewCourtProposals")}
                trackColor={{ false: colors.divider, true: colors.ink }}
                thumbColor={alerts.preferences.notifyNewCourtProposals ? colors.accent : colors.white}
              />
            </View>
            <View style={[styles.prefRow, styles.rowBorder]}>
              <View style={styles.flex}>
                <RellyText variant="extrabold" style={styles.notifTitle}>
                  Votes
                </RellyText>
                <RellyText variant="body" style={styles.pollSubMeta}>
                  Vote updates & changes
                </RellyText>
              </View>
              <Switch
                value={alerts.preferences.notifyPollVotes}
                disabled={alerts.busy}
                onValueChange={() => alerts.toggle("notifyPollVotes")}
                trackColor={{ false: colors.divider, true: colors.ink }}
                thumbColor={alerts.preferences.notifyPollVotes ? colors.accent : colors.white}
              />
            </View>
            <View style={[styles.prefRow, styles.rowBorder]}>
              <View style={styles.flex}>
                <RellyText variant="extrabold" style={styles.notifTitle}>
                  New times
                </RellyText>
                <RellyText variant="body" style={styles.pollSubMeta}>
                  Alternate play time ideas
                </RellyText>
              </View>
              <Switch
                value={alerts.preferences.notifyNewTimeProposals}
                disabled={alerts.busy}
                onValueChange={() => alerts.toggle("notifyNewTimeProposals")}
                trackColor={{ false: colors.divider, true: colors.ink }}
                thumbColor={alerts.preferences.notifyNewTimeProposals ? colors.accent : colors.white}
              />
            </View>
          </View>
        )}

        <View style={styles.lockFooter}>
          <LockIcon size={13} color={colors.mutedStrong} />
          <RellyText variant="bold" style={styles.pollSubMeta}>
            Final court confirmations are always sent.
          </RellyText>
        </View>
      </BottomSheet>
    </>
  );
}

/**
 * 1:1 match of `GroupLeaderboard` (`apps/web/src/components/groups/group-leaderboard.tsx`).
 */
export function GroupLeaderboardView({
  roster,
  onSelectPlayer,
}: {
  readonly roster: readonly RosterPlayerSummary[];
  readonly onSelectPlayer: (player: RosterPlayerSummary) => void;
}) {
  const qualified = [...roster]
    .filter((p) => p.rating !== null && p.ratedGamesPlayed >= 5)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));

  if (roster.length === 0) {
    return (
      <Card style={styles.emptyCard}>
        <RellyText variant="bold" style={styles.mutedCopy}>
          No players on the roster yet.
        </RellyText>
      </Card>
    );
  }

  if (qualified.length === 0) {
    return (
      <Card style={styles.emptyCard}>
        <RellyText variant="extrabold" style={styles.notifTitle}>
          No players on the leaderboard yet.
        </RellyText>
        <RellyText variant="bold" style={styles.pollSubMeta}>
          Play at least 5 games to qualify for the leaderboard.
        </RellyText>
      </Card>
    );
  }

  const hasUnqualified = qualified.length < roster.length;

  return (
    <View style={styles.leaderboardBox}>
      {qualified.map((player, index) => {
        const rank = player.rank ?? index + 1;
        const isFirst = rank === 1;
        return (
          <Pressable
            key={player.id}
            onPress={() => onSelectPlayer(player)}
            accessibilityRole="button"
          >
            <View
              style={[
                styles.lbRow,
                isFirst && styles.lbRowFirst,
                index > 0 && styles.rowBorder,
              ]}
            >
              <View style={[styles.rankSquare, isFirst && styles.rankSquareFirst]}>
                <RellyText variant="extrabold" style={styles.rankSquareText}>
                  #{rank}
                </RellyText>
              </View>

              <View style={styles.flex}>
                <RellyText variant="extrabold" style={styles.lbName} numberOfLines={1}>
                  {player.name}
                </RellyText>
                <RellyText variant="bold" style={styles.pollSubMeta} numberOfLines={1}>
                  {player.ratedGamesPlayed}{" "}
                  {player.ratedGamesPlayed === 1 ? "game" : "games"}
                  {player.username ? ` · @${player.username}` : ""}
                </RellyText>
              </View>

              <View style={styles.lbRight}>
                <RellyText variant="mono" style={styles.lbRating}>
                  {player.dupr ?? "—"}
                </RellyText>
                <RellyText variant="bold" style={styles.lbRatingLabel}>
                  Rating
                </RellyText>
              </View>
            </View>
          </Pressable>
        );
      })}

      {hasUnqualified ? (
        <View style={styles.lbFooter}>
          <RellyText variant="bold" style={styles.pollSubMeta}>
            Minimum 5 games required to appear on the leaderboard.
          </RellyText>
        </View>
      ) : null}
    </View>
  );
}

/**
 * 1:1 match of `WeeklyTrainingCard` (`apps/web/src/components/training/weekly-training-card.tsx`).
 */
export function GroupWeeklyTrainingCard({
  groupId,
  isOrganizer,
  plan,
}: {
  readonly groupId: string;
  readonly isOrganizer: boolean;
  readonly plan: GroupWeeklyPlan | null;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { api } = useAuth();
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [scoreInput, setScoreInput] = useState("");
  const [logError, setLogError] = useState<string | null>(null);

  const recordMutation = useMutation({
    mutationFn: (input: { challengeId: string; planItemId: string; scorePrimary: number }) =>
      api.training.recordResult({
        challengeId: input.challengeId,
        groupId,
        planItemId: input.planItemId,
        scorePrimary: input.scorePrimary,
      }),
    onSuccess: () => {
      setScoreInput("");
      setLogError(null);
      setExpandedItemId(null);
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      void queryClient.invalidateQueries({ queryKey: ["training"] });
    },
    onError: (err) => {
      setLogError(err instanceof ApiClientError ? err.message : "Could not log attempt.");
    },
  });

  if (!plan) {
    return (
      <Card style={styles.sectionCard}>
        <View style={styles.iconTitleRow}>
          <View style={styles.limeIconBox}>
            <TrainingIcon size={18} color={colors.ink} />
          </View>
          <RellyText variant="display" style={styles.sectionTitle}>
            WEEKLY TRAINING
          </RellyText>
        </View>
        <RellyText variant="body" style={styles.mutedCopy}>
          {isOrganizer
            ? "Publish a plan for your group to work towards."
            : "No weekly training plan is currently active."}
        </RellyText>
        <Button
          label={isOrganizer ? "Create Weekly Plan →" : "Browse Training Hub →"}
          variant="secondary"
          onPress={() => {
            if (isOrganizer) {
              router.push(`/g/${encodeURIComponent(groupId)}/training/plan/new` as never);
            } else {
              router.push("/(tabs)/training");
            }
          }}
        />
      </Card>
    );
  }

  const completedSet = new Set(plan.completedChallengeIds);
  const completedCount = plan.items.filter((i) => completedSet.has(i.challengeId)).length;
  const pct = plan.items.length > 0 ? Math.round((completedCount / plan.items.length) * 100) : 0;

  return (
    <Card style={styles.sectionCard}>
      <View style={styles.headerRow}>
        <View style={[styles.iconTitleRow, styles.flex]}>
          <View style={styles.limeIconBox}>
            <TrainingIcon size={18} color={colors.ink} />
          </View>
          <View style={styles.flex}>
            <RellyText variant="bold" style={styles.pollSubMeta}>
              Week of {formatWeekOf(plan.plan.year, plan.plan.weekNumber)} · Training
            </RellyText>
            <RellyText variant="display" style={styles.sectionTitle} numberOfLines={1}>
              {plan.plan.title.toUpperCase()}
            </RellyText>
          </View>
        </View>
        <View style={styles.donePill}>
          <RellyText variant="bold" style={styles.donePillText}>
            {completedCount} / {plan.items.length} Done
          </RellyText>
        </View>
      </View>

      {plan.plan.focusNotes ? (
        <View style={styles.focusBox}>
          <RellyText variant="body" style={styles.mutedCopy}>
            {plan.plan.focusNotes}
          </RellyText>
        </View>
      ) : null}

      <View style={styles.barTrack}>
        {pct > 0 ? (
          <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: colors.accent }]} />
        ) : null}
      </View>

      <View style={styles.drillList}>
        {plan.items.map((item) => {
          const isDone = completedSet.has(item.challengeId);
          const isExpanded = expandedItemId === item.id;
          const last = plan.lastResults[item.challengeId];
          return (
            <View key={item.id} style={[styles.drillCard, isDone && styles.drillCardDone]}>
              <View style={styles.drillTopRow}>
                <View style={[styles.drillCheck, isDone && styles.drillCheckDone]}>
                  {isDone ? <CheckIcon size={12} color={colors.ink} strokeWidth={3} /> : null}
                </View>
                <View style={styles.flex}>
                  <RellyText variant="bold" style={styles.lbName}>
                    {item.challenge?.title ?? "Drill"}
                  </RellyText>
                  {item.customGoalDescription ? (
                    <RellyText variant="body" style={styles.pollSubMeta}>
                      {item.customGoalDescription}
                    </RellyText>
                  ) : last ? (
                    <RellyText variant="body" style={styles.pollSubMeta}>
                      Last time: {last.metricValue} ({last.dateLabel})
                    </RellyText>
                  ) : null}
                </View>
                {item.challenge ? (
                  <Button
                    label={isExpanded ? "Close" : "+ Log Attempt"}
                    variant={isExpanded ? "dark" : "secondary"}
                    size="sm"
                    onPress={() => {
                      setExpandedItemId(isExpanded ? null : item.id);
                      setScoreInput("");
                      setLogError(null);
                    }}
                  />
                ) : null}
              </View>

              {isExpanded && item.challenge ? (
                <View style={styles.inlineLog}>
                  <View style={styles.inlineLogRow}>
                    <TextInput
                      value={scoreInput}
                      onChangeText={setScoreInput}
                      keyboardType="numeric"
                      placeholder={`Score (${item.challenge.scoreUnit || "reps"})`}
                      placeholderTextColor={colors.muted}
                      style={styles.scoreInput}
                    />
                    <Button
                      label={recordMutation.isPending ? "Saving…" : "Save"}
                      size="sm"
                      loading={recordMutation.isPending}
                      onPress={() => {
                        const parsed = Number(scoreInput);
                        if (!Number.isFinite(parsed) || parsed < 0) {
                          setLogError("Enter a valid score.");
                          return;
                        }
                        recordMutation.mutate({
                          challengeId: item.challengeId,
                          planItemId: item.id,
                          scorePrimary: parsed,
                        });
                      }}
                    />
                  </View>
                  {logError ? (
                    <RellyText variant="bold" style={styles.errorText}>
                      {logError}
                    </RellyText>
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>

      <View style={styles.planFooterBtns}>
        <View style={styles.flex}>
          <Button
            label="Practice Weekly Drills →"
            onPress={() => router.push("/(tabs)/training")}
          />
        </View>
        {isOrganizer ? (
          <Button
            label="Edit"
            variant="secondary"
            onPress={() =>
              router.push(`/g/${encodeURIComponent(groupId)}/training/plan/new` as never)
            }
          />
        ) : null}
      </View>
    </Card>
  );
}

/**
 * 1:1 match of `PastSessionsList` (`apps/web/src/components/groups/past-sessions-list.tsx`):
 * - List view with player count, games, `Summary →` opening `SessionSummarySheet`, and organizer `···` menu
 * - Interactive Calendar view with month navigation and selectable days showing that day's sessions
 */
export function GroupPastSessionsView({
  sessions,
  canOrganize,
  onSelectSummary,
  onOpenMenu,
}: {
  readonly sessions: readonly PastSessionSummary[];
  readonly canOrganize: boolean;
  readonly onSelectSummary: (session: PastSessionSummary) => void;
  readonly onOpenMenu: (session: PastSessionSummary) => void;
}) {
  const [viewMode, setViewMode] = useState<"list" | "calendar">("list");
  const [expanded, setExpanded] = useState(false);
  const [monthOffset, setMonthOffset] = useState(0);
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);

  const canCollapse = sessions.length > INITIAL_VISIBLE_SESSIONS;
  const visible = canCollapse && !expanded ? sessions.slice(0, INITIAL_VISIBLE_SESSIONS) : sessions;

  const calendarBase = useMemo(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth() + monthOffset, 1);
  }, [monthOffset]);

  const year = calendarBase.getFullYear();
  const month = calendarBase.getMonth();
  const firstDow = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const sessionsByDay = useMemo(() => {
    const map = new Map<string, PastSessionSummary[]>();
    for (const s of sessions) {
      const d = new Date(s.startedAt);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const list = map.get(key) ?? [];
      list.push(s);
      map.set(key, list);
    }
    return map;
  }, [sessions]);

  const selectedDaySessions = selectedDayKey ? (sessionsByDay.get(selectedDayKey) ?? []) : [];

  function renderSessionRow(session: PastSessionSummary, idx: number, calendarVariant = false) {
    const d = new Date(session.startedAt);
    const fullDate = d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    const shortDate = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const title = session.name || fullDate;
    const sub = [
      session.name ? shortDate : null,
      `${session.playerCount} ${session.playerCount === 1 ? "player" : "players"}`,
      `${session.totalGames} ${session.totalGames === 1 ? "game" : "games"}`,
    ]
      .filter(Boolean)
      .join(" · ");

    return (
      <View
        key={session.id}
        style={[
          calendarVariant ? styles.calSessionRow : styles.sessionRow,
          !calendarVariant && idx > 0 && styles.rowBorder,
        ]}
      >
        <Pressable style={styles.flex} onPress={() => onSelectSummary(session)}>
          <RellyText variant="extrabold" style={styles.lbName} numberOfLines={1}>
            {title}
          </RellyText>
          <RellyText variant="bold" style={styles.pollSubMeta} numberOfLines={1}>
            {sub}
          </RellyText>
        </Pressable>

        <View style={styles.sessionActions}>
          <Pressable onPress={() => onSelectSummary(session)}>
            <RellyText variant="extrabold" style={styles.summaryLink}>
              Summary →
            </RellyText>
          </Pressable>

          {canOrganize ? (
            <Pressable
              onPress={() => onOpenMenu(session)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Session options"
            >
              <View style={styles.rowMoreBtn}>
                <RellyText variant="extrabold" style={styles.moreDots}>
                  ···
                </RellyText>
              </View>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <Card style={styles.sectionCard}>
      <View style={styles.headerRow}>
        <RellyText variant="display" style={styles.sectionTitle}>
          PAST SESSIONS
        </RellyText>

        <View style={styles.viewTabs}>
          {(["list", "calendar"] as const).map((m) => {
            const active = viewMode === m;
            return (
              <Pressable key={m} onPress={() => setViewMode(m)} accessibilityRole="tab">
                <View style={[styles.viewTabItem, active && styles.viewTabItemActive]}>
                  <RellyText
                    variant="bold"
                    style={[styles.viewTabText, !active && styles.viewTabTextMuted]}
                  >
                    {m === "list" ? "List" : "Calendar"}
                  </RellyText>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      {viewMode === "calendar" ? (
        <View style={styles.calBox}>
          <View style={styles.calHeaderRow}>
            <Pressable
              onPress={() => {
                setMonthOffset((m) => m - 1);
                setSelectedDayKey(null);
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Previous month"
            >
              <View style={styles.calNavBtn}>
                <ChevronLeftIcon size={16} color={colors.ink} />
              </View>
            </Pressable>
            <RellyText variant="extrabold" style={styles.calMonth}>
              {calendarBase.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
            </RellyText>
            <Pressable
              onPress={() => {
                setMonthOffset((m) => m + 1);
                setSelectedDayKey(null);
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Next month"
            >
              <View style={styles.calNavBtn}>
                <ChevronRightIcon size={16} color={colors.ink} />
              </View>
            </Pressable>
          </View>

          <View style={styles.calRow}>
            {WEEKDAYS.map((w, i) => (
              <RellyText key={i} variant="bold" style={styles.calHead}>
                {w}
              </RellyText>
            ))}
          </View>

          <View style={styles.calGrid}>
            {Array.from({ length: firstDow + daysInMonth }, (_, slot) => {
              const day = slot - firstDow + 1;
              if (day < 1) return <View key={`pad-${slot}`} style={styles.calCell} />;
              const key = `${year}-${month}-${day}`;
              const hasSession = (sessionsByDay.get(key)?.length ?? 0) > 0;
              const isSelected = selectedDayKey === key;
              return (
                <View key={key} style={styles.calCell}>
                  <Pressable
                    disabled={!hasSession}
                    onPress={() => setSelectedDayKey(isSelected ? null : key)}
                  >
                    <View
                      style={[
                        styles.calDayCircle,
                        hasSession && styles.calDayActive,
                        isSelected && styles.calDaySelected,
                      ]}
                    >
                      <RellyText
                        variant="bold"
                        style={[styles.calDayNum, isSelected && styles.calDayNumSelected]}
                      >
                        {day}
                      </RellyText>
                    </View>
                  </Pressable>
                </View>
              );
            })}
          </View>

          {selectedDaySessions.length > 0 ? (
            <View style={styles.calSelectedList}>
              {selectedDaySessions.map((s, i) => renderSessionRow(s, i, true))}
            </View>
          ) : null}
        </View>
      ) : sessions.length === 0 ? (
        <RellyText variant="bold" style={styles.mutedCopy}>
          No sessions played yet.
        </RellyText>
      ) : (
        <>
          <View style={styles.dividedList}>
            {visible.map((session, idx) => renderSessionRow(session, idx, false))}
          </View>

          {canCollapse ? (
            <Button
              label={expanded ? "Show fewer" : `View all ${sessions.length} sessions`}
              variant="secondary"
              size="sm"
              onPress={() => setExpanded((v) => !v)}
            />
          ) : null}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sectionCard: { gap: 12, borderRadius: 20 },
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  iconTitleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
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
  sectionTitle: { fontSize: 22, lineHeight: 24, color: colors.ink },
  mutedCopy: { fontSize: 13, lineHeight: 19, color: colors.mutedStrong },
  bellBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  bellBtnOn: { backgroundColor: colors.accent },

  pollList: { gap: 12 },
  pollCard: {
    borderRadius: 18,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    padding: 14,
    gap: 10,
  },
  pollTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  statusPill: {
    borderRadius: radii.pill,
    borderWidth: borders.default,
    borderColor: colors.ink,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  badgeDraft: { backgroundColor: colors.rosterCard },
  badgeConfirmed: { backgroundColor: colors.accentSoft },
  badgeSignup: { backgroundColor: colors.organizerRowHover },
  badgeLive: { backgroundColor: colors.accent },
  badgeClosed: { backgroundColor: colors.disabledBg },
  statusText: { fontSize: 10, letterSpacing: 0.4, color: colors.ink },
  pollRightMeta: { fontSize: 12, color: colors.mutedStrong, flexShrink: 1 },
  pollTitleBlock: { gap: 2 },
  pollTitle: { fontSize: 15, color: colors.ink },
  pollSubMeta: { fontSize: 12, color: colors.mutedStrong },
  barsWrap: { gap: 8, paddingTop: 2 },
  barItem: { gap: 4 },
  barLabelRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 8,
  },
  barCourtName: { flex: 1, fontSize: 13, color: colors.ink },
  barCount: { fontSize: 12, color: colors.ink },
  barTrack: {
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    overflow: "hidden",
  },
  barFill: { height: "100%", borderRadius: 4 },

  notifOffCard: {
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    padding: 14,
    gap: 10,
  },
  notifTitle: { fontSize: 14, color: colors.ink },
  dividedList: { borderTopWidth: 1, borderTopColor: colors.divider },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  prefRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 11,
  },
  lockFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: 10,
  },

  emptyCard: { alignItems: "center", gap: 6, paddingVertical: spacing.lg, borderRadius: 20 },
  leaderboardBox: {
    borderRadius: 20,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    overflow: "hidden",
  },
  lbRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    backgroundColor: colors.white,
  },
  lbRowFirst: { backgroundColor: colors.accentSoft },
  rankSquare: {
    width: 36,
    height: 36,
    borderRadius: 11,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  rankSquareFirst: { backgroundColor: colors.accent },
  rankSquareText: { fontSize: 13, color: colors.ink },
  lbName: { fontSize: 15, color: colors.ink },
  lbRight: { alignItems: "flex-end" },
  lbRating: { fontSize: 15, color: colors.ink },
  lbRatingLabel: { fontSize: 11, color: colors.mutedStrong },
  lbFooter: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    backgroundColor: colors.surfaceSubtle,
  },

  donePill: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.surfaceSubtle,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  donePillText: { fontSize: 12, color: colors.ink },
  focusBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.white,
    padding: 10,
  },
  drillList: { gap: 8 },
  drillCard: {
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    padding: 12,
    gap: 10,
  },
  drillCardDone: { backgroundColor: colors.accentSoft },
  drillTopRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  drillCheck: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.muted,
    backgroundColor: colors.surfaceSubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  drillCheckDone: { borderColor: colors.ink, backgroundColor: colors.accent },
  inlineLog: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: 10,
    gap: 6,
  },
  inlineLogRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  scoreInput: {
    flex: 1,
    minHeight: 40,
    borderRadius: 10,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: 10,
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  errorText: { fontSize: 12, color: colors.dangerText },
  planFooterBtns: { flexDirection: "row", gap: 8 },

  viewTabs: {
    flexDirection: "row",
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 10,
    padding: 2,
    gap: 2,
  },
  viewTabItem: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 7 },
  viewTabItemActive: {
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: colors.ink,
  },
  viewTabText: { fontSize: 12, color: colors.ink },
  viewTabTextMuted: { color: colors.mutedStrong },
  sessionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 11,
  },
  calSessionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderRadius: 12,
    backgroundColor: colors.surfaceSubtle,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  sessionActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  summaryLink: { fontSize: 13, color: colors.ink },
  rowMoreBtn: {
    width: 32,
    height: 28,
    borderRadius: 8,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  moreDots: { fontSize: 13, color: colors.ink },

  calBox: { gap: 10 },
  calHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  calNavBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  calMonth: { fontSize: 14, color: colors.ink },
  calRow: { flexDirection: "row" },
  calHead: {
    flex: 1,
    textAlign: "center",
    fontSize: 11,
    color: colors.mutedStrong,
  },
  calGrid: { flexDirection: "row", flexWrap: "wrap" },
  calCell: {
    width: "14.285%",
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  calDayCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  calDayActive: {
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
  },
  calDaySelected: {
    backgroundColor: colors.ink,
  },
  calDayNum: { fontSize: 12, color: colors.ink },
  calDayNumSelected: { color: colors.accent },
  calSelectedList: { gap: 8, paddingTop: 4 },
});
