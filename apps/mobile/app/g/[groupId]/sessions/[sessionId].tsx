import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { RellyText as Text } from "@/components/ui/relly-text";

import { ApiClientError } from "@relly/api-client";
import type {
  AttendanceRecord,
  PlayerRecord,
  SessionGame,
  SessionRecord,
  StartedRoundRecord,
} from "@relly/core";
import { borders, colors, radii, spacing, typography } from "@relly/design-tokens";
import { BackButton, Button, Card, Screen } from "@/components/ui";
import { useForegroundRefetchInterval } from "@/hooks/use-foreground-polling";
import { useNetworkStatus } from "@/hooks/use-network-status";
import { useAuth } from "@/lib/auth-context";
import { flushOfflineQueue } from "@/lib/offline-queue";
import {
  clearScoreDrafts,
  loadScoreDrafts,
  saveScoreDrafts,
  type SessionScoreDraftMap,
} from "@/lib/score-drafts";

interface SessionSnapshotResponse {
  readonly session: SessionRecord;
  readonly players: readonly PlayerRecord[];
  readonly attendance: readonly AttendanceRecord[];
  readonly startedRounds: readonly StartedRoundRecord[];
  readonly games?: readonly SessionGame[];
}

export default function LiveSessionScreen() {
  const { groupId, sessionId } = useLocalSearchParams<{
    groupId: string;
    sessionId: string;
  }>();
  const { api } = useAuth();
  const queryClient = useQueryClient();

  const [drafts, setDrafts] = useState<SessionScoreDraftMap>({});
  const [error, setError] = useState<string | null>(null);
  const [keepAwake, setKeepAwake] = useState(false);
  const { isOnline } = useNetworkStatus();

  // Open Play quick game state
  const [opTeam1, setOpTeam1] = useState<string[]>([]);
  const [opTeam2, setOpTeam2] = useState<string[]>([]);
  const [opScore1, setOpScore1] = useState("");
  const [opScore2, setOpScore2] = useState("");

  const [isActive, setIsActive] = useState(true);
  const refetchInterval = useForegroundRefetchInterval(isActive, 5_000);

  const snapshotQuery = useQuery({
    queryKey: ["session", groupId, sessionId],
    queryFn: () =>
      api.sessions.get(groupId, sessionId) as Promise<SessionSnapshotResponse>,
    enabled: Boolean(groupId && sessionId),
    refetchInterval,
  });

  const data = snapshotQuery.data;
  const session = data?.session;

  useEffect(() => {
    if (session) setIsActive(session.status === "active");
  }, [session]);

  useEffect(() => {
    if (!sessionId) return;
    void loadScoreDrafts(sessionId).then(setDrafts);
  }, [sessionId]);

  useEffect(() => {
    if (keepAwake) {
      void activateKeepAwakeAsync("relly-live-session");
    } else {
      void deactivateKeepAwake("relly-live-session");
    }
    return () => {
      void deactivateKeepAwake("relly-live-session");
    };
  }, [keepAwake]);

  useEffect(() => {
    if (!isOnline) return;
    void flushOfflineQueue(api).then(({ flushed }) => {
      if (flushed > 0) {
        void queryClient.invalidateQueries({ queryKey: ["session", groupId, sessionId] });
      }
    });
  }, [isOnline, api, queryClient, groupId, sessionId]);

  // Intercept Android hardware back when unsaved score drafts exist.
  useEffect(() => {
    const hasDrafts = Object.values(drafts).some((d) => d.team1 !== "" || d.team2 !== "");
    if (!hasDrafts) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      Alert.alert(
        "Unsaved Scores",
        "Your score drafts are saved locally on this device. Leave this screen?",
        [
          { text: "Stay", style: "cancel" },
          { text: "Leave", onPress: () => sub.remove() },
        ],
      );
      return true;
    });
    return () => sub.remove();
  }, [drafts]);

  const playerMap = useMemo(() => {
    const map = new Map<string, PlayerRecord>();
    for (const p of data?.players ?? []) map.set(p.id, p);
    return map;
  }, [data?.players]);

  function updateDraft(matchId: string, side: "team1" | "team2", value: string) {
    const clean = value.replace(/[^0-9]/g, "").slice(0, 2);
    setDrafts((prev) => {
      const current = prev[matchId] ?? { team1: "", team2: "" };
      const next = { ...prev, [matchId]: { ...current, [side]: clean } };
      if (sessionId) void saveScoreDrafts(sessionId, next);
      return next;
    });
  }

  function invalidateAll() {
    void queryClient.invalidateQueries({ queryKey: ["session", groupId, sessionId] });
    void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
    void queryClient.invalidateQueries({ queryKey: ["groups"] });
  }

  const startNextRound = useMutation({
    mutationFn: async () => {
      const { proposal } = await api.sessions.proposeRound(groupId, sessionId);
      await api.sessions.startRound(groupId, sessionId, {
        proposal,
        sessionVersion: session?.version,
      });
    },
    onSuccess: () => {
      setError(null);
      invalidateAll();
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Could not start round.");
    },
  });

  const completeRound = useMutation({
    mutationFn: async (round: StartedRoundRecord) => {
      const results = round.matches
        .filter((m) => m.status !== "cancelled")
        .map((match) => {
          const d = drafts[match.id];
          const t1 = d?.team1 !== undefined && d.team1 !== "" ? Number(d.team1) : match.team1Score;
          const t2 = d?.team2 !== undefined && d.team2 !== "" ? Number(d.team2) : match.team2Score;
          if (t1 === null || t1 === undefined || t2 === null || t2 === undefined) {
            throw new Error(`Enter scores for Court ${match.courtNumber}.`);
          }
          return { matchId: match.id, team1Score: t1, team2Score: t2 };
        });

      await api.sessions.completeRound(groupId, sessionId, {
        roundId: round.round.id,
        expectedVersion: round.round.version,
        results,
      });
      await clearScoreDrafts(sessionId);
      setDrafts({});
    },
    onSuccess: () => {
      setError(null);
      invalidateAll();
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Could not complete round.");
    },
  });

  const undoRound = useMutation({
    mutationFn: () => api.sessions.undoLatestRound(groupId, sessionId),
    onSuccess: () => {
      setError(null);
      invalidateAll();
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Could not undo round.");
    },
  });

  const endSession = useMutation({
    mutationFn: () =>
      session?.type === "open_play"
        ? api.openPlay.end(groupId, sessionId)
        : api.sessions.end(groupId, sessionId),
    onSuccess: () => {
      setError(null);
      invalidateAll();
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Could not end session.");
    },
  });

  const submitOpenPlayGame = useMutation({
    mutationFn: async () => {
      const s1 = Number(opScore1);
      const s2 = Number(opScore2);
      if (opTeam1.length === 0 || opTeam2.length === 0 || !opScore1 || !opScore2) {
        throw new Error("Pick both teams and enter scores.");
      }
      await api.openPlay.submitGame(groupId, sessionId, {
        team1PlayerIds: opTeam1,
        team2PlayerIds: opTeam2,
        team1Score: s1,
        team2Score: s2,
      });
    },
    onSuccess: () => {
      setError(null);
      setOpTeam1([]);
      setOpTeam2([]);
      setOpScore1("");
      setOpScore2("");
      invalidateAll();
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Could not log game.");
    },
  });

  function confirmEndSession() {
    Alert.alert("End Session", "Finish this session and lock final ratings?", [
      { text: "Cancel", style: "cancel" },
      { text: "End Session", style: "destructive", onPress: () => endSession.mutate() },
    ]);
  }

  const activeRound = useMemo(
    () => data?.startedRounds.find((r) => r.round.status === "started") ?? null,
    [data?.startedRounds],
  );

  function toggleOpenPlayTeam(playerId: string, team: 1 | 2) {
    if (team === 1) {
      setOpTeam2((prev) => prev.filter((id) => id !== playerId));
      setOpTeam1((prev) =>
        prev.includes(playerId)
          ? prev.filter((id) => id !== playerId)
          : prev.length < 2
            ? [...prev, playerId]
            : prev,
      );
    } else {
      setOpTeam1((prev) => prev.filter((id) => id !== playerId));
      setOpTeam2((prev) =>
        prev.includes(playerId)
          ? prev.filter((id) => id !== playerId)
          : prev.length < 2
            ? [...prev, playerId]
            : prev,
      );
    }
  }

  const presentPlayers = useMemo(() => {
    if (!data) return [];
    const activeIds = new Set(
      data.attendance.filter((a) => a.leftRound === null).map((a) => a.playerId),
    );
    return data.players.filter((p) => activeIds.has(p.id));
  }, [data]);

  return (
    <Screen>
      <View style={styles.topRow}>
        <BackButton label="Group" />
        <View style={styles.topActions}>
          {session?.status === "active" ? (
            <Button
              label={keepAwake ? "Awake On" : "Keep Awake"}
              variant={keepAwake ? "dark" : "secondary"}
              size="sm"
              onPress={() => setKeepAwake((v) => !v)}
            />
          ) : null}
          {session?.status === "active" ? (
            <Button
              label="End"
              variant="danger"
              size="sm"
              loading={endSession.isPending}
              onPress={confirmEndSession}
            />
          ) : null}
        </View>
      </View>

      {!isOnline ? (
        <Card style={styles.errorCard}>
          <Text style={styles.errorText}>Offline — score drafts are saved locally.</Text>
        </Card>
      ) : null}

      {snapshotQuery.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.ink} />
        </View>
      ) : null}

      {session ? (
        <>
          <View style={styles.headerBlock}>
            <Text style={styles.title}>
              {session.name || (session.type === "open_play" ? "Open Play" : "Live Session")}
            </Text>
            <Text style={styles.meta}>
              {session.status === "active" ? "Live" : "Completed"}
              {session.type !== "open_play" ? ` · Round ${session.currentRoundNumber}` : ""}
            </Text>
          </View>

          {error ? (
            <Card style={styles.errorCard}>
              <Text style={styles.errorText}>{error}</Text>
            </Card>
          ) : null}

          {session.type === "open_play" ? (
            <>
              {session.status === "active" ? (
                <Card style={styles.card}>
                  <Text style={styles.sectionTitle}>Log Game</Text>

                  <Text style={styles.teamHeading}>Team 1 ({opTeam1.length}/2)</Text>
                  <View style={styles.chipGrid}>
                    {presentPlayers.map((p) => (
                      <Pressable
                        key={`t1_${p.id}`}
                        onPress={() => toggleOpenPlayTeam(p.id, 1)}
                        style={[
                          styles.chip,
                          opTeam1.includes(p.id) && styles.chipTeam1,
                        ]}
                      >
                        <Text style={styles.chipText}>{p.name}</Text>
                      </Pressable>
                    ))}
                  </View>

                  <Text style={styles.teamHeading}>Team 2 ({opTeam2.length}/2)</Text>
                  <View style={styles.chipGrid}>
                    {presentPlayers.map((p) => (
                      <Pressable
                        key={`t2_${p.id}`}
                        onPress={() => toggleOpenPlayTeam(p.id, 2)}
                        style={[
                          styles.chip,
                          opTeam2.includes(p.id) && styles.chipTeam2,
                        ]}
                      >
                        <Text style={styles.chipText}>{p.name}</Text>
                      </Pressable>
                    ))}
                  </View>

                  <View style={styles.scoreRow}>
                    <TextInput
                      style={styles.scoreInput}
                      keyboardType="number-pad"
                      placeholder="T1"
                      placeholderTextColor={colors.muted}
                      value={opScore1}
                      onChangeText={(v) => setOpScore1(v.replace(/[^0-9]/g, "").slice(0, 2))}
                    />
                    <Text style={styles.vs}>–</Text>
                    <TextInput
                      style={styles.scoreInput}
                      keyboardType="number-pad"
                      placeholder="T2"
                      placeholderTextColor={colors.muted}
                      value={opScore2}
                      onChangeText={(v) => setOpScore2(v.replace(/[^0-9]/g, "").slice(0, 2))}
                    />
                  </View>

                  <Button
                    label="Save Game"
                    loading={submitOpenPlayGame.isPending}
                    onPress={() => submitOpenPlayGame.mutate()}
                  />
                </Card>
              ) : null}

              {(data?.games ?? []).map((entry, idx) => {
                const t1Names = entry.matchPlayers
                  .filter((p) => p.team === 1)
                  .map((p) => playerMap.get(p.playerId)?.name ?? "Player")
                  .join(" & ");
                const t2Names = entry.matchPlayers
                  .filter((p) => p.team === 2)
                  .map((p) => playerMap.get(p.playerId)?.name ?? "Player")
                  .join(" & ");
                return (
                  <Card key={entry.game.id} style={styles.card}>
                    <Text style={styles.meta}>Game {(data?.games?.length ?? 0) - idx}</Text>
                    <Text style={styles.matchLine}>
                      {t1Names} ({entry.game.team1Score}) vs {t2Names} ({entry.game.team2Score})
                    </Text>
                  </Card>
                );
              })}
            </>
          ) : (
            <>
              {activeRound ? (
                <View style={styles.roundSection}>
                  <Text style={styles.sectionTitle}>
                    Round {activeRound.round.roundNumber}
                  </Text>

                  {activeRound.matches.map((match) => {
                    const mPlayers = activeRound.matchPlayers.filter(
                      (mp) => mp.matchId === match.id,
                    );
                    const t1 = mPlayers
                      .filter((mp) => mp.team === 1)
                      .map((mp) => playerMap.get(mp.playerId)?.name ?? "Player")
                      .join(" & ");
                    const t2 = mPlayers
                      .filter((mp) => mp.team === 2)
                      .map((mp) => playerMap.get(mp.playerId)?.name ?? "Player")
                      .join(" & ");
                    const draft = drafts[match.id];
                    const score1 =
                      draft?.team1 ?? (match.team1Score !== null ? String(match.team1Score) : "");
                    const score2 =
                      draft?.team2 ?? (match.team2Score !== null ? String(match.team2Score) : "");

                    return (
                      <Card key={match.id} style={styles.courtCard}>
                        <Text style={styles.courtLabel}>Court {match.courtNumber}</Text>
                        <View style={styles.teamRow}>
                          <View style={[styles.teamBox, styles.team1Box]}>
                            <Text style={styles.teamNames}>{t1}</Text>
                          </View>
                          <TextInput
                            style={styles.scoreInput}
                            keyboardType="number-pad"
                            placeholder="0"
                            placeholderTextColor={colors.muted}
                            value={score1}
                            onChangeText={(v) => updateDraft(match.id, "team1", v)}
                          />
                        </View>
                        <View style={styles.teamRow}>
                          <View style={[styles.teamBox, styles.team2Box]}>
                            <Text style={styles.teamNames}>{t2}</Text>
                          </View>
                          <TextInput
                            style={styles.scoreInput}
                            keyboardType="number-pad"
                            placeholder="0"
                            placeholderTextColor={colors.muted}
                            value={score2}
                            onChangeText={(v) => updateDraft(match.id, "team2", v)}
                          />
                        </View>
                      </Card>
                    );
                  })}

                  {activeRound.sits.length > 0 ? (
                    <Card tone="white">
                      <Text style={styles.meta}>
                        Sitting:{" "}
                        {activeRound.sits
                          .map((s) => playerMap.get(s.playerId)?.name ?? "Player")
                          .join(", ")}
                      </Text>
                    </Card>
                  ) : null}

                  <Button
                    label="Complete Round"
                    loading={completeRound.isPending}
                    onPress={() => completeRound.mutate(activeRound)}
                  />
                  <Button
                    label="Undo Round"
                    variant="secondary"
                    size="sm"
                    loading={undoRound.isPending}
                    onPress={() => undoRound.mutate()}
                  />
                </View>
              ) : session.status === "active" ? (
                <Card style={styles.card}>
                  <Text style={styles.sectionTitle}>Ready for next round</Text>
                  <Button
                    label="Generate & Start Round"
                    loading={startNextRound.isPending}
                    onPress={() => startNextRound.mutate()}
                  />
                </Card>
              ) : null}
            </>
          )}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  topActions: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  center: { paddingVertical: spacing.xxl, alignItems: "center" },
  headerBlock: { gap: 2 },
  title: { fontSize: 26, fontFamily: "BarlowCondensed_800ExtraBold", color: colors.ink },
  meta: { fontSize: 14, fontFamily: "PlusJakartaSans_600SemiBold", color: colors.mutedStrong },
  errorCard: { backgroundColor: colors.warning },
  errorText: { fontSize: 14, fontFamily: "PlusJakartaSans_700Bold", color: colors.ink },
  card: { gap: spacing.md },
  roundSection: { gap: spacing.md },
  sectionTitle: { fontSize: 18, fontFamily: "BarlowCondensed_800ExtraBold", color: colors.ink },
  courtCard: { gap: spacing.sm },
  courtLabel: { fontSize: 14, fontFamily: "PlusJakartaSans_800ExtraBold", color: colors.mutedStrong },
  teamRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  teamBox: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
  },
  team1Box: { backgroundColor: colors.team1 },
  team2Box: { backgroundColor: colors.team2 },
  teamNames: { fontSize: 15, fontFamily: "PlusJakartaSans_700Bold", color: colors.ink },
  scoreRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  scoreInput: {
    fontFamily: "JetBrainsMono_700Bold",
    width: 64,
    minHeight: 48,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    textAlign: "center",
    fontSize: typography.minInputFontSize + 4,
    color: colors.ink,
  },
  vs: { fontSize: 20, fontFamily: "PlusJakartaSans_800ExtraBold", color: colors.ink },
  teamHeading: { fontSize: 13, fontFamily: "PlusJakartaSans_800ExtraBold", color: colors.ink },
  chipGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  chipTeam1: { backgroundColor: colors.team1 },
  chipTeam2: { backgroundColor: colors.team2 },
  chipText: { fontSize: 13, fontFamily: "PlusJakartaSans_700Bold", color: colors.ink },
  matchLine: { fontSize: 15, fontFamily: "PlusJakartaSans_700Bold", color: colors.ink },
});
