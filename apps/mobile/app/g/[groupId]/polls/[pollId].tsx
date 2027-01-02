import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  View,
} from "react-native";

import {
  ApiClientError,
  type CourtWeatherForecast,
  type PollVoter,
  type WeatherLookup,
} from "@relly/api-client";
import { toLocalDateTimeInput } from "@relly/core/polls/defaults";
import { formatNotificationSummary } from "@relly/core/polls/format";
import { buildExternalMapUrl } from "@relly/core/polls/location";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { PollAlertsSheet } from "@/components/notifications/alert-preferences";
import {
  BackButton,
  BottomSheet,
  Button,
  CalendarIcon,
  Card,
  CheckIcon,
  MapPinIcon,
  MobileScrollStatusPill,
  PageHeader,
  PlayerAvatar,
  RellyText,
  Screen,
  ShareIcon,
  Trash2Icon,
  XIcon,
} from "@/components/ui";
import {
  CourtLocationField,
  type CourtLocationValue,
} from "@/components/polls/court-location-field";
import {
  CourtFill,
  PollDateTimeField,
  WeatherPill,
  formatPollRelativeDay,
  formatPollTime,
} from "@/components/polls/poll-widgets";
import { useAuth } from "@/lib/auth-context";
import { hardShadow } from "@/lib/hard-shadow";

const EMPTY_LOCATION: CourtLocationValue = {
  courtName: "",
  address: null,
  latitude: null,
  longitude: null,
};

function getTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

/**
 * 1:1 match of `apps/web/src/app/g/[groupId]/polls/[pollId]/page.tsx` + `CourtPollClient` + `PollHeaderCard`:
 * - `< Group` back button above the header card
 * - Header card with title + inline `Share` & `···` buttons top-right, time-first Play & Vote by lines,
 *   `0 of 8 responded`, and `Suggest new time` / Alternate times list
 * - Confirmed court lime banner with map link & weather pill
 * - Draft publish card
 * - Court options card (`Where can you play?` / `Join a court & time`) with checkboxes, map links,
 *   voter avatar stack, CourtFill, WeatherPill, bottom share bar, `Can't make it`, Save CTA, and `+ Suggest another court`
 * - Host `Finalize court` card (`Pick Final Court →`) opening confirmation sheet with editable play time & suggested time pills
 */
