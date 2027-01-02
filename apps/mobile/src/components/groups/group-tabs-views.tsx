import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Switch, View } from "react-native";

import type { PollSummaryItem, RosterPlayerSummary } from "@relly/api-client";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import {
  BellIcon,
  BellOffIcon,
  BottomSheet,
  Button,
  Card,
  LockIcon,
  RellyText,
} from "@/components/ui";
import { useAlertPreferences } from "@/hooks/use-alert-preferences";
import { useDeviceAlerts } from "@/hooks/use-device-alerts";
import { hardShadow } from "@/lib/hard-shadow";

const INITIAL_VISIBLE_SESSIONS = 4;
const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"] as const;

function formatDateCommaTime(iso: string): string {
  const d = new Date(iso);
  const datePart = d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const timePart = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return `${datePart}, ${timePart}`;
}

/**
 * 1:1 match of `GroupPollsCard` + `GroupNotificationsTrigger` +
 * `PollNotificationPreferencesCard` in `apps/web/src/components/polls/`.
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
                  ? { label: "DRAFT", bg: "#FEF08A" }
                  : poll.status === "confirmed"
                    ? { label: "CONFIRMED", bg: "#BBF7D0" }
                    : isOpen
                      ? isOpenSignup
                        ? { label: "OPEN SIGNUP", bg: "#BAE6FD" }
                        : { label: "LIVE POLL", bg: colors.accent }
                      : { label: "CLOSED", bg: "#E5E5E5" };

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
                      {/* Row 1: Status pill + deadline/confirmed summary */}
                      <View style={styles.pollTopRow}>
                        <View style={[styles.statusPill, { backgroundColor: badge.bg }]}>
                          <RellyText variant="extrabold" style={styles.statusText}>
                            {badge.label}
                          </RellyText>
                        </View>
                        <RellyText variant="bold" style={styles.pollRightMeta} numberOfLines={1}>
                          {poll.status === "confirmed"
                            ? confirmedOpt?.courtName ?? "Venue set"
                            : isOpenSignup
                              ? `${options.length} ${options.length === 1 ? "slot" : "slots"}`
                              : isOpen || poll.status === "draft"
                                ? `Ends ${formatDateCommaTime(poll.votingDeadline)}`
                                : "Voting closed"}
                        </RellyText>
                      </View>

                      {/* Row 2: Title + play time + response count */}
                      <View style={styles.pollTitleBlock}>
                        <RellyText variant="extrabold" style={styles.pollTitle}>
                          {poll.title ? `${poll.title} · ` : ""}
                          {formatDateCommaTime(poll.playAt)}
                        </RellyText>
                        <RellyText variant="body" style={styles.pollSubMeta}>
                          {totalResponded} of {audienceCount} invited players have{" "}
                          {isOpenSignup ? "responded" : "voted"}
                        </RellyText>
                      </View>

                      {/* Row 3: Per-court vote/signup progress bars */}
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

      {/* Group Notification Preferences Sheet (`poll-notification-preferences-card.tsx`) */}
      <BottomSheet
        visible={notifOpen}
        onClose={() => setNotifOpen(false)}
        title={`${groupName.toUpperCase()} ALERTS`}
        subtitle={pushEnabled ? (alerts.error ?? "On for this device · Group settings") : "Notifications are off on this device"}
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
 * 1:1 match of `GroupLeaderboard` (`apps/web/src/components/groups/group-leaderboard.tsx`):
 * - Square `#1` lime badge + soft lime row for rank 1, white `#N` square badges for #2+
 * - Name + `N games · @username`
 * - Right monospace DUPR rating + `Rating` subtitle
 * - Footer minimum games requirement note
 */
