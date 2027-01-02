import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Switch, TextInput, View } from "react-native";

import {
  ApiClientError,
  type CourtWeatherForecast,
  type WeatherLookup,
} from "@relly/api-client";
import {
  buildInitialPollFormDefaults,
  type CourtOptionDraft,
} from "@relly/core/polls/defaults";
import { borders, colors, radii, spacing, typography } from "@relly/design-tokens";
import {
  BackButton,
  Button,
  Card,
  CheckIcon,
  PageHeader,
  RellyText,
  Screen,
  SegmentedTabs,
} from "@/components/ui";
import { CourtLocationField } from "@/components/polls/court-location-field";
import {
  PollDateTimeField,
  buildPresetLocalDateTime,
} from "@/components/polls/poll-widgets";
import { useAuth } from "@/lib/auth-context";

function getTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

/**
 * 1:1 match of `apps/web/src/app/g/[groupId]/polls/new/page.tsx` + `CreatePollForm`:
 * - Fetches `api.polls.defaults(groupId)` and prefills from `buildInitialPollFormDefaults(lastPoll)`
 * - Schedule card with session label, proposed play date/time presets, voting deadline
 * - Court options card with `Different time per court`, `CourtLocationField` autocomplete + saved courts,
 *   per-court datetime input, and live weather forecasts via `api.places.weather`
 * - Canvas-level `INVITE` section with `Everyone (N)` / `Pick players` + Select all / Clear all
 * - `Publish & notify` + `Save as draft`
 */
