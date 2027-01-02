import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { ApiClientError } from "@relly/api-client";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import {
  BackButton,
  BoltIcon,
  Button,
  CalendarIcon,
  Card,
  GroupsIcon,
  PlayerAvatar,
  RellyText,
  Screen,
  TextField,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

type WizardStep = 1 | 2 | 3;

function formatToday(): string {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${mm}/${dd}/${now.getFullYear()}`;
}

/**
 * 1:1 match of `apps/web/src/app/(app)/g/[groupId]/sessions/new/page.tsx` (`15-session-new.png`):
 * - Step 1 of 3: `CHOOSE SESSION FORMAT` with `PREDETERMINED MATCHMAKING` card (lime bolt badge +
 *   black `Start Matchmaking →`) and `OPEN PLAY` card (sky groups badge + Session Date + black `Start Open Play →`)
 * - Step 2 of 3: Attendance selection (`WHO'S PLAYING?`)
 * - Step 3 of 3: Court count & optional name (`COURTS & LAUNCH`)
 */
export default function NewSessionScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const router = useRouter();
  const { api } = useAuth();
  const queryClient = useQueryClient();

  const [step, setStep] = useState<WizardStep>(1);
  const [name, setName] = useState("");
  const [courtCount, setCourtCount] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const dashboardQuery = useQuery({
    queryKey: ["group", groupId],
    queryFn: () => api.groups.get(groupId),
    enabled: Boolean(groupId),
  });

  const roster = dashboardQuery.data?.roster ?? [];

  useEffect(() => {
    if (roster.length > 0 && selectedIds.length === 0) {
      setSelectedIds(roster.map((p) => p.id));
      setCourtCount(Math.max(1, Math.min(6, Math.floor(roster.length / 4))));
    }
  }, [roster, selectedIds.length]);

  const startOpenPlay = useMutation({
    mutationFn: async () => {
      const res = await api.openPlay.start(groupId, {
        name: name.trim() || undefined,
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
      setError(err instanceof ApiClientError ? err.message : "Could not start Open Play.");
    },
  });

  const startStructured = useMutation({
    mutationFn: async () => {
      const res = await api.sessions.start(groupId, {
        name: name.trim() || undefined,
        courtCount,
        playerIds: selectedIds,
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

  return (
    <Screen>
      {/* Top Bar: < Group  |  Step N of 3 */}
      <View style={styles.topBar}>
        <BackButton
          label={step === 1 ? "Group" : "Back"}
          onPress={() => {
            if (step > 1) setStep((s) => (s - 1) as WizardStep);
            else router.back();
          }}
        />
        <View style={styles.stepPill}>
          <RellyText variant="extrabold" style={styles.stepPillText}>
            Step {step} of 3
          </RellyText>
        </View>
      </View>

      {error ? (
        <View style={styles.alert}>
          <RellyText variant="bold" style={styles.alertText}>
            {error}
          </RellyText>
        </View>
      ) : null}

      {step === 1 ? (
        <>
          <RellyText variant="display" style={styles.title}>
            CHOOSE SESSION FORMAT
          </RellyText>

          {/* Card 1: PREDETERMINED MATCHMAKING */}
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

          {/* Card 2: OPEN PLAY */}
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

      {step === 2 ? (
        <>
          <RellyText variant="display" style={styles.title}>
            WHO'S PLAYING?
          </RellyText>

          <Card style={styles.formatCard}>
            <RellyText variant="extrabold" style={styles.subLabel}>
              {selectedIds.length} of {roster.length} players selected
            </RellyText>
            <View style={styles.playerList}>
              {roster.map((player) => {
                const active = selectedIds.includes(player.id);
                return (
                  <Pressable
                    key={player.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: active }}
                    onPress={() => togglePlayer(player.id)}
                  >
                    <View style={[styles.playerRow, active && styles.playerRowActive]}>
                      <PlayerAvatar name={player.name} color={player.avatarColor} size={34} />
                      <RellyText
                        variant="extrabold"
                        style={[styles.playerName, active && styles.playerNameActive]}
                      >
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
            <Button
              label="Next: Courts →"
              size="lg"
              disabled={selectedIds.length < 2}
              onPress={() => setStep(3)}
            />
          </Card>
        </>
      ) : null}

      {step === 3 ? (
        <>
          <RellyText variant="display" style={styles.title}>
            COURTS & LAUNCH
          </RellyText>

          <Card style={styles.formatCard}>
            <TextField
              label="Session name (optional)"
              value={name}
              onChangeText={setName}
              placeholder="Sunday Morning Courts"
            />
            <View style={styles.dateGroup}>
              <RellyText variant="bold" style={styles.dateLabel}>
                Number of Courts
              </RellyText>
              <View style={styles.courtRow}>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <Pressable
                    key={n}
                    style={styles.flex}
                    onPress={() => setCourtCount(n)}
                  >
                    <View style={[styles.courtChip, courtCount === n && styles.courtChipActive]}>
                      <RellyText
                        variant="extrabold"
                        style={[
                          styles.courtChipText,
                          courtCount === n && styles.courtChipTextActive,
                        ]}
                      >
                        {n}
                      </RellyText>
                    </View>
                  </Pressable>
                ))}
              </View>
            </View>
            <Button
              label="Start Session →"
              size="lg"
              loading={startStructured.isPending}
              onPress={() => {
                setError(null);
                startStructured.mutate();
              }}
            />
          </Card>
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
  stepPillText: {
    fontSize: 13,
    color: colors.ink,
  },
  title: {
    fontSize: 34,
    lineHeight: 36,
    color: colors.ink,
  },
  alert: {
    backgroundColor: colors.danger,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    padding: spacing.md,
  },
  alertText: {
    fontSize: 14,
    color: colors.ink,
    textAlign: "center",
  },
  formatCard: {
    gap: 14,
    borderRadius: 20,
    padding: 18,
  },
  cardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: borders.default,
    borderColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: {
    flex: 1,
    fontSize: 22,
    lineHeight: 24,
    color: colors.ink,
  },
  cardDesc: {
    fontSize: 14,
    color: colors.mutedStrong,
  },
  dateGroup: {
    gap: 6,
  },
  dateLabel: {
    fontSize: 14,
    color: colors.ink,
  },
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
  dateValue: {
    fontSize: 17,
    color: colors.ink,
  },
  subLabel: {
    fontSize: 14,
    color: colors.mutedStrong,
  },
  playerList: {
    gap: 8,
  },
  playerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 10,
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  playerRowActive: {
    backgroundColor: colors.accentSoft,
  },
  playerName: {
    flex: 1,
    fontSize: 15,
    color: colors.ink,
  },
  playerNameActive: {
    color: colors.ink,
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
  checkBoxActive: {
    backgroundColor: colors.ink,
  },
  checkMark: {
    fontSize: 14,
    color: colors.accent,
  },
  flex: { flex: 1 },
  courtRow: {
    flexDirection: "row",
    gap: 8,
  },
  courtChip: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  courtChipActive: {
    backgroundColor: colors.ink,
  },
  courtChipText: {
    fontSize: 16,
    color: colors.ink,
  },
  courtChipTextActive: {
    color: colors.accent,
  },
});
