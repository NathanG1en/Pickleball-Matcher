import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Pressable,
  Share,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from "react-native";

import { ApiClientError } from "@relly/api-client";
import type {
  AttendanceRecord,
  PlayerRecord,
  SessionGame,
  SessionRecord,
  StartedRoundRecord,
} from "@relly/core";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import {
  BackButton,
  BottomSheet,
  Button,
  Card,
  MobileScrollIconButton,
  PageHeader,
  PlayerAvatar,
  RellyText,
  Screen,
  SettingsIcon,
} from "@/components/ui";
import { OpenPlayLiveView } from "@/components/sessions/open-play-live-view";
import { SessionSummaryView } from "@/components/sessions/session-summary-view";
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
import { hardShadow } from "@/lib/hard-shadow";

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
  const router = useRouter();
  const { api, account } = useAuth();
  const queryClient = useQueryClient();

  const [drafts, setDrafts] = useState<SessionScoreDraftMap>({});
  const [error, setError] = useState<string | null>(null);
  const [keepAwake, setKeepAwake] = useState(false);
  const [sessionSettingsOpen, setSessionSettingsOpen] = useState(false);
  const [sessionSettingsTab, setSessionSettingsTab] = useState<
    "Attendance" | "Courts" | "Partners" | "Prefs"
  >("Attendance");
  const [sessionOverflowOpen, setSessionOverflowOpen] = useState(false);
  const { isOnline } = useNetworkStatus();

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

  const sessionActive = session ? session.status === "active" : isActive;
  if (sessionActive !== isActive) setIsActive(sessionActive);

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

  const completedRounds = useMemo(
    () =>
      [...(data?.startedRounds ?? [])]
        .filter((r) => r.round.status === "completed")
        .reverse(),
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

  const joinOpenPlaySelf = useMutation({
    mutationFn: () => api.openPlay.join(groupId, sessionId),
    onSuccess: () => invalidateAll(),
  });

  const addPlayerToOpenPlay = useMutation({
    mutationFn: (playerId: string) => api.openPlay.addPlayer(groupId, sessionId, { playerId }),
    onSuccess: () => invalidateAll(),
  });

  const addGuestToOpenPlay = useMutation({
    mutationFn: async (input: { name: string; gender: "male" | "female" }) => {
      const created = await api.groups.addPlayer(groupId, input);
      await api.openPlay.addPlayer(groupId, sessionId, { playerId: created.player.id });
    },
    onSuccess: () => invalidateAll(),
  });

  const recordOpenPlayGame = useMutation({
    mutationFn: (input: {
      team1Ids: string[];
      team2Ids: string[];
      team1Score: number;
      team2Score: number;
    }) =>
      api.openPlay.submitGame(groupId, sessionId, {
        team1PlayerIds: input.team1Ids,
        team2PlayerIds: input.team2Ids,
        team1Score: input.team1Score,
        team2Score: input.team2Score,
      }),
    onSuccess: () => {
      setError(null);
      invalidateAll();
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Could not log game.");
    },
  });

  if (data && session && session.status === "completed") {
    return (
      <SessionSummaryView
        groupId={groupId}
        session={session}
        players={data.players}
        startedRounds={data.startedRounds}
        games={data.games ?? []}
        viewerAccountId={account?.id ?? null}
      />
    );
  }

  if (data && session && session.type === "open_play" && session.status === "active") {
    return (
      <OpenPlayLiveView
        session={session}
        players={data.players}
        attendance={data.attendance}
        games={data.games ?? []}
        viewerAccountId={account?.id ?? null}
        keepAwake={keepAwake}
        onToggleKeepAwake={() => setKeepAwake((v) => !v)}
        onJoinSelf={() => joinOpenPlaySelf.mutate()}
        onAddPlayerToSession={(playerId) => addPlayerToOpenPlay.mutate(playerId)}
        onAddGuest={(input) => addGuestToOpenPlay.mutate(input)}
        onRecordGame={(input) => recordOpenPlayGame.mutate(input)}
        onEndSession={() => endSession.mutate()}
        submittingGame={recordOpenPlayGame.isPending}
        endingSession={endSession.isPending}
      />
    );
  }

  return (
    <Screen
      scrollHeader={
        session
          ? {
              align: "center",
              onBack: () => router.back(),
              backLabel: "Back to group",
              title:
                session.currentRoundNumber > 0
                  ? `Round ${session.currentRoundNumber}`
                  : session.name || "Session",
              rightSlot: (
                <>
                  <MobileScrollIconButton
                    accessibilityLabel="Open session settings"
                    onPress={() => setSessionSettingsOpen(true)}
                  >
                    <SettingsIcon size={16} color={colors.ink} />
                  </MobileScrollIconButton>
                  <MobileScrollIconButton
                    accessibilityLabel="Open session options"
                    onPress={() => setSessionOverflowOpen(true)}
                  >
                    <RellyText variant="extrabold" style={styles.headerMoreText}>
                      ···
                    </RellyText>
                  </MobileScrollIconButton>
                </>
              ),
            }
          : undefined
      }
    >
      <PageHeader style={styles.topRow}>
        <BackButton label="Group" />
        <View style={styles.topActions}>
          {session?.status === "active" ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Session settings"
              onPress={() => setSessionSettingsOpen(true)}
            >
              {({ pressed }) => (
                <View
                  style={[
                    styles.headerIconBtn,
                    {
                      boxShadow: pressed ? hardShadow(1) : hardShadow(2),
                      transform: pressed
                        ? [{ translateX: 1 }, { translateY: 1 }]
                        : [{ translateX: 0 }, { translateY: 0 }],
                    },
                  ]}
                >
                  <SettingsIcon size={18} color={colors.ink} />
                </View>
              )}
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Session options"
            onPress={() => setSessionOverflowOpen(true)}
          >
            {({ pressed }) => (
              <View
                style={[
                  styles.headerIconBtn,
                  {
                    boxShadow: pressed ? hardShadow(1) : hardShadow(2),
                    transform: pressed
                      ? [{ translateX: 1 }, { translateY: 1 }]
                      : [{ translateX: 0 }, { translateY: 0 }],
                  },
                ]}
              >
                <RellyText variant="extrabold" style={styles.headerMoreText}>
                  ···
                </RellyText>
              </View>
            )}
          </Pressable>
        </View>
      </PageHeader>

      {!isOnline ? (
        <Card style={styles.warningCard}>
          <RellyText variant="bold" style={styles.warningText}>
            Offline — score drafts are saved locally.
          </RellyText>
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
            <View style={styles.statusRow}>
              <View
                style={[
                  styles.statusPill,
                  session.status === "active" && styles.statusPillLive,
                ]}
              >
                <RellyText variant="extrabold" style={styles.statusText}>
                  {session.status === "active" ? "LIVE" : "COMPLETED"}
                </RellyText>
              </View>
              {session.type !== "open_play" ? (
                <RellyText variant="mono" style={styles.roundCounter}>
                  ROUND {session.currentRoundNumber}
                </RellyText>
              ) : (
                <RellyText variant="bold" style={styles.meta}>
                  Open Play
                </RellyText>
              )}
            </View>
            <RellyText variant="display" style={styles.title}>
              {(
                session.name ||
                (session.type === "open_play" ? "Open Play" : "Live Session")
              ).toUpperCase()}
            </RellyText>
          </View>

          {error ? (
            <Card style={styles.warningCard}>
              <RellyText variant="bold" style={styles.warningText}>
                {error}
              </RellyText>
            </Card>
          ) : null}

          {session.type === "open_play" ? (
            <>
              {session.status === "active" ? (
                <Card style={styles.card}>
                  <RellyText variant="display" style={styles.sectionTitle}>
                    LOG GAME
                  </RellyText>

                  <RellyText variant="extrabold" style={styles.teamHeading}>
                    TEAM 1 ({opTeam1.length}/2)
                  </RellyText>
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
                        <RellyText variant="bold" style={styles.chipText}>
                          {p.name}
                        </RellyText>
                      </Pressable>
                    ))}
                  </View>

                  <RellyText variant="extrabold" style={styles.teamHeading}>
                    TEAM 2 ({opTeam2.length}/2)
                  </RellyText>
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
                        <RellyText variant="bold" style={styles.chipText}>
                          {p.name}
                        </RellyText>
                      </Pressable>
                    ))}
                  </View>

                  <View style={styles.scoreRow}>
                    <TextInput
                      style={styles.scoreInput}
                      keyboardType="number-pad"
                      placeholder="0"
                      placeholderTextColor={colors.muted}
                      value={opScore1}
                      onChangeText={(v) => setOpScore1(v.replace(/[^0-9]/g, "").slice(0, 2))}
                    />
                    <RellyText variant="display" style={styles.vs}>
                      VS
                    </RellyText>
                    <TextInput
                      style={styles.scoreInput}
                      keyboardType="number-pad"
                      placeholder="0"
                      placeholderTextColor={colors.muted}
                      value={opScore2}
                      onChangeText={(v) => setOpScore2(v.replace(/[^0-9]/g, "").slice(0, 2))}
                    />
                  </View>

                  <Button
                    label="Save Game"
                    size="lg"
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
                  <Card key={entry.game.id} style={styles.courtCard}>
                    <RellyText variant="mono" style={styles.courtBadgeText}>
                      GAME {(data?.games?.length ?? 0) - idx}
                    </RellyText>
                    <View style={styles.teamRow}>
                      <View style={[styles.teamBox, styles.team1Box]}>
                        <RellyText variant="bold" style={styles.teamNames}>
                          {t1Names}
                        </RellyText>
                      </View>
                      <View style={styles.scoreBadge}>
                        <RellyText variant="mono" style={styles.scoreBadgeText}>
                          {entry.game.team1Score ?? "-"}
                        </RellyText>
                      </View>
                    </View>
                    <View style={styles.teamRow}>
                      <View style={[styles.teamBox, styles.team2Box]}>
                        <RellyText variant="bold" style={styles.teamNames}>
                          {t2Names}
                        </RellyText>
                      </View>
                      <View style={styles.scoreBadge}>
                        <RellyText variant="mono" style={styles.scoreBadgeText}>
                          {entry.game.team2Score ?? "-"}
                        </RellyText>
                      </View>
                    </View>
                  </Card>
                );
              })}
            </>
          ) : (
            <>
              {activeRound ? (
                <View style={styles.roundSection}>
                  {activeRound.matches.map((match) => {
                    const mPlayers = activeRound.matchPlayers.filter(
                      (mp) => mp.matchId === match.id,
                    );
                    const t1Players = mPlayers
                      .filter((mp) => mp.team === 1)
                      .map((mp) => playerMap.get(mp.playerId))
                      .filter((p): p is PlayerRecord => Boolean(p));
                    const t2Players = mPlayers
                      .filter((mp) => mp.team === 2)
                      .map((mp) => playerMap.get(mp.playerId))
                      .filter((p): p is PlayerRecord => Boolean(p));
                    const draft = drafts[match.id];
                    const score1 =
                      draft?.team1 ?? (match.team1Score !== null ? String(match.team1Score) : "");
                    const score2 =
                      draft?.team2 ?? (match.team2Score !== null ? String(match.team2Score) : "");

                    return (
                      <Card key={match.id} style={styles.courtCard}>
                        <View style={styles.courtHeader}>
                          <View style={styles.courtBadge}>
                            <RellyText variant="display" style={styles.courtBadgeTitle}>
                              COURT {match.courtNumber}
                            </RellyText>
                          </View>
                        </View>

                        <View style={styles.teamRow}>
                          <View style={[styles.teamBox, styles.team1Box]}>
                            <View style={styles.avatarStack}>
                              {t1Players.map((p) => (
                                <PlayerAvatar
                                  key={p.id}
                                  name={p.name}
                                  color={p.avatarColor}
                                  size={26}
                                />
                              ))}
                            </View>
                            <RellyText variant="bold" style={styles.teamNames} numberOfLines={2}>
                              {t1Players.map((p) => p.name).join(" & ")}
                            </RellyText>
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
                            <View style={styles.avatarStack}>
                              {t2Players.map((p) => (
                                <PlayerAvatar
                                  key={p.id}
                                  name={p.name}
                                  color={p.avatarColor}
                                  size={26}
                                />
                              ))}
                            </View>
                            <RellyText variant="bold" style={styles.teamNames} numberOfLines={2}>
                              {t2Players.map((p) => p.name).join(" & ")}
                            </RellyText>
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
                    <Card tone="white" style={styles.sitCard}>
                      <RellyText variant="extrabold" style={styles.teamHeading}>
                        SITTING OUT
                      </RellyText>
                      <View style={styles.chipGrid}>
                        {activeRound.sits.map((s) => {
                          const p = playerMap.get(s.playerId);
                          return (
                            <View key={s.playerId} style={styles.sitChip}>
                              {p ? (
                                <PlayerAvatar name={p.name} color={p.avatarColor} size={22} />
                              ) : null}
                              <RellyText variant="bold" style={styles.chipText}>
                                {p?.name ?? "Player"}
                              </RellyText>
                            </View>
                          );
                        })}
                      </View>
                    </Card>
                  ) : null}

                  <Button
                    label="Complete Round"
                    size="lg"
                    loading={completeRound.isPending}
                    onPress={() => completeRound.mutate(activeRound)}
                  />
                  <Button
                    label="Undo Latest Round"
                    variant="secondary"
                    size="sm"
                    loading={undoRound.isPending}
                    onPress={() => undoRound.mutate()}
                  />
                </View>
              ) : session.status === "active" ? (
                <Card style={styles.card}>
                  <RellyText variant="display" style={styles.sectionTitle}>
                    READY FOR NEXT ROUND
                  </RellyText>
                  <Button
                    label="Generate & Start Round"
                    size="lg"
                    loading={startNextRound.isPending}
                    onPress={() => startNextRound.mutate()}
                  />
                </Card>
              ) : null}

              {completedRounds.length > 0 ? (
                <View style={styles.roundSection}>
                  <RellyText variant="display" style={styles.sectionTitle}>
                    COMPLETED ROUNDS
                  </RellyText>
                  {completedRounds.map((cr) => (
                    <Card key={cr.round.id} style={styles.courtCard}>
                      <RellyText variant="mono" style={styles.courtBadgeText}>
                        ROUND {cr.round.roundNumber}
                      </RellyText>
                      {cr.matches.map((match) => {
                        const mp = cr.matchPlayers.filter((item) => item.matchId === match.id);
                        const t1 = mp
                          .filter((item) => item.team === 1)
                          .map((item) => playerMap.get(item.playerId)?.name ?? "Player")
                          .join(" & ");
                        const t2 = mp
                          .filter((item) => item.team === 2)
                          .map((item) => playerMap.get(item.playerId)?.name ?? "Player")
                          .join(" & ");
                        return (
                          <View key={match.id} style={styles.completedRow}>
                            <RellyText variant="body" style={styles.completedText} numberOfLines={1}>
                              C{match.courtNumber}: {t1} vs {t2}
                            </RellyText>
                            <RellyText variant="mono" style={styles.completedScore}>
                              {match.team1Score ?? "-"}-{match.team2Score ?? "-"}
                            </RellyText>
                          </View>
                        );
                      })}
                    </Card>
                  ))}
                </View>
              ) : null}
            </>
          )}
        </>
      ) : null}

      {/* 4-Tab Session Settings BottomSheet (`docs/pages/sessions.md`) */}
      <BottomSheet
        visible={sessionSettingsOpen}
        onClose={() => setSessionSettingsOpen(false)}
        title="SESSION SETTINGS"
        subtitle={`${presentPlayers.length} present · ${session?.courtCount ?? 1} ${
          (session?.courtCount ?? 1) === 1 ? "court" : "courts"
        }`}
        footer={<Button label="Done" size="lg" onPress={() => setSessionSettingsOpen(false)} />}
      >
        <View style={styles.underlineTabs}>
          {(["Attendance", "Courts", "Partners", "Prefs"] as const).map((t) => {
            const active = sessionSettingsTab === t;
            return (
              <Pressable
                key={t}
                style={styles.flex}
                onPress={() => setSessionSettingsTab(t)}
                accessibilityRole="tab"
              >
                <View style={[styles.underlineTab, active && styles.underlineTabActive]}>
                  <RellyText
                    variant={active ? "extrabold" : "bold"}
                    style={[styles.underlineText, !active && styles.underlineTextMuted]}
                  >
                    {t}
                  </RellyText>
                </View>
              </Pressable>
            );
          })}
        </View>

        {sessionSettingsTab === "Attendance" ? (
          <View style={styles.sheetStack}>
            <RellyText variant="extrabold" style={styles.teamHeading}>
              PRESENT ({presentPlayers.length})
            </RellyText>
            {presentPlayers.map((p) => (
              <View key={p.id} style={styles.attendanceRow}>
                <PlayerAvatar name={p.name} color={p.avatarColor ?? null} size={32} />
                <RellyText variant="bold" style={styles.completedText}>
                  {p.name}
                </RellyText>
                <View style={styles.presentBadge}>
                  <RellyText variant="extrabold" style={styles.presentBadgeText}>
                    Present
                  </RellyText>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {sessionSettingsTab === "Courts" ? (
          <View style={styles.sheetStack}>
            <RellyText variant="bold" style={styles.completedText}>
              Active Courts: {session?.courtCount ?? 1}
            </RellyText>
            <RellyText variant="body" style={styles.teamHeading}>
              {presentPlayers.length} present players · {(session?.courtCount ?? 1) * 4} court spots
            </RellyText>
          </View>
        ) : null}

        {sessionSettingsTab === "Partners" ? (
          <View style={styles.sheetStack}>
            <RellyText variant="body" style={styles.teamHeading}>
              Stay Together pairs keep two friends partnered across rounds.
            </RellyText>
          </View>
        ) : null}

        {sessionSettingsTab === "Prefs" ? (
          <View style={styles.sheetStack}>
            <View style={styles.prefRow}>
              <View style={styles.flex}>
                <RellyText variant="bold" style={styles.completedText}>
                  Keep Screen Awake
                </RellyText>
                <RellyText variant="body" style={styles.teamHeading}>
                  Prevent phone sleep while scoring courtside
                </RellyText>
              </View>
              <Switch
                value={keepAwake}
                onValueChange={setKeepAwake}
                trackColor={{ false: colors.divider, true: colors.ink }}
                thumbColor={keepAwake ? colors.accent : colors.white}
              />
            </View>
          </View>
        ) : null}
      </BottomSheet>

      {/* `···` Live Session Options BottomSheet */}
      <BottomSheet
        visible={sessionOverflowOpen}
        onClose={() => setSessionOverflowOpen(false)}
        title="SESSION OPTIONS"
      >
        <Button
          label="Session Settings"
          variant="secondary"
          onPress={() => {
            setSessionOverflowOpen(false);
            setSessionSettingsOpen(true);
          }}
        />
        <Button
          label="Share Session Link"
          variant="secondary"
          onPress={() => {
            setSessionOverflowOpen(false);
            void Share.share({
              message: `Follow our live session on Relly: https://relly.app/g/${groupId}/sessions/${sessionId}`,
            });
          }}
        />
        {activeRound ? (
          <Button
            label="Undo Latest Round"
            variant="secondary"
            loading={undoRound.isPending}
            onPress={() => {
              setSessionOverflowOpen(false);
              undoRound.mutate();
            }}
          />
        ) : null}
        {session?.status === "active" ? (
          <Button
            label="End Session"
            variant="danger"
            loading={endSession.isPending}
            onPress={() => {
              setSessionOverflowOpen(false);
              confirmEndSession();
            }}
          />
        ) : null}
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  topActions: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  center: { paddingVertical: spacing.xxl, alignItems: "center" },
  headerBlock: { gap: 4 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  statusPill: {
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  statusPillLive: { backgroundColor: colors.accent },
  statusText: { fontSize: 11, color: colors.ink, letterSpacing: 0.6 },
  roundCounter: { fontSize: 13, color: colors.mutedStrong },
  title: { fontSize: 32, lineHeight: 34, color: colors.ink },
  meta: { fontSize: 13, color: colors.mutedStrong },
  warningCard: { backgroundColor: colors.warning },
  warningText: { fontSize: 14, color: colors.ink },
  card: { gap: spacing.md },
  roundSection: { gap: spacing.md },
  sectionTitle: { fontSize: 22, color: colors.ink },
  courtCard: { gap: spacing.sm },
  courtHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  courtBadge: {
    backgroundColor: colors.ink,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  courtBadgeTitle: { fontSize: 15, color: colors.accent, letterSpacing: 0.6 },
  courtBadgeText: { fontSize: 12, color: colors.mutedStrong },
  teamRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  teamBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
  },
  team1Box: { backgroundColor: colors.team1 },
  team2Box: { backgroundColor: colors.team2 },
  avatarStack: { flexDirection: "row", gap: 4 },
  teamNames: { flex: 1, fontSize: 14, color: colors.ink },
  scoreRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.md },
  scoreInput: {
    width: 64,
    minHeight: 50,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    textAlign: "center",
    fontFamily: "JetBrainsMono_800ExtraBold",
    fontSize: 22,
    color: colors.ink,
  },
  scoreBadge: {
    width: 52,
    minHeight: 44,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  scoreBadgeText: { fontSize: 18, color: colors.ink },
  vs: { fontSize: 20, color: colors.ink },
  teamHeading: { fontSize: 12, color: colors.mutedStrong, letterSpacing: 0.6 },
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
  chipText: { fontSize: 13, color: colors.ink },
  sitCard: { gap: spacing.xs },
  sitChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
  },
  completedRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  completedText: { flex: 1, fontSize: 13, color: colors.ink },
  completedScore: { fontSize: 14, color: colors.ink },
  headerIconBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  headerMoreText: { fontSize: 18, color: colors.ink },
  flex: { flex: 1 },
  underlineTabs: {
    flexDirection: "row",
    borderBottomWidth: 1.5,
    borderBottomColor: colors.divider,
  },
  underlineTab: {
    paddingVertical: 10,
    alignItems: "center",
    borderBottomWidth: 3,
    borderBottomColor: "transparent",
  },
  underlineTabActive: { borderBottomColor: colors.ink },
  underlineText: { fontSize: 13, color: colors.ink },
  underlineTextMuted: { color: colors.mutedStrong },
  sheetStack: { gap: 10, paddingTop: 4 },
  attendanceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  presentBadge: {
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  presentBadgeText: { fontSize: 11, color: colors.ink },
  prefRow: { flexDirection: "row", alignItems: "center", gap: 12 },
});