export default function PollDetailScreen() {
  const { groupId, pollId } = useLocalSearchParams<{ groupId: string; pollId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { api } = useAuth();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [cantMakeIt, setCantMakeIt] = useState(false);
  const [votersSheet, setVotersSheet] = useState<{
    readonly title: string;
    readonly voters: readonly PollVoter[];
  } | null>(null);
  const [confirmSheetOpen, setConfirmSheetOpen] = useState(false);
  const [confirmOptionId, setConfirmOptionId] = useState<string | null>(null);
  const [confirmPlayAt, setConfirmPlayAt] = useState("");
  const [editingConfirmTime, setEditingConfirmTime] = useState(false);
  const [optionsSheetOpen, setOptionsSheetOpen] = useState(false);
  const [alertsSheetOpen, setAlertsSheetOpen] = useState(false);

  // Suggest time inline state
  const [showSuggestTime, setShowSuggestTime] = useState(false);
  const [suggestTimeInput, setSuggestTimeInput] = useState("");

  // Suggest court inline state
  const [showSuggestCourt, setShowSuggestCourt] = useState(false);
  const [suggestLocation, setSuggestLocation] = useState<CourtLocationValue>(EMPTY_LOCATION);
  const [suggestCourtTime, setSuggestCourtTime] = useState("");

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pollQuery = useQuery({
    queryKey: ["poll", groupId, pollId],
    queryFn: () => api.polls.get(groupId, pollId),
    enabled: Boolean(groupId && pollId),
  });

  const detail = pollQuery.data;
  const poll = detail?.poll;
  const groupName = detail?.groupName ?? "";
  const inAudience = detail?.inAudience ?? false;
  const savedCourts = detail?.savedCourts ?? [];
  const currentVoter = detail?.viewer ?? null;

  // Sync saved selection only when server answer changes
  const savedAnswer = poll
    ? JSON.stringify([poll.viewerOptionIds, poll.viewerCantMakeIt])
    : null;
  const [loadedAnswer, setLoadedAnswer] = useState<string | null>(null);
  if (poll && savedAnswer !== loadedAnswer) {
    setLoadedAnswer(savedAnswer);
    setSelectedIds([...poll.viewerOptionIds]);
    setCantMakeIt(poll.viewerCantMakeIt);
    const leader = [...poll.options].sort((a, b) => b.voteCount - a.voteCount)[0];
    if (leader && !confirmOptionId) setConfirmOptionId(leader.id);
  }

  // Fetch weather for options that have coordinates
  const weatherLookups = useMemo<WeatherLookup[]>(() => {
    if (!poll) return [];
    const list: WeatherLookup[] = [];
    for (const opt of poll.options) {
      if (opt.latitude !== null && opt.longitude !== null) {
        list.push({
          key: opt.id,
          latitude: opt.latitude,
          longitude: opt.longitude,
          playAt: opt.playAt ?? poll.playAt,
        });
      }
    }
    return list;
  }, [poll]);

  const weatherQuery = useQuery({
    queryKey: ["poll-weather", pollId, weatherLookups.map((w) => `${w.key}:${w.playAt}`).join("|")],
    queryFn: () => api.places.weather(weatherLookups),
    enabled: weatherLookups.length > 0,
    staleTime: 10 * 60_000,
  });

  const forecasts: Readonly<Record<string, CourtWeatherForecast | null>> =
    weatherQuery.data?.forecasts ?? {};

  function invalidatePoll() {
    void queryClient.invalidateQueries({ queryKey: ["poll", groupId, pollId] });
    void queryClient.invalidateQueries({ queryKey: ["group-polls", groupId] });
  }

  const voteMutation = useMutation({
    mutationFn: (input: { selectedOptionIds: readonly string[]; cantMakeIt: boolean }) =>
      api.polls.vote(groupId, pollId, input),
    onSuccess: () => {
      setError(null);
      invalidatePoll();
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Could not save vote.");
    },
  });

  const publishMutation = useMutation({
    mutationFn: () => api.polls.publish(groupId, pollId, getTimeZone()),
    onSuccess: (res) => {
      setError(null);
      setFeedback(`Poll is live.${formatNotificationSummary(res.notification)}`);
      invalidatePoll();
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Could not publish poll.");
    },
  });

  const confirmMutation = useMutation({
    mutationFn: () => {
      if (!confirmOptionId) throw new Error("Pick a court before confirming.");
      const parsedPlayAt =
        editingConfirmTime && confirmPlayAt ? new Date(confirmPlayAt) : null;
      if (editingConfirmTime && (!parsedPlayAt || Number.isNaN(parsedPlayAt.getTime()))) {
        throw new Error("Enter a valid play date and time.");
      }
      return api.polls.confirm(groupId, pollId, {
        confirmedOptionId: confirmOptionId,
        notify: true,
        timeZone: getTimeZone(),
        ...(parsedPlayAt ? { playAt: parsedPlayAt.toISOString() } : {}),
      });
    },
    onSuccess: (res) => {
      setConfirmSheetOpen(false);
      setEditingConfirmTime(false);
      setError(null);
      setFeedback(`Venue confirmed.${formatNotificationSummary(res.notification)}`);
      invalidatePoll();
    },
    onError: (err) => {
      setError(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : "Could not confirm venue.",
      );
    },
  });

  const addOptionMutation = useMutation({
    mutationFn: () => {
      const courtName = suggestLocation.courtName.trim();
      if (!courtName) throw new Error("Enter a court name to add.");
      let slotIso: string | undefined;
      if (poll?.pollType === "open_signup") {
        const parsed = new Date(suggestCourtTime);
        if (Number.isNaN(parsed.getTime())) throw new Error("Enter a valid date and time.");
        slotIso = parsed.toISOString();
      }
      return api.polls.addOption(groupId, pollId, {
        courtName,
        address: suggestLocation.address,
        latitude: suggestLocation.latitude,
        longitude: suggestLocation.longitude,
        ...(slotIso ? { playAt: slotIso } : {}),
      });
    },
    onSuccess: () => {
      setSuggestLocation(EMPTY_LOCATION);
      setShowSuggestCourt(false);
      setError(null);
      invalidatePoll();
    },
    onError: (err) => {
      setError(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : "Could not add court.",
      );
    },
  });

  const suggestTimeMutation = useMutation({
    mutationFn: () => {
      const parsed = new Date(suggestTimeInput);
      if (Number.isNaN(parsed.getTime())) throw new Error("Enter a valid date and time.");
      return api.polls.suggestTime(groupId, pollId, {
        playAt: parsed.toISOString(),
        timeZone: getTimeZone(),
      });
    },
    onSuccess: () => {
      setShowSuggestTime(false);
      setError(null);
      invalidatePoll();
    },
    onError: (err) => {
      setError(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : "Could not suggest a new time.",
      );
    },
  });

  const toggleTimeVoteMutation = useMutation({
    mutationFn: (suggestionId: string) => api.polls.toggleTimeVote(groupId, pollId, suggestionId),
    onSuccess: () => invalidatePoll(),
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Could not update time vote.");
    },
  });

  const removeTimeMutation = useMutation({
    mutationFn: (suggestionId: string) => api.polls.removeTime(groupId, pollId, suggestionId),
    onSuccess: () => invalidatePoll(),
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Could not remove suggested time.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => api.polls.delete(groupId, pollId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["group-polls", groupId] });
      router.back();
    },
  });

  const isOpenSignup = poll?.pollType === "open_signup";
  const confirmedOption = poll?.confirmedOptionId
    ? (poll.options.find((o) => o.id === poll.confirmedOptionId) ?? null)
    : null;
  const maxVotes = (poll?.options ?? []).reduce((m, o) => Math.max(m, o.voteCount), 0);
  const leadingOption =
    maxVotes > 0 ? (poll?.options.find((o) => o.voteCount === maxVotes) ?? null) : null;

  const hasUnsavedChanges = useMemo(() => {
    if (!poll) return false;
    if (!poll.viewerHasResponded) return true;
    if (cantMakeIt !== poll.viewerCantMakeIt) return true;
    if (cantMakeIt) return false;
    const savedSet = new Set(poll.viewerOptionIds);
    if (savedSet.size !== selectedIds.length) return true;
    return selectedIds.some((id) => !savedSet.has(id));
  }, [poll, cantMakeIt, selectedIds]);

  function getProjectedVoters(saved: readonly PollVoter[], isSelected: boolean): readonly PollVoter[] {
    if (!poll?.votingOpen || !currentVoter) return saved;
    const others = saved.filter((v) => v.accountId !== currentVoter.accountId);
    return isSelected ? [currentVoter, ...others] : others;
  }

  function toggleOption(optionId: string) {
    if (!poll?.votingOpen || !inAudience) return;
    setCantMakeIt(false);
    setSelectedIds((prev) =>
      prev.includes(optionId) ? prev.filter((id) => id !== optionId) : [...prev, optionId],
    );
  }

  const preferAppleMaps = Platform.OS === "ios";
  const availableSavedCourts = savedCourts.filter(
    (c) =>
      !(poll?.options ?? []).some(
        (opt) => opt.courtName.trim().toLowerCase() === c.courtName.trim().toLowerCase(),
      ),
  );

  function handleOpenConfirmSheet() {
    if (!poll) return;
    setError(null);
    setConfirmOptionId(leadingOption?.id ?? poll.options[0]?.id ?? null);
    setConfirmPlayAt(toLocalDateTimeInput(poll.playAt));
    setEditingConfirmTime(false);
    setConfirmSheetOpen(true);
  }

  const projectedCantMakeItVoters = poll
    ? getProjectedVoters(poll.cantMakeItVoters, cantMakeIt)
    : [];

  return (
    <Screen
      scrollHeader={
        poll
          ? {
              align: "center",
              onBack: () => router.back(),
              backLabel: "Back to group",
              title: poll.title || groupName || (isOpenSignup ? "Open Signup" : "Court Poll"),
              rightSlot: (
                <MobileScrollStatusPill
                  label={
                    poll.status === "confirmed" ? "Confirmed" : poll.votingOpen ? "Open" : "Closed"
                  }
                  tone={
                    poll.status === "confirmed" ? "confirmed" : poll.votingOpen ? "live" : "neutral"
                  }
                />
              ),
            }
          : undefined
      }
    >
      <PageHeader style={styles.topBar}>
        <BackButton label="Group" />
      </PageHeader>

      {pollQuery.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.ink} />
        </View>
      ) : null}

      {error ? (
        <View style={styles.alert}>
          <RellyText variant="bold" style={styles.alertText}>
            {error}
          </RellyText>
        </View>
      ) : null}

      {feedback ? (
        <View style={styles.feedbackBanner}>
          <RellyText variant="bold" style={styles.feedbackText}>
            {feedback}
          </RellyText>
        </View>
      ) : null}

      {poll ? (
        <>
          {/* Header Card (matches PollHeaderCard: title + Share & ··· inside header card top-right) */}
          <Card style={styles.headerCard}>
            <View style={styles.headerTitleRow}>
              <RellyText variant="display" style={styles.title}>
                {(poll.title || groupName || (isOpenSignup ? "Open Signup" : "Court Poll")).toUpperCase()}
              </RellyText>
              <View style={styles.headerBtns}>
                {poll.status !== "draft" ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Share poll"
                    onPress={() =>
                      void Share.share({
                        message: `Vote on courts in Relly: https://relly.app/g/${groupId}/polls/${pollId}`,
                      })
                    }
                  >
                    {({ pressed }) => (
                      <View
                        style={[
                          styles.sharePillBtn,
                          {
                            boxShadow: pressed ? hardShadow(1) : hardShadow(2),
                            transform: pressed
                              ? [{ translateX: 1 }, { translateY: 1 }]
                              : [{ translateX: 0 }, { translateY: 0 }],
                          },
                        ]}
                      >
                        <ShareIcon size={14} color={colors.ink} />
                        <RellyText variant="extrabold" style={styles.shareBtnText}>
                          Share
                        </RellyText>
                      </View>
                    )}
                  </Pressable>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Poll options"
                  onPress={() => setOptionsSheetOpen(true)}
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
              </View>
            </View>

            <View style={styles.scheduleBlock}>
              <View style={styles.scheduleLine}>
                <RellyText variant="extrabold" style={styles.scheduleTag}>
                  {isOpenSignup ? "STARTS" : "PLAY"}
                </RellyText>
                <RellyText variant="extrabold" style={styles.scheduleTime}>
                  {formatPollTime(poll.playAt)}
                </RellyText>
                <RellyText variant="bold" style={styles.scheduleDay}>
                  ({formatPollRelativeDay(poll.playAt)})
                </RellyText>
              </View>

              {isOpenSignup ? (
                <RellyText variant="bold" style={styles.meta}>
                  Open signup · {poll.options.length}{" "}
                  {poll.options.length === 1 ? "slot" : "slots"} · {poll.totalResponded} of{" "}
                  {poll.audienceCount} responded
                </RellyText>
              ) : (
                <>
                  <View style={styles.scheduleLine}>
                    <RellyText variant="extrabold" style={styles.scheduleTag}>
                      {poll.votingOpen ? "VOTE BY" : "VOTING CLOSED"}
                    </RellyText>
                    <RellyText variant="extrabold" style={styles.deadlineTime}>
                      {formatPollTime(poll.votingDeadline)}
                    </RellyText>
                    <RellyText variant="bold" style={styles.scheduleDay}>
                      ({formatPollRelativeDay(poll.votingDeadline)})
                    </RellyText>
                  </View>
                  <RellyText variant="bold" style={styles.meta}>
                    {poll.totalResponded} of {poll.audienceCount} responded
                  </RellyText>
                </>
              )}
            </View>

            {/* Alternate Times Section */}
            {poll.timeSuggestions.length > 0 || showSuggestTime ? (
              <View style={styles.altTimesWrap}>
                {poll.timeSuggestions.length > 0 ? (
                  <>
                    <View style={styles.altHeaderRow}>
                      <RellyText variant="extrabold" style={styles.scheduleTag}>
                        ALTERNATE TIMES
                      </RellyText>
                      {poll.status !== "draft" &&
                      poll.votingOpen &&
                      (inAudience || poll.canConfirm) &&
                      !showSuggestTime ? (
                        <Pressable
                          onPress={() => {
                            const base = new Date(poll.playAt);
                            const nextHour = new Date(base.getTime() + 3600_000);
                            setSuggestTimeInput(toLocalDateTimeInput(nextHour));
                            setShowSuggestTime(true);
                          }}
                        >
                          <RellyText variant="extrabold" style={styles.addTimeLink}>
                            + Suggest time
                          </RellyText>
                        </Pressable>
                      ) : null}
                    </View>

                    {poll.timeSuggestions.map((ts) => (
                      <View key={ts.id} style={styles.altTimeRow}>
                        <View style={styles.flex}>
                          <RellyText variant="extrabold" style={styles.altTimeVal}>
                            {formatPollTime(ts.proposedPlayAt)}{" "}
                            <RellyText variant="bold" style={styles.scheduleDay}>
                              ({formatPollRelativeDay(ts.proposedPlayAt)})
                            </RellyText>
                          </RellyText>
                          <RellyText variant="body" style={styles.smallMeta}>
                            Suggested by {ts.suggestedByName}
                          </RellyText>
                        </View>
                        <View style={styles.altTimeActions}>
                          <Pressable
                            disabled={!poll.votingOpen || toggleTimeVoteMutation.isPending}
                            onPress={() => toggleTimeVoteMutation.mutate(ts.id)}
                          >
                            {({ pressed }) => (
                              <View
                                style={[
                                  styles.timeVotePill,
                                  ts.votedByMe && styles.timeVotePillActive,
                                  {
                                    boxShadow: pressed ? hardShadow(1) : hardShadow(2),
                                    transform: pressed
                                      ? [{ translateX: 1 }, { translateY: 1 }]
                                      : [{ translateX: 0 }, { translateY: 0 }],
                                  },
                                ]}
                              >
                                <RellyText variant="mono" style={styles.timeVoteText}>
                                  {ts.voteCount} {ts.voteCount === 1 ? "VOTE" : "VOTES"}
                                </RellyText>
                              </View>
                            )}
                          </Pressable>
                          {poll.votingOpen && ts.suggestedByMe ? (
                            <Pressable
                              onPress={() => removeTimeMutation.mutate(ts.id)}
                              hitSlop={8}
                              accessibilityRole="button"
                              accessibilityLabel="Remove suggested time"
                            >
                              <XIcon size={15} color={colors.mutedStrong} />
                            </Pressable>
                          ) : null}
                        </View>
                      </View>
                    ))}
                  </>
                ) : null}

                {showSuggestTime ? (
                  <View style={styles.inlineFormCard}>
                    <PollDateTimeField
                      label="SUGGESTED PLAY DATE & TIME"
                      value={suggestTimeInput}
                      onChange={setSuggestTimeInput}
                    />
                    <View style={styles.inlineFormBtns}>
                      <Button
                        label="Cancel"
                        variant="ghost"
                        size="sm"
                        onPress={() => setShowSuggestTime(false)}
                      />
                      <Button
                        label={suggestTimeMutation.isPending ? "Adding..." : "Add time"}
                        variant="dark"
                        size="sm"
                        loading={suggestTimeMutation.isPending}
                        onPress={() => suggestTimeMutation.mutate()}
                      />
                    </View>
                  </View>
                ) : null}
              </View>
            ) : poll.status !== "draft" && poll.votingOpen && (inAudience || poll.canConfirm) ? (
              <Button
                label="Suggest new time"
                variant="secondary"
                leftIcon={<CalendarIcon size={15} color={colors.ink} />}
                onPress={() => {
                  const base = new Date(poll.playAt);
                  const nextHour = new Date(base.getTime() + 3600_000);
                  setSuggestTimeInput(toLocalDateTimeInput(nextHour));
                  setShowSuggestTime(true);
                }}
              />
            ) : null}
          </Card>

          {/* Confirmed Court Lime Banner */}
          {confirmedOption ? (
            <View style={styles.confirmedBanner}>
              <RellyText variant="display" style={styles.confirmedTitle}>
                CONFIRMED COURT: {confirmedOption.courtName.toUpperCase()}
              </RellyText>
              {confirmedOption.address ? (
                <RellyText variant="bold" style={styles.confirmedAddr}>
                  {confirmedOption.address}
                </RellyText>
              ) : null}
              <RellyText variant="bold" style={styles.confirmedTime}>
                Play time: {formatPollTime(poll.playAt)} ({formatPollRelativeDay(poll.playAt)})
              </RellyText>
              {forecasts[confirmedOption.id] ? (
                <WeatherPill forecast={forecasts[confirmedOption.id]!} />
              ) : null}
              {(() => {
                const mapHref = buildExternalMapUrl({
                  courtName: confirmedOption.courtName,
                  address: confirmedOption.address,
                  latitude: confirmedOption.latitude,
                  longitude: confirmedOption.longitude,
                  mapUrl: confirmedOption.mapUrl,
                  preferAppleMaps,
                });
                return mapHref ? (
                  <View style={styles.confirmedMapWrap}>
                    <Button
                      label="Open court map →"
                      variant="secondary"
                      size="sm"
                      leftIcon={<MapPinIcon size={14} color={colors.ink} />}
                      onPress={() => void Linking.openURL(mapHref)}
                    />
                  </View>
                ) : null;
              })()}
            </View>
          ) : null}

          {/* Draft Poll Banner */}
          {poll.status === "draft" && (poll.canConfirm || poll.canDelete) ? (
            <View style={styles.draftBanner}>
              <RellyText variant="display" style={styles.sectionTitle}>
                DRAFT POLL
              </RellyText>
              <RellyText variant="bold" style={styles.draftCopy}>
                Players cannot see or vote on this poll until you publish it.
              </RellyText>
              <Button
                label={publishMutation.isPending ? "Publishing…" : "Publish & notify"}
                loading={publishMutation.isPending}
                onPress={() => publishMutation.mutate()}
              />
            </View>
          ) : null}

          {/* Voting Card */}
          {poll.status !== "draft" && (inAudience || (poll.votingOpen && poll.canConfirm)) ? (
            <Card style={styles.headerCard}>
              {inAudience ? (
                <View style={styles.votingStack}>
                  <View style={styles.votingHeadingBlock}>
                    <RellyText variant="display" style={styles.sectionTitle}>
                      {isOpenSignup
                        ? poll.votingOpen
                          ? "JOIN A COURT & TIME"
                          : "SIGNUP CLOSED"
                        : poll.votingOpen
                          ? "WHERE CAN YOU PLAY?"
                          : "VOTING CLOSED"}
                    </RellyText>
                    {!poll.votingOpen ? (
                      <RellyText variant="bold" style={styles.meta}>
                        {isOpenSignup
                          ? "All listed play times have passed."
                          : confirmedOption
                            ? "The host has confirmed the venue."
                            : "Voting is closed."}
                      </RellyText>
                    ) : null}
                  </View>

                  <View style={styles.optionList}>
                    {poll.options.map((opt) => {
                      const checked = !cantMakeIt && selectedIds.includes(opt.id);
                      const isConfirmed = poll.confirmedOptionId === opt.id;
                      const projectedVoters = getProjectedVoters(opt.voters, checked);
                      const projectedCount = projectedVoters.length;
                      const hasDraft = cantMakeIt || selectedIds.length > 0;
                      const projectedTotal = poll.votingOpen
                        ? Math.max(
                            0,
                            poll.totalResponded +
                              (hasDraft ? 1 : 0) -
                              (poll.viewerHasResponded ? 1 : 0),
                          )
                        : poll.totalResponded;
                      const barPct =
                        projectedTotal > 0
                          ? Math.min(100, Math.round((projectedCount / projectedTotal) * 100))
                          : 0;
                      const mapHref = buildExternalMapUrl({
                        courtName: opt.courtName,
                        address: opt.address,
                        latitude: opt.latitude,
                        longitude: opt.longitude,
                        mapUrl: opt.mapUrl,
                        preferAppleMaps,
                      });
                      const forecast = forecasts[opt.id] ?? null;

                      return (
                        <Pressable
                          key={opt.id}
                          disabled={!poll.votingOpen}
                          onPress={() => toggleOption(opt.id)}
                        >
                          <View
                            style={[
                              styles.optionCard,
                              (checked || isConfirmed) && styles.optionCardSelected,
                            ]}
                          >
                            <View style={styles.optionTopRow}>
                              <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                                {checked ? (
                                  <CheckIcon size={14} color={colors.accent} strokeWidth={3} />
                                ) : null}
                              </View>
                              <View style={styles.flex}>
                                <RellyText variant="display" style={styles.optionName}>
                                  {opt.courtName.toUpperCase()}
                                </RellyText>
                                {isOpenSignup || opt.playAt ? (
                                  <RellyText variant="extrabold" style={styles.optTime}>
                                    {formatPollTime(opt.playAt ?? poll.playAt)}{" "}
                                    <RellyText variant="bold" style={styles.smallMeta}>
                                      ({formatPollRelativeDay(opt.playAt ?? poll.playAt)})
                                    </RellyText>
                                  </RellyText>
                                ) : null}
                                {opt.address ? (
                                  <RellyText variant="body" style={styles.meta}>
                                    {opt.address}
                                  </RellyText>
                                ) : null}
                              </View>
                              <RellyText variant="mono" style={styles.countNum}>
                                {projectedCount}
                              </RellyText>
                            </View>

                            {mapHref || projectedVoters.length > 0 ? (
                              <View style={styles.optRow2}>
                                {mapHref ? (
                                  <Pressable
                                    onPress={(e) => {
                                      e.stopPropagation();
                                      void Linking.openURL(mapHref);
                                    }}
                                    hitSlop={6}
                                    style={styles.mapLink}
                                  >
                                    <MapPinIcon size={13} color={colors.mutedStrong} />
                                    <RellyText variant="extrabold" style={styles.mapLinkText}>
                                      MAP
                                    </RellyText>
                                  </Pressable>
                                ) : (
                                  <View />
                                )}

                                {projectedVoters.length > 0 ? (
                                  <Pressable
                                    onPress={(e) => {
                                      e.stopPropagation();
                                      setVotersSheet({
                                        title: opt.courtName,
                                        voters: projectedVoters,
                                      });
                                    }}
                                    style={styles.avatarRow}
                                  >
                                    {projectedVoters.slice(0, 3).map((v, vIdx) => (
                                      <View
                                        key={v.accountId}
                                        style={vIdx > 0 ? styles.avatarOverlap : undefined}
                                      >
                                        <PlayerAvatar
                                          name={v.name}
                                          color={v.avatarColor}
                                          avatarIcon={v.avatarIcon}
                                          size={22}
                                        />
                                      </View>
                                    ))}
                                    {projectedVoters.length > 3 ? (
                                      <View style={[styles.avatarOverflowPill, styles.avatarOverlap]}>
                                        <RellyText variant="mono" style={styles.avatarOverflowText}>
                                          +{projectedVoters.length - 3}
                                        </RellyText>
                                      </View>
                                    ) : null}
                                  </Pressable>
                                ) : null}
                              </View>
                            ) : null}

                            {projectedCount > 0 ? (
                              <View style={styles.indentedBlock}>
                                <CourtFill count={projectedCount} />
                              </View>
                            ) : null}

                            {forecast ? (
                              <View style={styles.indentedBlock}>
                                <WeatherPill forecast={forecast} />
                              </View>
                            ) : null}

                            <View style={styles.bottomShareTrack}>
                              {barPct > 0 ? (
                                <View style={[styles.bottomShareFill, { width: `${barPct}%` }]} />
                              ) : null}
                            </View>
                          </View>
                        </Pressable>
                      );
                    })}

                    {/* Can't make it */}
                    <Pressable
                      disabled={!poll.votingOpen}
                      onPress={() => {
                        setCantMakeIt((prev) => {
                          const next = !prev;
                          if (next) setSelectedIds([]);
                          return next;
                        });
                      }}
                    >
                      <View style={[styles.cantCard, cantMakeIt && styles.cantCardSelected]}>
                        <View style={styles.optionTopRow}>
                          <View style={[styles.checkbox, cantMakeIt && styles.checkboxChecked]}>
                            {cantMakeIt ? (
                              <CheckIcon size={14} color={colors.accent} strokeWidth={3} />
                            ) : null}
                          </View>
                          <RellyText variant="extrabold" style={styles.cantText}>
                            Can&apos;t make it
                          </RellyText>
                          {projectedCantMakeItVoters.length > 0 ? (
                            <Pressable
                              onPress={(e) => {
                                e.stopPropagation();
                                setVotersSheet({
                                  title: "Can't make it",
                                  voters: projectedCantMakeItVoters,
                                });
                              }}
                              style={styles.avatarRow}
                            >
                              {projectedCantMakeItVoters.slice(0, 3).map((v) => (
                                <PlayerAvatar
                                  key={v.accountId}
                                  name={v.name}
                                  color={v.avatarColor}
                                  avatarIcon={v.avatarIcon}
                                  size={22}
                                />
                              ))}
                            </Pressable>
                          ) : null}
                          <RellyText variant="mono" style={styles.countNum}>
                            {projectedCantMakeItVoters.length}
                          </RellyText>
                        </View>
                      </View>
                    </Pressable>
                  </View>

                  {poll.votingOpen ? (
                    (() => {
                      const savedUpToDate = poll.viewerHasResponded && !hasUnsavedChanges;
                      const label = voteMutation.isPending
                        ? "Saving…"
                        : savedUpToDate
                          ? isOpenSignup
                            ? "✓ Signed up"
                            : "✓ Response saved"
                          : isOpenSignup
                            ? poll.viewerHasResponded
                              ? "Update signup"
                              : "Save signup"
                            : poll.viewerHasResponded
                              ? "Update response"
                              : "Save response";
                      return (
                        <Button
                          label={label}
                          variant={savedUpToDate ? "secondary" : "primary"}
                          size="lg"
                          loading={voteMutation.isPending}
                          disabled={savedUpToDate}
                          onPress={() => {
                            if (!cantMakeIt && selectedIds.length === 0) {
                              setError("Select every court you can make or choose Can't make it.");
                              return;
                            }
                            voteMutation.mutate({
                              selectedOptionIds: cantMakeIt ? [] : selectedIds,
                              cantMakeIt,
                            });
                          }}
                        />
                      );
                    })()
                  ) : null}
                </View>
              ) : null}

              {/* Suggest another court */}
              {poll.votingOpen && (inAudience || poll.canConfirm) && poll.options.length < 12 ? (
                <View style={styles.suggestSection}>
                  {!showSuggestCourt ? (
                    <Pressable
                      onPress={() => {
                        setSuggestCourtTime(toLocalDateTimeInput(poll.playAt));
                        setShowSuggestCourt(true);
                      }}
                      accessibilityRole="button"
                    >
                      <View style={styles.dashedBtn}>
                        <RellyText variant="bold" style={styles.dashedBtnText}>
                          {isOpenSignup ? "+ Add a court & time" : "+ Suggest another court"}
                        </RellyText>
                      </View>
                    </Pressable>
                  ) : (
                    <View style={styles.suggestForm}>
                      <View style={styles.altHeaderRow}>
                        <RellyText variant="display" style={styles.suggestHeading}>
                          {isOpenSignup ? "ADD A COURT & TIME" : "SUGGEST A COURT"}
                        </RellyText>
                        <Pressable onPress={() => setShowSuggestCourt(false)}>
                          <RellyText variant="bold" style={styles.meta}>
                            Cancel
                          </RellyText>
                        </Pressable>
                      </View>

                      {availableSavedCourts.length > 0 ? (
                        <View style={styles.savedChipsWrap}>
                          {availableSavedCourts.map((court) => (
                            <Pressable
                              key={court.courtName}
                              onPress={() =>
                                setSuggestLocation({
                                  courtName: court.courtName,
                                  address: court.address,
                                  latitude: court.latitude,
                                  longitude: court.longitude,
                                })
                              }
                            >
                              <View style={styles.savedChip}>
                                <RellyText variant="bold" style={styles.savedChipText}>
                                  + {court.courtName}
                                </RellyText>
                              </View>
                            </Pressable>
                          ))}
                        </View>
                      ) : null}

                      <CourtLocationField
                        value={suggestLocation}
                        onChange={setSuggestLocation}
                        savedCourts={savedCourts}
                      />

                      {isOpenSignup ? (
                        <PollDateTimeField
                          label="SLOT DATE & TIME"
                          value={suggestCourtTime}
                          onChange={setSuggestCourtTime}
                        />
                      ) : null}

                      <View style={styles.inlineFormBtns}>
                        <Button
                          label="Cancel"
                          variant="ghost"
                          size="sm"
                          onPress={() => setShowSuggestCourt(false)}
                        />
                        <Button
                          label={
                            addOptionMutation.isPending
                              ? "Adding..."
                              : isOpenSignup
                                ? "Add slot"
                                : "Add court"
                          }
                          variant="dark"
                          size="sm"
                          loading={addOptionMutation.isPending}
                          onPress={() => addOptionMutation.mutate()}
                        />
                      </View>
                    </View>
                  )}
                </View>
              ) : null}
            </Card>
          ) : null}

          {/* Host Finalize Court Card */}
          {!isOpenSignup && poll.canConfirm && poll.status === "published" ? (
            <View style={styles.finalizeCard}>
              <View style={styles.flex}>
                <RellyText variant="display" style={styles.finalizeTitle}>
                  FINALIZE COURT
                </RellyText>
                <RellyText variant="bold" style={styles.meta}>
                  {leadingOption
                    ? `Leading: ${leadingOption.courtName} (${leadingOption.voteCount} ${leadingOption.voteCount === 1 ? "vote" : "votes"})`
                    : "Ready to lock in a court and notify the group?"}
                </RellyText>
              </View>
              <Button
                label="Pick Final Court →"
                variant="dark"
                onPress={handleOpenConfirmSheet}
              />
            </View>
          ) : null}
        </>
      ) : null}

      {/* Voters List BottomSheet */}
      <BottomSheet
        visible={votersSheet !== null}
        onClose={() => setVotersSheet(null)}
        title={(votersSheet?.title ?? "Voters").toUpperCase()}
      >
        {(votersSheet?.voters ?? []).map((v) => (
          <View key={v.accountId} style={styles.voterRow}>
            <PlayerAvatar
              name={v.name}
              color={v.avatarColor}
              avatarIcon={v.avatarIcon}
              size={34}
            />
            <RellyText variant="extrabold" style={styles.cantText}>
              {v.name}
            </RellyText>
          </View>
        ))}
      </BottomSheet>

      {/* Pick Final Court BottomSheet */}
      <BottomSheet
        visible={confirmSheetOpen}
        onClose={() => setConfirmSheetOpen(false)}
        title="PICK FINAL COURT"
        footer={
          <View style={styles.confirmFooter}>
            <Button
              label={
                confirmMutation.isPending
                  ? "Confirming..."
                  : (() => {
                      const chosen = poll?.options.find((o) => o.id === confirmOptionId);
                      return chosen ? `Confirm ${chosen.courtName} & Notify` : "Confirm & Notify";
                    })()
              }
              variant="dark"
              size="lg"
              loading={confirmMutation.isPending}
              disabled={!confirmOptionId}
              onPress={() => confirmMutation.mutate()}
            />
            <RellyText variant="bold" style={styles.confirmHint}>
              Closes voting and alerts the group.
            </RellyText>
          </View>
        }
      >
        <View style={styles.optionList}>
          {(poll?.options ?? []).map((opt) => {
            const isLeader = maxVotes > 0 && opt.voteCount === maxVotes;
            const selected = confirmOptionId === opt.id;
            return (
              <Pressable key={opt.id} onPress={() => setConfirmOptionId(opt.id)}>
                <View style={[styles.confirmRow, selected && styles.confirmRowSelected]}>
                  <View style={[styles.radioDot, selected && styles.radioDotSelected]} />
                  <View style={styles.flex}>
                    <View style={styles.confirmNameRow}>
                      <RellyText variant="extrabold" style={styles.cantText} numberOfLines={1}>
                        {opt.courtName}
                      </RellyText>
                      {isLeader ? (
                        <View style={styles.leaderPill}>
                          <RellyText variant="extrabold" style={styles.leaderText}>
                            MOST VOTES
                          </RellyText>
                        </View>
                      ) : null}
                    </View>
                  </View>
                  <RellyText variant="mono" style={styles.meta}>
                    {opt.voteCount} {opt.voteCount === 1 ? "vote" : "votes"}
                  </RellyText>
                </View>
              </Pressable>
            );
          })}
        </View>

        {poll ? (
          <View style={styles.confirmTimeCard}>
            <View style={styles.altHeaderRow}>
              <RellyText variant="bold" style={styles.meta}>
                PLAY TIME:{" "}
                <RellyText variant="extrabold" style={styles.cantText}>
                  {formatPollTime(editingConfirmTime && confirmPlayAt ? confirmPlayAt : poll.playAt)}
                </RellyText>
              </RellyText>
              <Pressable
                onPress={() => {
                  if (editingConfirmTime) {
                    setConfirmPlayAt(toLocalDateTimeInput(poll.playAt));
                    setEditingConfirmTime(false);
                  } else {
                    setEditingConfirmTime(true);
                  }
                }}
              >
                <RellyText variant="extrabold" style={styles.addTimeLink}>
                  {editingConfirmTime ? "Keep original" : "Change time"}
                </RellyText>
              </Pressable>
            </View>

            {poll.timeSuggestions.length > 0 ? (
              <View style={styles.savedChipsWrap}>
                {poll.timeSuggestions.map((ts) => (
                  <Pressable
                    key={ts.id}
                    onPress={() => {
                      setConfirmPlayAt(toLocalDateTimeInput(ts.proposedPlayAt));
                      setEditingConfirmTime(true);
                    }}
                  >
                    <View style={styles.savedChip}>
                      <RellyText variant="bold" style={styles.savedChipText}>
                        {formatPollTime(ts.proposedPlayAt)} ({ts.voteCount})
                      </RellyText>
                    </View>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {editingConfirmTime ? (
              <PollDateTimeField value={confirmPlayAt} onChange={setConfirmPlayAt} />
            ) : null}
          </View>
        ) : null}
      </BottomSheet>

      {/* `···` Poll Options BottomSheet */}
      <BottomSheet
        visible={optionsSheetOpen}
        onClose={() => setOptionsSheetOpen(false)}
        title="POLL OPTIONS"
      >
        <Button
          label="Share Poll Link"
          variant="secondary"
          onPress={() => {
            setOptionsSheetOpen(false);
            void Share.share({
              message: `Vote on courts in Relly: https://relly.app/g/${groupId}/polls/${pollId}`,
            });
          }}
        />
        <Button
          label="Poll Notifications"
          variant="secondary"
          onPress={() => {
            setOptionsSheetOpen(false);
            setAlertsSheetOpen(true);
          }}
        />
        {poll?.canDelete ? (
          <Button
            label="Delete Poll"
            variant="danger"
            leftIcon={<Trash2Icon size={15} color={colors.ink} />}
            loading={deleteMutation.isPending}
            onPress={() => {
              setOptionsSheetOpen(false);
              Alert.alert("Delete Poll?", "This permanently removes this poll.", [
                { text: "Cancel", style: "cancel" },
                { text: "Delete", style: "destructive", onPress: () => deleteMutation.mutate() },
              ]);
            }}
          />
        ) : null}
      </BottomSheet>
      <PollAlertsSheet
        visible={alertsSheetOpen}
        onClose={() => setAlertsSheetOpen(false)}
        groupId={groupId}
        pollId={pollId}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  center: { paddingVertical: spacing.xxl, alignItems: "center" },
  flex: { flex: 1 },
  alert: {
    backgroundColor: colors.danger,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    padding: spacing.md,
  },
  alertText: { fontSize: 13, color: colors.ink, textAlign: "center" },
  feedbackBanner: {
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    padding: 12,
  },
  feedbackText: { fontSize: 13, color: colors.ink },
  headerCard: { gap: 12, borderRadius: 20 },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  title: { flex: 1, fontSize: 24, lineHeight: 27, color: colors.ink },
  headerBtns: { flexDirection: "row", alignItems: "center", gap: 8 },
  sharePillBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 36,
    paddingHorizontal: 11,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  shareBtnText: { fontSize: 12, color: colors.ink },
  moreBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  moreText: { fontSize: 16, color: colors.ink },
  scheduleBlock: { gap: 4 },
  scheduleLine: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", gap: 6 },
  scheduleTag: { fontSize: 11, letterSpacing: 0.4, color: colors.mutedStrong },
  scheduleTime: { fontSize: 18, color: colors.ink },
  deadlineTime: { fontSize: 16, color: colors.ink },
  scheduleDay: { fontSize: 14, color: colors.mutedStrong },
  meta: { fontSize: 12, color: colors.mutedStrong },
  smallMeta: { fontSize: 11, color: colors.mutedStrong },
  altTimesWrap: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: 12,
    gap: 10,
  },
  altHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  addTimeLink: { fontSize: 13, color: colors.ink, textDecorationLine: "underline" },
  altTimeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderRadius: 14,
    backgroundColor: colors.surfaceSubtle,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  altTimeVal: { fontSize: 15, color: colors.ink },
  altTimeActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  timeVotePill: {
    borderRadius: radii.pill,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  timeVotePillActive: { backgroundColor: colors.accent },
  timeVoteText: { fontSize: 11, color: colors.ink },
  inlineFormCard: {
    borderRadius: 14,
    backgroundColor: colors.surfaceSubtle,
    padding: 12,
    gap: 10,
  },
  inlineFormBtns: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },

  confirmedBanner: {
    borderRadius: 18,
    borderWidth: borders.heavy,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
    padding: 16,
    gap: 8,
  },
  confirmedTitle: { fontSize: 22, lineHeight: 24, color: colors.ink },
  confirmedAddr: { fontSize: 12, color: colors.ink },
  confirmedTime: { fontSize: 14, color: colors.ink },
  confirmedMapWrap: { alignSelf: "flex-start" },

  draftBanner: {
    borderRadius: 18,
    borderWidth: borders.heavy,
    borderColor: colors.ink,
    backgroundColor: colors.rosterCard,
    padding: 16,
    gap: 10,
  },
  draftCopy: { fontSize: 13, color: colors.ink },

  votingStack: { gap: 14 },
  votingHeadingBlock: { gap: 4 },
  sectionTitle: { fontSize: 22, lineHeight: 24, color: colors.ink },
  optionList: { gap: 10 },
  optionCard: {
    position: "relative",
    overflow: "hidden",
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 16,
    padding: 14,
    paddingBottom: 18,
    gap: 8,
  },
  optionCardSelected: { backgroundColor: colors.accentSoft },
  optionTopRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  checkbox: {
    width: 22,
    height: 22,
    marginTop: 2,
    borderRadius: 6,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxChecked: { backgroundColor: colors.ink },
  optionName: { fontSize: 20, lineHeight: 22, color: colors.ink },
  optTime: { fontSize: 13, color: colors.ink, marginTop: 2 },
  countNum: { fontSize: 16, color: colors.ink },
  optRow2: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: 32,
    gap: 8,
  },
  mapLink: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 26 },
  mapLinkText: {
    fontSize: 11,
    letterSpacing: 0.4,
    color: colors.mutedStrong,
    textDecorationLine: "underline",
  },
  avatarRow: { flexDirection: "row", alignItems: "center" },
  avatarOverlap: { marginLeft: -5 },
  avatarOverflowPill: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.ink,
    borderWidth: 1.5,
    borderColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarOverflowText: { fontSize: 10, color: colors.white },
  indentedBlock: { paddingLeft: 32 },
  bottomShareTrack: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 6,
    backgroundColor: colors.divider,
  },
  bottomShareFill: { height: "100%", backgroundColor: colors.ink },

  cantCard: {
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 16,
    padding: 14,
  },
  cantCardSelected: { backgroundColor: colors.disabledBg },
  cantText: { flex: 1, fontSize: 15, color: colors.ink },

  suggestSection: { paddingTop: 4 },
  dashedBtn: {
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderStyle: "dashed",
    borderColor: colors.muted,
    backgroundColor: colors.white,
    paddingVertical: 12,
    alignItems: "center",
  },
  dashedBtnText: { fontSize: 13, color: colors.mutedStrong },
  suggestForm: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: 12,
    gap: 10,
  },
  suggestHeading: { fontSize: 18, color: colors.ink },
  savedChipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  savedChip: {
    borderRadius: 8,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  savedChipText: { fontSize: 12, color: colors.ink },

  finalizeCard: {
    borderRadius: 18,
    borderWidth: borders.heavy,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
    padding: 16,
    gap: 12,
  },
  finalizeTitle: { fontSize: 20, color: colors.ink },

  voterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  confirmFooter: { gap: 6 },
  confirmHint: { fontSize: 11, color: colors.mutedStrong, textAlign: "center" },
  confirmRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    padding: 12,
  },
  confirmRowSelected: { backgroundColor: colors.rosterCard },
  radioDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  radioDotSelected: { backgroundColor: colors.ink },
  confirmNameRow: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  leaderPill: {
    borderRadius: 5,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  leaderText: { fontSize: 9, color: colors.ink },
  confirmTimeCard: {
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
    padding: 12,
    gap: 8,
  },
});
