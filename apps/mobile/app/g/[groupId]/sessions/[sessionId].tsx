import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, BackHandler, StyleSheet, View } from "react-native";

import type { SessionSnapshotResponse } from "@relly/api-client";
import { colors, spacing } from "@relly/design-tokens";
import { StructuredLiveView } from "@/components/sessions/live/structured-live-view";
import { OpenPlaySessionView } from "@/components/sessions/open-play/open-play-session-view";
import { RegularSessionSummary } from "@/components/sessions/summary/regular-session-summary";
import { BackButton, PageHeader, RellyText, Screen } from "@/components/ui";
import { useForegroundRefetchInterval } from "@/hooks/use-foreground-polling";
import { useNetworkStatus } from "@/hooks/use-network-status";
import { useAuth } from "@/lib/auth-context";
import { reviveSnapshot } from "@/lib/live-session";
import { flushOfflineQueue } from "@/lib/offline-queue";
import {
  clearScoreDrafts,
  loadScoreDrafts,
  saveScoreDrafts,
  type SessionScoreDraftMap,
} from "@/lib/score-drafts";

export default function LiveSessionScreen() {
  const { groupId, sessionId } = useLocalSearchParams<{
    groupId: string;
    sessionId: string;
  }>();
  const router = useRouter();
  const { api } = useAuth();
  const queryClient = useQueryClient();

  const [drafts, setDrafts] = useState<SessionScoreDraftMap>({});
  const [keepAwake] = useState(false);
  const { isOnline } = useNetworkStatus();
  const [isActive, setIsActive] = useState(true);
  const refetchInterval = useForegroundRefetchInterval(isActive, 5_000);

  const snapshotQuery = useQuery({
    queryKey: ["session", groupId, sessionId],
    queryFn: () => api.sessions.get<SessionSnapshotResponse>(groupId, sessionId),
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

  const changeDrafts = useCallback(
    (change: (current: SessionScoreDraftMap) => SessionScoreDraftMap) => {
      setDrafts((current) => {
        const next = change(current);
        if (sessionId) {
          if (Object.keys(next).length === 0) void clearScoreDrafts(sessionId);
          else void saveScoreDrafts(sessionId, next);
        }
        return next;
      });
    },
    [sessionId],
  );

  const liveSnapshot = useMemo(
    () => (data && session?.type !== "open_play" && session?.status !== "completed" ? reviveSnapshot(data) : null),
    [data, session?.type, session?.status],
  );

  if (data && session?.type === "open_play") {
    return <OpenPlaySessionView groupId={groupId} data={data} />;
  }

  if (data && session?.status === "completed") {
    return <RegularSessionSummary groupId={groupId} data={data} />;
  }

  if (liveSnapshot) {
    return (
      <StructuredLiveView
        groupId={groupId}
        snapshot={liveSnapshot}
        isOnline={isOnline}
        drafts={drafts}
        changeDrafts={changeDrafts}
      />
    );
  }

  return (
    <Screen>
      <PageHeader>
        <BackButton label="Group" onPress={() => router.back()} />
      </PageHeader>
      <View style={styles.center}>
        {snapshotQuery.isError ? (
          <RellyText variant="bold" style={styles.errorText}>
            Couldn&apos;t load this session.
          </RellyText>
        ) : (
          <ActivityIndicator size="large" color={colors.ink} />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { paddingVertical: spacing.xxl, alignItems: "center" },
  errorText: { fontSize: 14, color: colors.ink },
});
