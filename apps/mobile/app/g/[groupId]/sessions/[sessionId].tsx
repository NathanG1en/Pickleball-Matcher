import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useQuery } from "@tanstack/react-query";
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
import { useSessionSaves } from "@/hooks/use-offline-scores";
import { useAuth } from "@/lib/auth-context";
import { reviveSnapshot } from "@/lib/live-session";
import { unsavedDrafts } from "@/lib/live-drafts";
import { loadScoreDrafts, saveScoreDrafts, type SessionScoreDraftMap } from "@/lib/score-drafts";

const NO_DRAFTS: SessionScoreDraftMap = {};

export default function LiveSessionScreen() {
  const { groupId, sessionId } = useLocalSearchParams<{
    groupId: string;
    sessionId: string;
  }>();
  const router = useRouter();
  const { api, account } = useAuth();
  const accountId = account?.id;

  /** Null until this phone's stored drafts are read, so they are never overwritten by an empty list. */
  const [storedDrafts, setStoredDrafts] = useState<SessionScoreDraftMap | null>(null);
  const drafts = storedDrafts ?? NO_DRAFTS;
  const [keepAwake] = useState(false);
  const saves = useSessionSaves(sessionId);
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
    if (!sessionId || !accountId) return;
    void loadScoreDrafts(accountId, sessionId).then((loaded) => setStoredDrafts((typed) => ({ ...loaded, ...typed })));
  }, [accountId, sessionId]);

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

  const hasUnsaved = Object.values(drafts).some((draft) => draft.team1 !== "" || draft.team2 !== "");
  useEffect(() => {
    if (!hasUnsaved) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      Alert.alert(
        "Unsaved Scores",
        "Your score drafts are saved locally on this device. Leave this screen?",
        [
          { text: "Stay", style: "cancel" },
          { text: "Leave", onPress: () => router.back() },
        ],
      );
      return true;
    });
    return () => sub.remove();
  }, [hasUnsaved, router]);

  const changeDrafts = useCallback(
    (change: (current: SessionScoreDraftMap) => SessionScoreDraftMap) => setStoredDrafts((current) => change(current ?? NO_DRAFTS)),
    [],
  );

  // A queued round may reach the server while this screen is closed, so its drafts go when it loads.
  const unsaved = data && storedDrafts ? unsavedDrafts(storedDrafts, data.startedRounds) : storedDrafts;
  if (unsaved !== storedDrafts) setStoredDrafts(unsaved);

  useEffect(() => {
    if (storedDrafts && accountId) void saveScoreDrafts(accountId, sessionId, storedDrafts);
  }, [storedDrafts, accountId, sessionId]);

  const liveSnapshot = useMemo(
    () => (data && session?.type !== "open_play" && session?.status !== "completed" ? reviveSnapshot(data) : null),
    [data, session?.type, session?.status],
  );

  if (data && session?.type === "open_play") {
    return <OpenPlaySessionView groupId={groupId} data={data} saves={saves} />;
  }

  if (data && session?.status === "completed") {
    return <RegularSessionSummary groupId={groupId} data={data} />;
  }

  if (liveSnapshot) {
    return (
      <StructuredLiveView
        groupId={groupId}
        snapshot={liveSnapshot}
        saves={saves}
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
