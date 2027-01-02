import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Switch, TextInput, View } from "react-native";

import { ApiClientError } from "@relly/api-client";
import { borders, colors, radii, spacing, typography } from "@relly/design-tokens";
import {
  BackButton,
  Button,
  CalendarIcon,
  Card,
  PageHeader,
  PlayerAvatar,
  RellyText,
  Screen,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

function defaultTomorrowAt(hour: number, minute: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(hour, minute, 0, 0);
  return d;
}

function formatDateTime(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const yyyy = d.getFullYear();
  const h = d.getHours();
  const ampm = h >= 12 ? "PM" : "AM";
  const hr12 = String(h % 12 || 12).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${mm}/${dd}/${yyyy}, ${hr12}:${min} ${ampm}`;
}

/**
 * 1:1 match of `apps/web/src/app/g/[groupId]/polls/new/page.tsx` (`27-poll-new-vote.png`):
 * - `< Group`, `NEW COURT POLL` (or `NEW OPEN SIGNUP`) + group name subtitle
 * - Schedule card: `SESSION LABEL (OPTIONAL)`, `PROPOSED PLAY DATE & TIME`, `VOTING DEADLINE`
 * - `COURT OPTIONS` card with `Different time per court` switch, `OPTION 1` / `OPTION 2` inputs,
 *   and `+ Add option`
 * - Canvas-level `[ Everyone (N) | Pick players ]` segmented toggle
 * - Lime `Publish & notify` + white `Save as draft`
 */
export default function NewPollScreen() {
  const { groupId, type } = useLocalSearchParams<{ groupId: string; type?: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { api } = useAuth();

  const pollType: "vote" | "open_signup" = type === "open_signup" ? "open_signup" : "vote";
  const [title, setTitle] = useState("");
  const [playAt, setPlayAt] = useState(() => defaultTomorrowAt(18, 30));
  const [votingDeadline, setVotingDeadline] = useState(() => defaultTomorrowAt(12, 0));
  const [diffTimePerCourt, setDiffTimePerCourt] = useState(false);
  const [options, setOptions] = useState<string[]>(
    pollType === "open_signup" ? [""] : ["", ""],
  );
  const [audienceMode, setAudienceMode] = useState<"all_group" | "selected">("all_group");
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const groupQuery = useQuery({
    queryKey: ["group", groupId],
    queryFn: () => api.groups.get(groupId),
    enabled: Boolean(groupId),
  });

  const groupName = groupQuery.data?.group.name ?? "";
  const registeredMembers = (groupQuery.data?.roster ?? []).filter(
    (p): p is typeof p & { accountId: string } => Boolean(p.accountId),
  );
  const memberCount = registeredMembers.length;

  const createPoll = useMutation({
    mutationFn: async (publish: boolean) => {
      const cleanedOptions = options
        .map((name) => name.trim())
        .filter(Boolean)
        .map((courtName) => ({
          courtName,
          playAt: diffTimePerCourt || pollType === "open_signup" ? playAt.toISOString() : null,
        }));
      if (pollType === "vote" && cleanedOptions.length < 2) {
        throw new Error("Add at least 2 court options.");
      }
      if (pollType === "open_signup" && cleanedOptions.length < 1) {
        throw new Error("Add at least 1 court option.");
      }
      const res = await api.polls.create(groupId, {
        pollType,
        title: title.trim() || null,
        playAt: playAt.toISOString(),
        votingDeadline: pollType === "vote" ? votingDeadline.toISOString() : undefined,
        publish,
        audienceMode,
        audienceAccountIds:
          audienceMode === "selected" ? selectedAccountIds : undefined,
        options: cleanedOptions,
      });
      return res.poll;
    },
    onSuccess: (poll) => {
      void queryClient.invalidateQueries({ queryKey: ["group-polls", groupId] });
      router.replace({
        pathname: "/g/[groupId]/polls/[pollId]",
        params: { groupId, pollId: poll.id },
      });
    },
    onError: (err) => {
      setError(
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Could not create poll.",
      );
    },
  });

  function shiftDate(setter: React.Dispatch<React.SetStateAction<Date>>, hoursDelta: number) {
    setter((prev) => new Date(prev.getTime() + hoursDelta * 3600_000));
  }

  return (
    <Screen
      scrollHeader={{
        align: "center",
        onBack: () => router.back(),
        backLabel: "Back to group",
        title: pollType === "open_signup" ? "New Open Signup" : "New Court Poll",
      }}
    >
      <PageHeader>
        <BackButton label="Group" />

        <View style={styles.headerBlock}>
          <RellyText variant="display" style={styles.title}>
            {pollType === "open_signup" ? "NEW OPEN SIGNUP" : "NEW COURT POLL"}
          </RellyText>
          {groupName ? (
            <RellyText variant="body" style={styles.subtitle}>
              {groupName}
            </RellyText>
          ) : null}
        </View>
      </PageHeader>

      {error ? (
        <View style={styles.alert}>
          <RellyText variant="bold" style={styles.alertText}>
            {error}
          </RellyText>
        </View>
      ) : null}

      {/* Card 1: Schedule */}
      <Card style={styles.card}>
        <View style={styles.fieldGroup}>
          <RellyText variant="extrabold" style={styles.fieldLabel}>
            SESSION LABEL (OPTIONAL)
          </RellyText>
          <View style={styles.inputBox}>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder={groupName || "Sunday Dinkers"}
              placeholderTextColor={colors.muted}
              style={styles.input}
            />
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <RellyText variant="extrabold" style={styles.fieldLabel}>
            PROPOSED PLAY DATE & TIME
          </RellyText>
          <View style={styles.dateBox}>
            <RellyText variant="extrabold" style={styles.dateValue}>
              {formatDateTime(playAt)}
            </RellyText>
            <CalendarIcon size={18} color={colors.ink} />
          </View>
          <View style={styles.quickShiftRow}>
            <Pressable onPress={() => shiftDate(setPlayAt, -1)}>
              <View style={styles.shiftChip}>
                <RellyText variant="bold" style={styles.shiftText}>
                  −1h
                </RellyText>
              </View>
            </Pressable>
            <Pressable onPress={() => shiftDate(setPlayAt, 1)}>
              <View style={styles.shiftChip}>
                <RellyText variant="bold" style={styles.shiftText}>
                  +1h
                </RellyText>
              </View>
            </Pressable>
            <Pressable onPress={() => shiftDate(setPlayAt, 24)}>
              <View style={styles.shiftChip}>
                <RellyText variant="bold" style={styles.shiftText}>
                  +1 day
                </RellyText>
              </View>
            </Pressable>
          </View>
        </View>

        {pollType === "vote" ? (
          <View style={styles.fieldGroup}>
            <RellyText variant="extrabold" style={styles.fieldLabel}>
              VOTING DEADLINE
            </RellyText>
            <View style={styles.dateBox}>
              <RellyText variant="extrabold" style={styles.dateValue}>
                {formatDateTime(votingDeadline)}
              </RellyText>
              <CalendarIcon size={18} color={colors.ink} />
            </View>
            <View style={styles.quickShiftRow}>
              <Pressable onPress={() => shiftDate(setVotingDeadline, -1)}>
                <View style={styles.shiftChip}>
                  <RellyText variant="bold" style={styles.shiftText}>
                    −1h
                  </RellyText>
                </View>
              </Pressable>
              <Pressable onPress={() => shiftDate(setVotingDeadline, 1)}>
                <View style={styles.shiftChip}>
                  <RellyText variant="bold" style={styles.shiftText}>
                    +1h
                  </RellyText>
                </View>
              </Pressable>
              <Pressable onPress={() => shiftDate(setVotingDeadline, 24)}>
                <View style={styles.shiftChip}>
                  <RellyText variant="bold" style={styles.shiftText}>
                    +1 day
                  </RellyText>
                </View>
              </Pressable>
            </View>
          </View>
        ) : null}
      </Card>

      {/* Card 2: Court Options */}
      <Card style={styles.card}>
        <View style={styles.optionsHeader}>
          <RellyText variant="display" style={styles.cardTitle}>
            COURT OPTIONS
          </RellyText>
          {pollType === "vote" ? (
            <View style={styles.switchRow}>
              <RellyText variant="body" style={styles.switchLabel}>
                Different time per court
              </RellyText>
              <Switch
                value={diffTimePerCourt}
                onValueChange={setDiffTimePerCourt}
                trackColor={{ false: colors.divider, true: colors.ink }}
                thumbColor={diffTimePerCourt ? colors.accent : colors.white}
              />
            </View>
          ) : null}
        </View>

        {options.map((opt, idx) => (
          <View key={idx} style={styles.fieldGroup}>
            <View style={styles.optionLabelRow}>
              <RellyText variant="extrabold" style={styles.fieldLabel}>
                OPTION {idx + 1}
              </RellyText>
              {options.length > (pollType === "vote" ? 2 : 1) ? (
                <Pressable
                  onPress={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                  hitSlop={8}
                >
                  <RellyText variant="bold" style={styles.removeText}>
                    Remove
                  </RellyText>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.inputBox}>
              <TextInput
                value={opt}
                onChangeText={(val) =>
                  setOptions((prev) => prev.map((item, i) => (i === idx ? val : item)))
                }
                placeholder="Search court, park, or address..."
                placeholderTextColor={colors.muted}
                style={styles.input}
              />
            </View>
          </View>
        ))}

        <Button
          label="+ Add option"
          variant="secondary"
          onPress={() => setOptions((prev) => [...prev, ""])}
        />
      </Card>

      {/* Invite Toggle on Canvas */}
      <View style={styles.inviteBar}>
        <Pressable style={styles.flex} onPress={() => setAudienceMode("all_group")}>
          <View
            style={[styles.inviteItem, audienceMode === "all_group" && styles.inviteItemActive]}
          >
            <RellyText variant="extrabold" style={styles.inviteText}>
              Everyone ({memberCount})
            </RellyText>
          </View>
        </Pressable>
        <Pressable style={styles.flex} onPress={() => setAudienceMode("selected")}>
          <View
            style={[styles.inviteItem, audienceMode === "selected" && styles.inviteItemActive]}
          >
            <RellyText
              variant="bold"
              style={[
                styles.inviteText,
                audienceMode !== "selected" && styles.inviteTextMuted,
              ]}
            >
              Pick players
            </RellyText>
          </View>
        </Pressable>
      </View>

      {audienceMode === "selected" ? (
        <Card style={styles.card}>
          <RellyText variant="extrabold" style={styles.fieldLabel}>
            SELECT PLAYERS TO INVITE ({selectedAccountIds.length} SELECTED)
          </RellyText>
          {registeredMembers.map((m) => {
            const checked = selectedAccountIds.includes(m.accountId);
            return (
              <Pressable
                key={m.accountId}
                onPress={() =>
                  setSelectedAccountIds((prev) =>
                    prev.includes(m.accountId)
                      ? prev.filter((id) => id !== m.accountId)
                      : [...prev, m.accountId],
                  )
                }
              >
                <View style={styles.memberRow}>
                  <PlayerAvatar
                    name={m.name}
                    color={m.avatarColor}
                    avatarIcon={m.avatarIcon}
                    size={32}
                  />
                  <RellyText variant="bold" style={styles.flex}>
                    {m.name}
                  </RellyText>
                  <View style={[styles.checkBox, checked && styles.checkBoxChecked]}>
                    {checked ? (
                      <RellyText variant="extrabold" style={styles.checkGlyph}>
                        ✓
                      </RellyText>
                    ) : null}
                  </View>
                </View>
              </Pressable>
            );
          })}
        </Card>
      ) : null}

      {/* Action Buttons */}
      <View style={styles.actions}>
        <Button
          label="Publish & notify"
          size="lg"
          loading={createPoll.isPending}
          onPress={() => {
            setError(null);
            createPoll.mutate(true);
          }}
        />
        <Button
          label="Save as draft"
          variant="secondary"
          size="lg"
          loading={createPoll.isPending}
          onPress={() => {
            setError(null);
            createPoll.mutate(false);
          }}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerBlock: { gap: 2 },
  title: { fontSize: 32, lineHeight: 34, color: colors.ink },
  subtitle: { fontSize: 13, color: colors.mutedStrong },
  alert: {
    backgroundColor: colors.danger,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    padding: spacing.md,
  },
  alertText: { fontSize: 14, color: colors.ink, textAlign: "center" },
  card: { gap: 14, borderRadius: 20, padding: 18 },
  cardTitle: { fontSize: 20, color: colors.ink },
  fieldGroup: { gap: 6 },
  fieldLabel: { fontSize: 11, letterSpacing: 0.5, color: colors.ink },
  inputBox: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    justifyContent: "center",
  },
  input: {
    minHeight: 44,
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  dateBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 48,
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
  },
  dateValue: { fontSize: 15, color: colors.ink },
  quickShiftRow: { flexDirection: "row", gap: 6, marginTop: 2 },
  shiftChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.canvas,
  },
  shiftText: { fontSize: 12, color: colors.ink },
  optionsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  switchLabel: { fontSize: 12, color: colors.mutedStrong },
  optionLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  removeText: { fontSize: 12, color: colors.dangerText },
  inviteBar: {
    flexDirection: "row",
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 16,
    padding: 5,
    gap: 6,
  },
  flex: { flex: 1 },
  inviteItem: {
    minHeight: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  inviteItemActive: {
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
  },
  inviteText: { fontSize: 14, color: colors.ink },
  inviteTextMuted: { color: colors.mutedStrong },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 6,
  },
  checkBox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  checkBoxChecked: { backgroundColor: colors.accent },
  checkGlyph: { fontSize: 13, color: colors.ink },
  actions: { gap: 10 },
});
