import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { ApiClientError } from "@relly/api-client";
import { borders, colors, radii, spacing, typography } from "@relly/design-tokens";
import {
  BackButton,
  BoltIcon,
  Button,
  CalendarIcon,
  Card,
  GroupsIcon,
  MobileScrollStatusPill,
  PageHeader,
  PlayerAvatar,
  PlayersIcon,
  RellyText,
  Screen,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { hardShadow } from "@/lib/hard-shadow";

type WizardStep = 1 | 2 | 3;

/** Scroll header per step, matching `new-session-client.tsx` and `flow-step-header.tsx` on web. */
const STEP_HEADERS: Record<WizardStep, { title: string; backLabel: string }> = {
  1: { title: "New Session", backLabel: "Back to group" },
  2: { title: "Start Matchmaking", backLabel: "Change format" },
  3: { title: "Stay Together", backLabel: "Back to players" },
};

function formatToday(): string {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${mm}/${dd}/${now.getFullYear()}`;
}

/**
 * 1:1 match of the 3-step PWA session wizard (`docs/pages/sessions.md`):
 * - Step 1 of 3: Choose Session Format (skipped when opened with `?step=2` from dashboard sheet)
 * - Step 2 of 3: Courts (`− / N / +` stepper) + Attendance (`0` selected by default, search, Select All,
 *   validation banner if court spots > selected players, lime `Continue to Pairings →`)
 * - Step 3 of 3: Stay Together Pairings (optional friend pairs) + lime `Start Session →`
 */
export default function NewSessionScreen() {
  const { groupId, step: initialStepParam } = useLocalSearchParams<{
    groupId: string;
    step?: string;
  }>();
  const router = useRouter();
  const { api } = useAuth();
  const queryClient = useQueryClient();

  const [step, setStep] = useState<WizardStep>(
    initialStepParam === "2" ? 2 : initialStepParam === "3" ? 3 : 1,
  );
  const [courtCount, setCourtCount] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [pairs, setPairs] = useState<[string, string][]>([]);
  const [pendingFirst, setPendingFirst] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const dashboardQuery = useQuery({
    queryKey: ["group", groupId],
    queryFn: () => api.groups.get(groupId),
    enabled: Boolean(groupId),
  });

  const loadedRoster = dashboardQuery.data?.roster;
  const roster = useMemo(() => loadedRoster ?? [], [loadedRoster]);

  const filteredRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? roster.filter((p) => p.name.toLowerCase().includes(q)) : roster;
  }, [roster, search]);

  const selectedPlayers = useMemo(
    () => roster.filter((p) => selectedIds.includes(p.id)),
    [roster, selectedIds],
  );

  const pairedIds = useMemo(() => new Set(pairs.flat()), [pairs]);

  const startOpenPlay = useMutation({
    mutationFn: async () => {
      const res = await api.openPlay.start(groupId, {});
      return (res.session as { id: string }).id;
    },
    onSuccess: (sessionId) => {
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      void queryClient.invalidateQueries({ queryKey: ["groups"] });
      router.replace({
        pathname: "/g/[groupId]/sessions/[sessionId]",
        params: { groupId, sessionId },
      });
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Could not start Open Play.");
    },
  });

  const startStructured = useMutation({
    mutationFn: async () => {
      const res = await api.sessions.start(groupId, {
        courtCount,
        playerIds: selectedIds,
        stayTogetherPairs: pairs.length > 0 ? pairs : undefined,
      });
      return (res.session as { id: string }).id;
    },
    onSuccess: (sessionId) => {
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      void queryClient.invalidateQueries({ queryKey: ["groups"] });
      router.replace({
        pathname: "/g/[groupId]/sessions/[sessionId]",
        params: { groupId, sessionId },
      });
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Could not start session.");
    },
  });

  function togglePlayer(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function handlePairTap(playerId: string) {
    if (pairedIds.has(playerId)) return;
    if (!pendingFirst) {
      setPendingFirst(playerId);
    } else if (pendingFirst === playerId) {
      setPendingFirst(null);
    } else {
      setPairs((prev) => [...prev, [pendingFirst, playerId]]);
      setPendingFirst(null);
    }
  }

  const totalSpots = courtCount * 4;
  const capacityError =
    selectedIds.length < 2
      ? "Select at least 2 players to continue."
      : totalSpots > selectedIds.length
        ? `${totalSpots} court spots exceed ${selectedIds.length} selected players. Reduce courts or add players.`
        : null;

  function goBack() {
    if (step === 1 || (step === 2 && initialStepParam === "2")) router.back();
    else setStep((s) => (s - 1) as WizardStep);
  }

  return (
    // Keyed by step so each one opens at the top with its scroll header hidden, like the web pages.
    <Screen
      key={step}
      scrollHeader={{
        ...STEP_HEADERS[step],
        onBack: goBack,
        rightSlot: <MobileScrollStatusPill label={`${step}/3`} />,
      }}
    >
      {/* Top Bar: < Group / Back  |  Step N of 3 */}
      <PageHeader>
        <View style={styles.topBar}>
          <BackButton
            label={step === 1 ? "Group" : step === 2 ? "Change Format" : "Back to Players"}
            onPress={goBack}
          />
          <View style={styles.stepPill}>
            <RellyText variant="extrabold" style={styles.stepPillText}>
              Step {step} of 3
            </RellyText>
          </View>
        </View>
        {step === 1 ? (
          <RellyText variant="display" style={styles.title}>
            CHOOSE SESSION FORMAT
          </RellyText>
        ) : null}
      </PageHeader>

      {error ? (
        <View style={styles.alert}>
          <RellyText variant="bold" style={styles.alertText}>
            {error}
          </RellyText>
        </View>
      ) : null}

      {/* STEP 1: CHOOSE SESSION FORMAT */}
      {step === 1 ? (
        <>
          <Card style={styles.formatCard}>
            <View style={styles.cardTitleRow}>
              <View style={[styles.iconBox, { backgroundColor: colors.accent }]}>
                <BoltIcon size={18} color={colors.ink} strokeWidth={2.4} />
              </View>
              <RellyText variant="display" style={styles.cardTitle}>
                PREDETERMINED MATCHMAKING
              </RellyText>
            </View>
            <RellyText variant="body" style={styles.cardDesc}>
              Auto-paired rounds with fair sit-outs.
            </RellyText>
            <Button
              label="Start Matchmaking →"
              variant="dark"
              size="lg"
              onPress={() => {
                setError(null);
                setStep(2);
              }}
            />
          </Card>

          <Card style={styles.formatCard}>
            <View style={styles.cardTitleRow}>
              <View style={[styles.iconBox, { backgroundColor: colors.sky }]}>
                <GroupsIcon size={18} color={colors.ink} strokeWidth={2.4} />
              </View>
              <RellyText variant="display" style={styles.cardTitle}>
                OPEN PLAY
              </RellyText>
            </View>
            <RellyText variant="body" style={styles.cardDesc}>
              Pick your own teams and log games.
            </RellyText>
            <View style={styles.dateGroup}>
              <RellyText variant="bold" style={styles.dateLabel}>
                Session Date
              </RellyText>
              <View style={styles.dateBox}>
                <RellyText variant="extrabold" style={styles.dateValue}>
                  {formatToday()}
                </RellyText>
                <CalendarIcon size={18} color={colors.ink} />
              </View>
            </View>
            <Button
              label="Start Open Play →"
              variant="dark"
              size="lg"
              loading={startOpenPlay.isPending}
              onPress={() => {
                setError(null);
                startOpenPlay.mutate();
              }}
            />
          </Card>
        </>
      ) : null}

      {/* STEP 2: COURTS & ATTENDANCE (`docs/pages/sessions.md`) */}
      {step === 2 ? (
        <>
          <View style={styles.titleBlock}>
            <RellyText variant="display" style={styles.title}>
              START MATCHMAKING
            </RellyText>
            <RellyText variant="bold" style={styles.subtitle}>
              Pick available courts and who showed up to play.
            </RellyText>
          </View>

          {/* Courts Panel */}
          <Card style={styles.formatCard}>
            <View style={styles.sectionHeaderRow}>
              <RellyText variant="display" style={styles.cardTitle}>
                COURTS
              </RellyText>
              <View style={styles.stepper}>
                <Pressable
                  onPress={() => setCourtCount((c) => Math.max(1, c - 1))}
                  accessibilityLabel="Decrease courts"
                >
                  <View style={styles.stepBtn}>
                    <RellyText variant="extrabold" style={styles.stepBtnText}>
                      −
                    </RellyText>
                  </View>
                </Pressable>
                <RellyText variant="mono" style={styles.courtVal}>
                  {courtCount}
                </RellyText>
                <Pressable
                  onPress={() => setCourtCount((c) => Math.min(8, c + 1))}
                  accessibilityLabel="Increase courts"
                >
                  <View style={styles.stepBtn}>
                    <RellyText variant="extrabold" style={styles.stepBtnText}>
                      +
                    </RellyText>
                  </View>
                </Pressable>
              </View>
            </View>
            <RellyText variant="body" style={styles.cardDesc}>
              {courtCount} active {courtCount === 1 ? "court" : "courts"} · {totalSpots} court spots
            </RellyText>
          </Card>

          {/* Attendance Panel */}
          <Card style={styles.formatCard}>
            <View style={styles.sectionHeaderRow}>
              <RellyText variant="display" style={styles.cardTitle}>
                ATTENDANCE ({selectedIds.length})
              </RellyText>
              <Pressable
                onPress={() =>
                  setSelectedIds(
                    selectedIds.length === roster.length ? [] : roster.map((p) => p.id),
                  )
                }
              >
                <RellyText variant="bold" style={styles.selectAllLink}>
                  {selectedIds.length === roster.length ? "Clear All" : "Select All"}
                </RellyText>
              </Pressable>
            </View>

            <View style={styles.searchBox}>
              <PlayersIcon size={16} color={colors.muted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search players by name..."
                placeholderTextColor={colors.muted}
                style={styles.searchInput}
              />
            </View>

            <View style={styles.playerList}>
              {filteredRoster.map((player) => {
                const active = selectedIds.includes(player.id);
                return (
                  <Pressable
                    key={player.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: active }}
                    onPress={() => togglePlayer(player.id)}
                  >
                    <View
                      style={[
                        styles.playerRow,
                        active && styles.playerRowSelected,
                      ]}
                    >
                      <PlayerAvatar name={player.name} color={player.avatarColor} size={34} />
                      <RellyText variant="extrabold" style={styles.playerName}>
                        {player.name}
                      </RellyText>
                      <View style={[styles.checkBox, active && styles.checkBoxActive]}>
                        {active ? (
                          <RellyText variant="extrabold" style={styles.checkMark}>
                            ✓
                          </RellyText>
                        ) : null}
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </Card>

          {capacityError ? (
            <View style={styles.alert}>
              <RellyText variant="bold" style={styles.alertText}>
                {capacityError}
              </RellyText>
            </View>
          ) : null}

          <Button
            label="Continue to Pairings →"
            size="lg"
            disabled={Boolean(capacityError)}
            onPress={() => {
              setError(null);
              setStep(3);
            }}
          />
        </>
      ) : null}

      {/* STEP 3: STAY TOGETHER PAIRINGS (`docs/pages/sessions.md`) */}
      {step === 3 ? (
        <>
          <View style={styles.titleBlock}>
            <RellyText variant="display" style={styles.title}>
              STAY TOGETHER PAIRINGS
            </RellyText>
            <RellyText variant="bold" style={styles.subtitle}>
              Keep any pairs together as teammates?
            </RellyText>
          </View>

          <Card style={styles.formatCard}>
            <RellyText variant="body" style={styles.cardDesc}>
              Optional — tap two players below to keep them partnered together across rounds.
            </RellyText>

            {pairs.length > 0 ? (
              <View style={styles.pairsList}>
                {pairs.map(([a, b], idx) => {
                  const nameA = roster.find((p) => p.id === a)?.name ?? "Player";
                  const nameB = roster.find((p) => p.id === b)?.name ?? "Player";
                  return (
                    <View key={idx} style={styles.pairChip}>
                      <RellyText variant="extrabold" style={styles.pairText}>
                        {nameA} & {nameB}
                      </RellyText>
                      <Pressable
                        onPress={() => setPairs((prev) => prev.filter((_, i) => i !== idx))}
                        hitSlop={8}
                      >
                        <RellyText variant="extrabold" style={styles.removeText}>
                          ×
                        </RellyText>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            ) : null}

            <View style={styles.chipGrid}>
              {selectedPlayers
                .filter((p) => !pairedIds.has(p.id))
                .map((p) => {
                  const isPending = pendingFirst === p.id;
                  return (
                    <Pressable key={p.id} onPress={() => handlePairTap(p.id)}>
                      <View style={[styles.pickChip, isPending && styles.pickChipActive]}>
                        <RellyText variant="bold" style={styles.pickChipText}>
                          {p.name}
                        </RellyText>
                      </View>
                    </Pressable>
                  );
                })}
            </View>
          </Card>

          <Button
            label="Start Session →"
            size="lg"
            loading={startStructured.isPending}
            onPress={() => {
              setError(null);
              startStructured.mutate();
            }}
          />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  stepPill: {
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  stepPillText: { fontSize: 13, color: colors.ink },
  titleBlock: { gap: 4 },
  title: { fontSize: 34, lineHeight: 36, color: colors.ink },
  subtitle: { fontSize: 14, color: colors.mutedStrong },
  alert: {
    backgroundColor: colors.danger,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    padding: spacing.md,
  },
  alertText: { fontSize: 14, color: colors.ink, textAlign: "center" },
  formatCard: { gap: 14, borderRadius: 20, padding: 18 },
  cardTitleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: borders.default,
    borderColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: { flex: 1, fontSize: 22, lineHeight: 24, color: colors.ink },
  cardDesc: { fontSize: 14, color: colors.mutedStrong },
  dateGroup: { gap: 6 },
  dateLabel: { fontSize: 14, color: colors.ink },
  dateBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 50,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#A3A3A3",
    backgroundColor: colors.white,
  },
  dateValue: { fontSize: 17, color: colors.ink },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  stepper: { flexDirection: "row", alignItems: "center", gap: 12 },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  stepBtnText: { fontSize: 20, color: colors.ink },
  courtVal: { fontSize: 22, color: colors.ink, minWidth: 24, textAlign: "center" },
  selectAllLink: { fontSize: 13, color: colors.ink, textDecorationLine: "underline" },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  searchInput: {
    flex: 1,
    minHeight: 40,
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  playerList: { gap: 8 },
  playerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.divider,
    backgroundColor: colors.canvas,
  },
  playerRowSelected: {
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    boxShadow: hardShadow(2),
  },
  playerName: { flex: 1, fontSize: 15, color: colors.ink },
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
  checkBoxActive: { backgroundColor: colors.ink },
  checkMark: { fontSize: 14, color: colors.accent },
  pairsList: { gap: 8 },
  pairChip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.accentSoft,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  pairText: { fontSize: 14, color: colors.ink },
  removeText: { fontSize: 18, color: colors.ink },
  chipGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pickChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  pickChipActive: { backgroundColor: colors.accent, borderWidth: borders.default },
  pickChipText: { fontSize: 13, color: colors.ink },
});
