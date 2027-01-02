import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import type { GroupDashboardResponse, RosterPlayerSummary } from "@relly/api-client";
import { buildSessionDateFromInput, duprToElo, toLocalDateInputValue } from "@relly/core";
import type { StayTogetherPair } from "@relly/core/matchmaking/types";
import { borders, colors, radii, spacing, tones } from "@relly/design-tokens";
import { AddPlayerSheet } from "@/components/sessions/add-player-sheet";
import { errorMessage } from "@/components/sessions/live/use-session-writes";
import { AttendanceStep } from "@/components/sessions/new/attendance-step";
import { FormatStep } from "@/components/sessions/new/format-step";
import { useAttendanceSetup } from "@/components/sessions/new/use-attendance-setup";
import { AlertIcon } from "@/components/sessions/session-icons";
import { StayTogetherEditor } from "@/components/sessions/stay-together-editor";
import {
  BackButton,
  BottomActionBar,
  Button,
  MobileScrollStatusPill,
  PageHeader,
  RellyText,
  Screen,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

type WizardStep = 1 | 2 | 3;

const STEPS: Record<WizardStep, { title: string; compactTitle: string; subtitle?: string; back: string; backLabel: string }> = {
  1: { title: "Choose Session Format", compactTitle: "New Session", back: "Group", backLabel: "Back to group" },
  2: {
    title: "Start Matchmaking",
    compactTitle: "Start Matchmaking",
    subtitle: "Pick available courts and who showed up to play.",
    back: "Change Format",
    backLabel: "Change format",
  },
  3: {
    title: "Stay Together Pairings",
    compactTitle: "Stay Together",
    subtitle: "Keep any pairs together as teammates?",
    back: "Back to Players",
    backLabel: "Back to players",
  },
};

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** Starts a session: its format, then courts and attendance, then pairs who stay together. */
export default function NewSessionScreen() {
  const { groupId, step: startAt } = useLocalSearchParams<{ groupId: string; step?: string }>();
  const router = useRouter();
  const { api } = useAuth();
  const queryClient = useQueryClient();
  const [step, setStep] = useState<WizardStep>(startAt === "2" ? 2 : 1);
  const [openPlayDate, setOpenPlayDate] = useState(() => toLocalDateInputValue());
  const [pairs, setPairs] = useState<readonly StayTogetherPair[]>([]);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const groupKey = ["group", groupId];
  const dashboard = useQuery({ queryKey: groupKey, queryFn: () => api.groups.get(groupId), enabled: Boolean(groupId) });
  const roster = dashboard.data?.roster ?? [];
  const setup = useAttendanceSetup(roster);
  const keptPairs = pairs.filter((pair) => pair.every((id) => setup.selectedIds.includes(id)));

  const start = useMutation({
    mutationFn: async (format: "matchmaking" | "open_play") => {
      const { session } =
        format === "open_play"
          ? await api.openPlay.start(groupId, { startedAt: buildSessionDateFromInput(openPlayDate)?.toISOString() })
          : await api.sessions.start(groupId, {
              courtCount: setup.setup.courts,
              courtPlayerCounts: setup.setup.sizes.slice(0, setup.setup.courts),
              playerIds: setup.selectedIds,
              stayTogetherPairs: keptPairs.length > 0 ? keptPairs : undefined,
            });
      return (session as { id: string }).id;
    },
    onMutate: () => setError(null),
    onSuccess: (sessionId) => {
      void queryClient.invalidateQueries({ queryKey: groupKey });
      void queryClient.invalidateQueries({ queryKey: ["groups"] });
      router.replace({ pathname: "/g/[groupId]/sessions/[sessionId]", params: { groupId, sessionId } });
    },
    onError: (failure) => setError(errorMessage(failure, "Failed to start session.")),
  });

  const showPin = (playerId: string, pinned: boolean) =>
    queryClient.setQueryData<GroupDashboardResponse>(groupKey, (current) =>
      current && { ...current, roster: current.roster.map((player) => (player.id === playerId ? { ...player, pinned } : player)) },
    );
  const togglePin = (player: RosterPlayerSummary) => {
    const pinned = !player.pinned;
    setError(null);
    showPin(player.id, pinned);
    api.groups.updatePlayer(groupId, player.id, { pinned }).catch((failure: unknown) => {
      showPin(player.id, !pinned);
      setError(errorMessage(failure, "Couldn't pin that player."));
    });
  };

  const include = async ({ player }: { player: RosterPlayerSummary }) => {
    await queryClient.invalidateQueries({ queryKey: groupKey });
    setup.include(player.id);
  };

  const goTo = (next: WizardStep) => {
    setError(null);
    setStep(next);
  };
  const goBack = () => {
    if (step === 1 || (step === 2 && startAt === "2")) router.back();
    else goTo(step === 3 ? 2 : 1);
  };
  const copy = STEPS[step];

  return (
    <View style={styles.page}>
      {/* Keyed by step so each one opens at the top with its scroll header hidden, like the web pages. */}
      <Screen
        key={step}
        scrollHeader={{
          title: copy.compactTitle,
          onBack: goBack,
          backLabel: copy.backLabel,
          rightSlot: <MobileScrollStatusPill label={`${step}/3`} />,
        }}
      >
        <PageHeader>
          <View style={styles.topBar}>
            <BackButton label={copy.back} onPress={goBack} />
            <View style={styles.stepPill}>
              <RellyText variant="bold" style={styles.stepText}>Step {step} of 3</RellyText>
            </View>
          </View>
          <View style={styles.titles}>
            <RellyText variant="display" style={styles.title}>{copy.title.toUpperCase()}</RellyText>
            {copy.subtitle ? <RellyText style={styles.subtitle}>{copy.subtitle}</RellyText> : null}
          </View>
        </PageHeader>

        {error ? (
          <View style={styles.error} accessibilityRole="alert">
            <RellyText variant="bold" style={styles.errorText}>{error}</RellyText>
          </View>
        ) : null}

        {step === 1 ? (
          <FormatStep
            date={openPlayDate}
            onDateChange={setOpenPlayDate}
            startingOpenPlay={start.isPending}
            onMatchmaking={() => goTo(2)}
            onOpenPlay={() => start.mutate("open_play")}
          />
        ) : dashboard.isLoading ? (
          <ActivityIndicator size="large" color={colors.ink} />
        ) : step === 2 ? (
          <AttendanceStep setup={setup} onAddPlayer={() => setIsAddOpen(true)} onTogglePin={togglePin} />
        ) : (
          <StayTogetherEditor
            players={roster}
            pairs={keptPairs}
            eligibleIds={setup.selectedIds}
            onChange={setPairs}
            disabled={start.isPending}
          />
        )}
      </Screen>

      {step === 2 ? (
        <BottomActionBar
          notice={
            setup.blocker ? (
              <View style={styles.blocker} accessibilityRole="alert">
                <AlertIcon size={12} color={tones.rose900} />
                <RellyText variant="bold" style={styles.blockerText}>{setup.blocker}</RellyText>
              </View>
            ) : null
          }
        >
          <RellyText variant="bold" style={styles.counts}>
            {setup.count} players · {plural(setup.setup.courts, "court")}
          </RellyText>
          <View style={styles.action}>
            <Button label="Continue to Pairings →" size="lg" disabled={setup.blocker !== null} onPress={() => goTo(3)} style={styles.button} />
          </View>
        </BottomActionBar>
      ) : step === 3 ? (
        <BottomActionBar>
          <RellyText variant="bold" style={styles.counts}>
            {setup.count} players · {plural(keptPairs.length, "pair")}
          </RellyText>
          <View style={styles.action}>
            <Button label="Start Session" size="lg" loading={start.isPending} onPress={() => start.mutate("matchmaking")} />
          </View>
        </BottomActionBar>
      ) : null}

      <AddPlayerSheet
        visible={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        groupId={groupId}
        initialSearch={setup.search.trim()}
        add={{
          account: async (accountId) => include(await api.groups.addAccount(groupId, accountId)),
          sharedGuest: async (guestAccountId) => include(await api.groups.addSharedGuest(groupId, guestAccountId)),
          guest: async ({ name, gender, rating }) =>
            include(await api.groups.addPlayer(groupId, { name, gender, initialRating: duprToElo(rating) })),
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  stepPill: {
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
  },
  stepText: { fontSize: 12, lineHeight: 16, color: colors.ink },
  titles: { gap: 4 },
  title: { fontSize: 24, lineHeight: 32, color: colors.ink },
  subtitle: { fontSize: 14, lineHeight: 20, color: colors.mutedStrong },
  error: {
    padding: spacing.md,
    borderWidth: borders.default,
    borderColor: tones.rose200,
    borderRadius: radii.control,
    backgroundColor: tones.rose50,
  },
  errorText: { fontSize: 14, lineHeight: 20, color: tones.rose900 },
  blocker: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.lg,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: tones.rose200,
    backgroundColor: tones.rose50,
  },
  blockerText: { flex: 1, fontSize: 12, lineHeight: 16, color: tones.rose900 },
  counts: { fontSize: 14, lineHeight: 20, color: colors.ink },
  action: { flex: 1, maxWidth: 320 },
  button: { paddingHorizontal: 12 },
});
