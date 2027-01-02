import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Alert, Pressable, Share, StyleSheet, View } from "react-native";

import { ApiClientError } from "@relly/api-client";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { PollAlertsSheet } from "@/components/notifications/alert-preferences";
import {
  BackButton,
  BottomSheet,
  Button,
  Card,
  MobileScrollStatusPill,
  PageHeader,
  PlayerAvatar,
  RellyText,
  Screen,
  ShareIcon,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { hardShadow } from "@/lib/hard-shadow";

function formatTimeFirst(iso: string): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const day = d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return `${time} (${day})`;
}

/**
 * 1:1 match of `apps/web/src/app/g/[groupId]/polls/[pollId]/page.tsx` (`docs/pages/polls.md`):
 * - `< Group`, Share button, `···` overflow menu (Delete Poll)
 * - Poll title, status pill (`Open`, `Confirmed`, `Closed`), time-first schedule
 * - Multi-select court cards with live vote counts, voter avatar stack (opens Voters BottomSheet),
 *   and mutually-exclusive `Can't make it` option
 * - Host `Finalize court` card (`Pick Final Court →` opening the confirmation BottomSheet)
 */
export default function PollDetailScreen() {
  const { groupId, pollId } = useLocalSearchParams<{ groupId: string; pollId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { api } = useAuth();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [cantMakeIt, setCantMakeIt] = useState(false);
  const [votersSheet, setVotersSheet] = useState<{
    title: string;
    voters: readonly { accountId: string; name: string; avatarColor: string | null }[];
  } | null>(null);
  const [confirmSheetOpen, setConfirmSheetOpen] = useState(false);
  const [confirmOptionId, setConfirmOptionId] = useState<string | null>(null);
  const [optionsSheetOpen, setOptionsSheetOpen] = useState(false);
  const [alertsSheetOpen, setAlertsSheetOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pollQuery = useQuery({
    queryKey: ["poll", groupId, pollId],
    queryFn: () => api.polls.get(groupId, pollId),
    enabled: Boolean(groupId && pollId),
  });

  const poll = pollQuery.data?.poll;

  // Take the saved answer when it changes on the server, not on every refetch, which would undo
  // choices that are not saved yet.
  const savedAnswer = poll
    ? JSON.stringify([poll.viewerOptionIds ?? [], Boolean(poll.viewerCantMakeIt)])
    : null;
  const [loadedAnswer, setLoadedAnswer] = useState<string | null>(null);
  if (poll && savedAnswer !== loadedAnswer) {
    setLoadedAnswer(savedAnswer);
    setSelectedIds([...(poll.viewerOptionIds ?? [])]);
    setCantMakeIt(Boolean(poll.viewerCantMakeIt));
    const leader = [...poll.options].sort((a, b) => b.voteCount - a.voteCount)[0];
    if (leader && !confirmOptionId) setConfirmOptionId(leader.id);
  }

  const voteMutation = useMutation({
    mutationFn: (input: { optionIds: string[]; cantMakeIt: boolean }) =>
      api.polls.vote(groupId, pollId, input),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ["poll", groupId, pollId] });
      void queryClient.invalidateQueries({ queryKey: ["group-polls", groupId] });
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Could not save vote.");
    },
  });

  const confirmMutation = useMutation({
    mutationFn: (optionId: string) => api.polls.confirm(groupId, pollId, { optionId }),
    onSuccess: () => {
      setConfirmSheetOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["poll", groupId, pollId] });
      void queryClient.invalidateQueries({ queryKey: ["group-polls", groupId] });
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Could not confirm venue.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => api.polls.delete(groupId, pollId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["group-polls", groupId] });
      router.back();
    },
  });

  function toggleOption(optionId: string) {
    setCantMakeIt(false);
    setSelectedIds((prev) =>
      prev.includes(optionId) ? prev.filter((id) => id !== optionId) : [...prev, optionId],
    );
  }

  return (
    <Screen
      scrollHeader={
        poll
          ? {
              align: "center",
              onBack: () => router.back(),
              backLabel: "Back to group",
              title:
                poll.title || (poll.pollType === "open_signup" ? "Open Signup" : "Court Poll"),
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
        <View style={styles.topActions}>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              void Share.share({
                message: `Vote on courts in Relly: https://relly.app/g/${groupId}/polls/${pollId}`,
              })
            }
          >
            <View style={styles.iconBtn}>
              <ShareIcon size={16} color={colors.ink} />
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setOptionsSheetOpen(true)}
          >
            <View style={styles.iconBtn}>
              <RellyText variant="extrabold" style={styles.moreText}>
                ···
              </RellyText>
            </View>
          </Pressable>
        </View>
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

      {poll ? (
        <>
          <Card style={styles.headerCard}>
            <View style={styles.statusRow}>
              <View style={[styles.statusPill, poll.status === "confirmed" && styles.statusConfirmed]}>
                <RellyText variant="extrabold" style={styles.statusText}>
                  {poll.status === "published"
                    ? "OPEN"
                    : poll.status.toUpperCase()}
                </RellyText>
              </View>
            </View>
            <RellyText variant="display" style={styles.title}>
              {poll.title || (poll.pollType === "open_signup" ? "OPEN SIGNUP" : "COURT POLL")}
            </RellyText>
            <RellyText variant="bold" style={styles.schedule}>
              Play: {formatTimeFirst(poll.playAt)}
            </RellyText>
            {poll.pollType === "vote" ? (
              <RellyText variant="body" style={styles.meta}>
                Vote by: {formatTimeFirst(poll.votingDeadline)}
              </RellyText>
            ) : null}
          </Card>

          {/* Court Option Cards */}
          <View style={styles.optionList}>
            {poll.options.map((opt) => {
              const checked = !cantMakeIt && selectedIds.includes(opt.id);
              const isConfirmed = poll.confirmedOptionId === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => {
                    if (poll.status !== "confirmed") toggleOption(opt.id);
                  }}
                >
                  <View
                    style={[
                      styles.optionCard,
                      checked && styles.optionCardSelected,
                      isConfirmed && styles.optionCardConfirmed,
                    ]}
                  >
                    <View style={styles.optionTopRow}>
                      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                        {checked ? (
                          <RellyText variant="extrabold" style={styles.checkMark}>
                            ✓
                          </RellyText>
                        ) : null}
                      </View>
                      <View style={styles.flex}>
                        <RellyText variant="extrabold" style={styles.optionName}>
                          {opt.courtName}
                        </RellyText>
                        {opt.address ? (
                          <RellyText variant="body" style={styles.meta}>
                            {opt.address}
                          </RellyText>
                        ) : null}
                      </View>
                      <View style={styles.countPill}>
                        <RellyText variant="mono" style={styles.countText}>
                          {opt.voteCount}
                        </RellyText>
                      </View>
                    </View>

                    {opt.voters.length > 0 ? (
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          setVotersSheet({ title: opt.courtName, voters: opt.voters });
                        }}
                        style={styles.avatarRow}
                      >
                        {opt.voters.slice(0, 4).map((v) => (
                          <PlayerAvatar
                            key={v.accountId}
                            name={v.name}
                            color={v.avatarColor}
                            size={24}
                          />
                        ))}
                        <RellyText variant="bold" style={styles.meta}>
                          {opt.voters.length} {opt.voters.length === 1 ? "voter" : "voters"} ›
                        </RellyText>
                      </Pressable>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}

            {/* Can't make it */}
            {poll.status !== "confirmed" ? (
              <Pressable
                onPress={() => {
                  setCantMakeIt((prev) => {
                    const next = !prev;
                    if (next) setSelectedIds([]);
                    return next;
                  });
                }}
              >
                <View style={[styles.optionCard, cantMakeIt && styles.optionCardSelected]}>
                  <View style={styles.optionTopRow}>
                    <View style={[styles.checkbox, cantMakeIt && styles.checkboxChecked]}>
                      {cantMakeIt ? (
                        <RellyText variant="extrabold" style={styles.checkMark}>
                          ✓
                        </RellyText>
                      ) : null}
                    </View>
                    <RellyText variant="extrabold" style={styles.optionName}>
                      Can&apos;t make it
                    </RellyText>
                    <View style={styles.countPill}>
                      <RellyText variant="mono" style={styles.countText}>
                        {poll.cantMakeItCount ?? 0}
                      </RellyText>
                    </View>
                  </View>
                </View>
              </Pressable>
            ) : null}
          </View>

          {poll.status !== "confirmed" ? (
            <Button
              label={voteMutation.isPending ? "Saving…" : "Save Response"}
              size="lg"
              loading={voteMutation.isPending}
              onPress={() => voteMutation.mutate({ optionIds: selectedIds, cantMakeIt })}
            />
          ) : null}

          {poll.canConfirm && poll.status === "published" && poll.pollType === "vote" ? (
            <Card style={styles.headerCard}>
              <RellyText variant="display" style={styles.sectionTitle}>
                FINALIZE COURT
              </RellyText>
              <Button
                label="Pick Final Court →"
                variant="dark"
                size="lg"
                onPress={() => setConfirmSheetOpen(true)}
              />
            </Card>
          ) : null}
        </>
      ) : null}

      {/* Voters List BottomSheet */}
      <BottomSheet
        visible={votersSheet !== null}
        onClose={() => setVotersSheet(null)}
        title={votersSheet?.title ?? "VOTERS"}
      >
        {(votersSheet?.voters ?? []).map((v) => (
          <View key={v.accountId} style={styles.voterRow}>
            <PlayerAvatar name={v.name} color={v.avatarColor} size={34} />
            <RellyText variant="extrabold" style={styles.optionName}>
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
          <Button
            label="Confirm & Notify"
            size="lg"
            loading={confirmMutation.isPending}
            disabled={!confirmOptionId}
            onPress={() => confirmOptionId && confirmMutation.mutate(confirmOptionId)}
          />
        }
      >
        {(poll?.options ?? []).map((opt) => (
          <Pressable key={opt.id} onPress={() => setConfirmOptionId(opt.id)}>
            <View
              style={[
                styles.optionCard,
                confirmOptionId === opt.id && styles.optionCardSelected,
              ]}
            >
              <View style={styles.optionTopRow}>
                <RellyText variant="extrabold" style={styles.flexName}>
                  {opt.courtName}
                </RellyText>
                <RellyText variant="mono" style={styles.countText}>
                  {opt.voteCount} votes
                </RellyText>
              </View>
            </View>
          </Pressable>
        ))}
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
  topActions: { flexDirection: "row", gap: 8 },
  iconBtn: {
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
  center: { paddingVertical: spacing.xxl, alignItems: "center" },
  alert: {
    backgroundColor: colors.danger,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    padding: spacing.md,
  },
  alertText: { fontSize: 14, color: colors.ink, textAlign: "center" },
  headerCard: { gap: 8, borderRadius: 20 },
  statusRow: { flexDirection: "row" },
  statusPill: {
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  statusConfirmed: { backgroundColor: "#A7F3D0" },
  statusText: { fontSize: 11, letterSpacing: 0.5, color: colors.ink },
  title: { fontSize: 30, lineHeight: 32, color: colors.ink },
  schedule: { fontSize: 15, color: colors.ink },
  meta: { fontSize: 13, color: colors.mutedStrong },
  sectionTitle: { fontSize: 20, color: colors.ink },
  optionList: { gap: 10 },
  optionCard: {
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 16,
    padding: 14,
    gap: 10,
    boxShadow: hardShadow(2),
  },
  optionCardSelected: { backgroundColor: colors.accentSoft },
  optionCardConfirmed: { backgroundColor: "#ECFDF5" },
  optionTopRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxChecked: { backgroundColor: colors.ink },
  checkMark: { fontSize: 14, color: colors.accent },
  flex: { flex: 1 },
  optionName: { fontSize: 15, color: colors.ink },
  flexName: { flex: 1, fontSize: 15, color: colors.ink },
  countPill: {
    backgroundColor: colors.canvas,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  countText: { fontSize: 13, color: colors.ink },
  avatarRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  voterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
});