export function GroupLeaderboardView({
  roster,
  onSelectPlayer,
}: {
  readonly roster: readonly RosterPlayerSummary[];
  readonly onSelectPlayer: (player: RosterPlayerSummary) => void;
}) {
  const qualified = [...roster]
    .filter((p) => p.ratedGamesPlayed >= 5)
    .sort((a, b) => b.rating - a.rating);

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
                  {player.dupr}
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

export interface GroupSessionRowItem {
  readonly id: string;
  readonly name: string | null;
  readonly type: "structured" | "open_play";
  readonly status: string;
  readonly courtCount: number;
  readonly currentRoundNumber: number;
  readonly startedAt: string;
  readonly endedAt: string | null;
}

/**
 * 1:1 match of `PastSessionsList` (`apps/web/src/components/groups/past-sessions-list.tsx`):
 * - Header: `PAST SESSIONS` + `[ List | Calendar ]` segmented tabs
 * - Hairline-divided rows with session name/date, `shortDate · rounds/Open Play`,
 *   right-aligned `Summary →` link + `···` menu button
 * - `View all N sessions` / `Show fewer` toggle
 */
export function GroupPastSessionsView({
  groupId,
  sessions,
  canOrganize,
  onOpenMenu,
}: {
  readonly groupId: string;
  readonly sessions: readonly GroupSessionRowItem[];
  readonly canOrganize: boolean;
  readonly onOpenMenu: (sessionId: string) => void;
}) {
  const router = useRouter();
  const [viewMode, setViewMode] = useState<"list" | "calendar">("list");
  const [expanded, setExpanded] = useState(false);

  const canCollapse = sessions.length > INITIAL_VISIBLE_SESSIONS;
  const visible = canCollapse && !expanded ? sessions.slice(0, INITIAL_VISIBLE_SESSIONS) : sessions;

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const firstDow = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const activeDaySet = new Set(
    sessions
      .map((s) => new Date(s.startedAt))
      .filter((d) => d.getFullYear() === year && d.getMonth() === month)
      .map((d) => d.getDate()),
  );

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
                </View>
              );
            })}
          </View>
        </View>
      ) : sessions.length === 0 ? (
        <RellyText variant="bold" style={styles.mutedCopy}>
          No sessions played yet.
        </RellyText>
      ) : (
        <>
          <View style={styles.dividedList}>
            {visible.map((session, idx) => {
              const d = new Date(session.startedAt);
              const fullDate = d.toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
                year: "numeric",
              });
              const shortDate = d.toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              });
              const title = session.name || fullDate;
              const sub = [
                session.name ? shortDate : null,
                session.status === "active" ? "Live now" : null,
                session.type === "open_play"
                  ? "Open Play"
                  : `${session.currentRoundNumber} ${session.currentRoundNumber === 1 ? "round" : "rounds"}`,
              ]
                .filter(Boolean)
                .join(" · ");

              return (
                <View
                  key={session.id}
                  style={[styles.sessionRow, idx > 0 && styles.rowBorder]}
                >
                  <Pressable
                    style={styles.flex}
                    onPress={() =>
                      router.push({
                        pathname: "/g/[groupId]/sessions/[sessionId]",
                        params: { groupId, sessionId: session.id },
                      })
                    }
                  >
                    <RellyText variant="extrabold" style={styles.lbName} numberOfLines={1}>
                      {title}
                    </RellyText>
                    <RellyText variant="bold" style={styles.pollSubMeta} numberOfLines={1}>
                      {sub}
                    </RellyText>
                  </Pressable>

                  <View style={styles.sessionActions}>
                    <Pressable
                      onPress={() =>
                        router.push({
                          pathname: "/g/[groupId]/sessions/[sessionId]",
                          params: { groupId, sessionId: session.id },
                        })
                      }
                    >
                      <RellyText variant="extrabold" style={styles.summaryLink}>
                        Summary →
                      </RellyText>
                    </Pressable>

                    {canOrganize ? (
                      <Pressable
                        onPress={() => onOpenMenu(session.id)}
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
            })}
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
  bellGlyph: { fontSize: 15 },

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
  lbRowFirst: { backgroundColor: "#F7FEE7" },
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
    backgroundColor: "#FAFAFA",
  },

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
    gap: 10,
    paddingVertical: 12,
  },
  sessionActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  summaryLink: { fontSize: 13, color: colors.ink },
  rowMoreBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  moreDots: { fontSize: 14, color: colors.ink },
  calBox: { gap: 8 },
  calMonth: { fontSize: 14, color: colors.ink, textAlign: "center" },
  calRow: { flexDirection: "row" },
  calHead: { flex: 1, textAlign: "center", fontSize: 11, color: colors.mutedStrong },
  calGrid: { flexDirection: "row", flexWrap: "wrap" },
  calCell: { width: "14.285%", alignItems: "center", paddingVertical: 5 },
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
});