export default function NewPollScreen() {
  const { groupId, type } = useLocalSearchParams<{ groupId: string; type?: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { api } = useAuth();

  const defaultsQuery = useQuery({
    queryKey: ["poll-defaults", groupId],
    queryFn: () => api.polls.defaults(groupId),
    enabled: Boolean(groupId),
  });

  const defaultsData = defaultsQuery.data;
  const pollType: "vote" | "open_signup" =
    type === "open_signup" || (defaultsData && !defaultsData.canCreateVote)
      ? "open_signup"
      : "vote";

  const [initialized, setInitialized] = useState(false);
  const [title, setTitle] = useState("");
  const [playAt, setPlayAt] = useState(() => buildPresetLocalDateTime(1, 18, 30));
  const [votingDeadline, setVotingDeadline] = useState(() => buildPresetLocalDateTime(1, 12, 0));
  const [diffTimePerCourt, setDiffTimePerCourt] = useState(false);
  const [options, setOptions] = useState<CourtOptionDraft[]>([
    { courtName: "", address: null, latitude: null, longitude: null },
    { courtName: "", address: null, latitude: null, longitude: null },
  ]);
  const [audienceMode, setAudienceMode] = useState<"everyone" | "specific">("everyone");
  const [selectedAudience, setSelectedAudience] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  if (defaultsData && !initialized) {
    setInitialized(true);
    const initial = buildInitialPollFormDefaults(defaultsData.lastPoll);
    setTitle(initial.title);
    setPlayAt(initial.playAt);
    setVotingDeadline(initial.votingDeadline);
    setOptions(
      pollType === "open_signup" && initial.options.every((o) => !o.courtName)
        ? [{ courtName: "", address: null, latitude: null, longitude: null, playAt: initial.playAt }]
        : initial.options,
    );
    setSelectedAudience(defaultsData.members.map((m) => m.accountId));
  }

  const isOpenSignup = pollType === "open_signup";
  const showPerOptionTime = isOpenSignup || diffTimePerCourt;
  const minOptions = isOpenSignup ? 1 : 2;
  const groupName = defaultsData?.groupName ?? "";
  const members = defaultsData?.members ?? [];
  const savedCourts = defaultsData?.savedCourts ?? [];
  const viewerAccountId = defaultsData?.viewerAccountId ?? "";

  // Live weather lookups for options with coordinates
  const weatherLookups = useMemo<WeatherLookup[]>(() => {
    const list: WeatherLookup[] = [];
    options.forEach((opt, idx) => {
      if (opt.latitude !== null && opt.longitude !== null) {
        const raw = showPerOptionTime ? opt.playAt || playAt : playAt;
        const parsed = new Date(raw);
        if (!Number.isNaN(parsed.getTime())) {
          list.push({
            key: String(idx),
            latitude: opt.latitude,
            longitude: opt.longitude,
            playAt: parsed.toISOString(),
          });
        }
      }
    });
    return list;
  }, [options, playAt, showPerOptionTime]);

  const weatherQuery = useQuery({
    queryKey: ["new-poll-weather", weatherLookups.map((w) => `${w.key}:${w.latitude}:${w.playAt}`).join("|")],
    queryFn: () => api.places.weather(weatherLookups),
    enabled: weatherLookups.length > 0,
    staleTime: 10 * 60_000,
  });

  const forecasts: Readonly<Record<string, CourtWeatherForecast | null>> =
    weatherQuery.data?.forecasts ?? {};

  const createPoll = useMutation({
    mutationFn: async (publishImmediately: boolean) => {
      const cleaned = options
        .map((o) => ({
          courtName: o.courtName.trim(),
          address: o.address,
          latitude: o.latitude,
          longitude: o.longitude,
          rawPlayAt: o.playAt || playAt,
        }))
        .filter((o) => o.courtName.length > 0);

      if (cleaned.length < minOptions) {
        throw new Error(
          isOpenSignup ? "Add at least one court & time slot." : "Add at least two court options.",
        );
      }

      const audienceIds =
        audienceMode === "everyone"
          ? Array.from(new Set([...members.map((m) => m.accountId), viewerAccountId].filter(Boolean)))
          : Array.from(new Set([...selectedAudience, viewerAccountId].filter(Boolean)));

      const timeZone = getTimeZone();

      if (isOpenSignup) {
        const slotOptions = cleaned.map((opt) => {
          const d = new Date(opt.rawPlayAt);
          if (Number.isNaN(d.getTime())) {
            throw new Error(`Enter a valid date and time for ${opt.courtName}.`);
          }
          return {
            courtName: opt.courtName,
            address: opt.address,
            latitude: opt.latitude,
            longitude: opt.longitude,
            playAt: d.toISOString(),
          };
        });
        const res = await api.polls.create(groupId, {
          pollType: "open_signup",
          title: title.trim() || null,
          options: slotOptions,
          audienceAccountIds: audienceIds,
          publishImmediately,
          timeZone,
        });
        return res.poll;
      }

      const playDate = new Date(playAt);
      const deadlineDate = new Date(votingDeadline);
      if (Number.isNaN(playDate.getTime()) || Number.isNaN(deadlineDate.getTime())) {
        throw new Error("Enter both a valid play time and voting deadline.");
      }
      if (deadlineDate.getTime() >= playDate.getTime()) {
        throw new Error("Voting deadline must be before play starts.");
      }

      const voteOptions = cleaned.map((opt) => {
        let optPlayAt: string | undefined;
        if (diffTimePerCourt) {
          const d = new Date(opt.rawPlayAt);
          if (Number.isNaN(d.getTime())) {
            throw new Error(`Enter a valid date and time for ${opt.courtName}.`);
          }
          optPlayAt = d.toISOString();
        }
        return {
          courtName: opt.courtName,
          address: opt.address,
          latitude: opt.latitude,
          longitude: opt.longitude,
          ...(optPlayAt ? { playAt: optPlayAt } : {}),
        };
      });

      const res = await api.polls.create(groupId, {
        pollType: "vote",
        title: title.trim() || null,
        playAt: playDate.toISOString(),
        votingDeadline: deadlineDate.toISOString(),
        options: voteOptions,
        audienceAccountIds: audienceIds,
        publishImmediately,
        timeZone,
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
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : "Could not create poll.",
      );
    },
  });

  const playPresets = useMemo(
    () => [
      { label: "Tonight 6:30p", value: buildPresetLocalDateTime(0, 18, 30) },
      { label: "Tomorrow 6:30p", value: buildPresetLocalDateTime(1, 18, 30) },
      { label: "Sat 9:00a", value: buildPresetLocalDateTime(3, 9, 0) },
    ],
    [],
  );

  const allSelected = members.every(
    (m) => m.accountId === viewerAccountId || selectedAudience.includes(m.accountId),
  );
  const selectedCount = members.filter(
    (m) => m.accountId === viewerAccountId || selectedAudience.includes(m.accountId),
  ).length;

  return (
    <Screen
      scrollHeader={{
        align: "center",
        onBack: () => router.back(),
        backLabel: "Back to group",
        title: isOpenSignup ? "New Open Signup" : "New Court Poll",
      }}
    >
      <PageHeader>
        <BackButton label="Group" />
        <View style={styles.headerBlock}>
          <RellyText variant="display" style={styles.title}>
            {isOpenSignup ? "NEW OPEN SIGNUP" : "NEW COURT POLL"}
          </RellyText>
          {groupName ? (
            <RellyText variant="bold" style={styles.subtitle}>
              {groupName}
            </RellyText>
          ) : null}
        </View>
      </PageHeader>

      {defaultsQuery.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.ink} />
        </View>
      ) : (
        <>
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

            {!isOpenSignup ? (
              <>
                <PollDateTimeField
                  label={
                    diffTimePerCourt ? "DEFAULT PLAY DATE & TIME" : "PROPOSED PLAY DATE & TIME"
                  }
                  value={playAt}
                  onChange={setPlayAt}
                  presets={playPresets}
                />
                <PollDateTimeField
                  label="VOTING DEADLINE"
                  value={votingDeadline}
                  onChange={setVotingDeadline}
                />
              </>
            ) : null}
          </Card>

          {/* Card 2: Court Options */}
          <Card style={styles.card}>
            <View style={styles.optionsHeader}>
              <RellyText variant="display" style={styles.cardTitle}>
                {isOpenSignup ? "COURT & TIME SLOTS" : "COURT OPTIONS"}
              </RellyText>
              {!isOpenSignup ? (
                <View style={styles.switchRow}>
                  <RellyText variant="bold" style={styles.switchLabel}>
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
              <View key={idx} style={[styles.optionBlock, idx > 0 && styles.optionDivider]}>
                <View style={styles.optionLabelRow}>
                  <RellyText variant="extrabold" style={styles.fieldLabel}>
                    {isOpenSignup ? `SLOT ${idx + 1}` : `OPTION ${idx + 1}`}
                  </RellyText>
                  {options.length > minOptions ? (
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

                <CourtLocationField
                  value={{
                    courtName: opt.courtName,
                    address: opt.address,
                    latitude: opt.latitude,
                    longitude: opt.longitude,
                  }}
                  onChange={(loc) =>
                    setOptions((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? {
                              ...item,
                              courtName: loc.courtName,
                              address: loc.address,
                              latitude: loc.latitude,
                              longitude: loc.longitude,
                            }
                          : item,
                      ),
                    )
                  }
                  savedCourts={savedCourts}
                  forecast={forecasts[String(idx)] ?? null}
                />

                {showPerOptionTime ? (
                  <PollDateTimeField
                    value={opt.playAt || playAt}
                    onChange={(val) =>
                      setOptions((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, playAt: val } : item)),
                      )
                    }
                  />
                ) : null}
              </View>
            ))}

            {options.length < 12 ? (
              <Button
                label={isOpenSignup ? "+ Add slot" : "+ Add option"}
                variant="secondary"
                onPress={() =>
                  setOptions((prev) => [
                    ...prev,
                    {
                      courtName: "",
                      address: null,
                      latitude: null,
                      longitude: null,
                      playAt: prev.at(-1)?.playAt || playAt,
                    },
                  ])
                }
              />
            ) : null}
          </Card>

          {/* Invite Section on Canvas */}
          <View style={styles.inviteSection}>
            <RellyText variant="display" style={styles.cardTitle}>
              INVITE
            </RellyText>
            <SegmentedTabs
              value={audienceMode}
              onChange={(nextMode) => {
                setAudienceMode(nextMode);
                if (nextMode === "everyone") {
                  setSelectedAudience(members.map((m) => m.accountId));
                }
              }}
              options={[
                { value: "everyone", label: `Everyone (${members.length})` },
                { value: "specific", label: "Pick players" },
              ]}
            />

            {audienceMode === "specific" ? (
              <Card style={styles.card}>
                <View style={styles.optionLabelRow}>
                  <RellyText variant="extrabold" style={styles.fieldLabel}>
                    SELECT PLAYERS ({selectedCount}/{members.length})
                  </RellyText>
                  <Pressable
                    onPress={() =>
                      setSelectedAudience(
                        allSelected ? [viewerAccountId] : members.map((m) => m.accountId),
                      )
                    }
                  >
                    <RellyText variant="extrabold" style={styles.selectAllLink}>
                      {allSelected ? "Clear all" : "Select all"}
                    </RellyText>
                  </Pressable>
                </View>

                <View style={styles.memberList}>
                  {members.map((m) => {
                    const isSelf = m.accountId === viewerAccountId;
                    const checked = isSelf || selectedAudience.includes(m.accountId);
                    return (
                      <Pressable
                        key={m.accountId}
                        disabled={isSelf}
                        onPress={() =>
                          setSelectedAudience((prev) =>
                            prev.includes(m.accountId)
                              ? prev.filter((id) => id !== m.accountId)
                              : [...prev, m.accountId],
                          )
                        }
                      >
                        <View style={[styles.memberRow, checked && styles.memberRowChecked]}>
                          <View style={[styles.checkBox, checked && styles.checkBoxChecked]}>
                            {checked ? (
                              <CheckIcon size={13} color={colors.accent} strokeWidth={3} />
                            ) : null}
                          </View>
                          <RellyText variant="bold" style={styles.memberName}>
                            {m.name}
                            {isSelf ? " (You)" : ""}
                          </RellyText>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </Card>
            ) : null}
          </View>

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
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { paddingVertical: spacing.xxl, alignItems: "center" },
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
  alertText: { fontSize: 13, color: colors.ink, textAlign: "center" },
  card: { gap: 14, borderRadius: 20, padding: 18 },
  cardTitle: { fontSize: 20, color: colors.ink },
  fieldGroup: { gap: 6 },
  fieldLabel: { fontSize: 11, letterSpacing: 0.5, color: colors.ink },
  inputBox: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    justifyContent: "center",
  },
  input: {
    minHeight: 42,
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  optionsHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  switchLabel: { fontSize: 12, color: colors.mutedStrong },
  optionBlock: { gap: 8 },
  optionDivider: { borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: 12 },
  optionLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  removeText: { fontSize: 12, color: colors.dangerText },
  inviteSection: { gap: 10 },
  selectAllLink: { fontSize: 12, color: colors.ink, textDecorationLine: "underline" },
  memberList: { gap: 8 },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  memberRowChecked: {
    borderColor: colors.ink,
    backgroundColor: colors.accentSoft,
  },
  memberName: { flex: 1, fontSize: 14, color: colors.ink },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  checkBoxChecked: { backgroundColor: colors.ink },
  actions: { gap: 10 },
});
