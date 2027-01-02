import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { ApiClientError } from "@relly/api-client";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import {
  BackButton,
  Button,
  Card,
  CheckIcon,
  PageHeader,
  RellyText,
  Screen,
  TextField,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

/**
 * Mobile weekly training plan editor matching `apps/web/src/app/g/[groupId]/training/plan/new/page.tsx`.
 */
export default function GroupWeeklyPlanEditorScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { api } = useAuth();

  const editorQuery = useQuery({
    queryKey: ["group-plan-editor", groupId],
    queryFn: () => api.groups.planEditor(groupId),
    enabled: Boolean(groupId),
  });

  const data = editorQuery.data;
  const [hydrated, setHydrated] = useState(false);
  const [title, setTitle] = useState("");
  const [focusNotes, setFocusNotes] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  if (data && !hydrated) {
    setHydrated(true);
    setTitle(data.existingPlan?.plan.title ?? `Week ${data.weekNumber} Challenge Plan`);
    setFocusNotes(data.existingPlan?.plan.focusNotes ?? "");
    setSelectedIds(data.existingPlan?.items.map((i) => i.challengeId) ?? []);
  }

  const publishMutation = useMutation({
    mutationFn: () => {
      if (!data) throw new Error("Plan editor not ready.");
      if (selectedIds.length === 0) throw new Error("Select at least one drill.");
      return api.groups.publishPlan(groupId, {
        year: data.year,
        weekNumber: data.weekNumber,
        title: title.trim() || `Week ${data.weekNumber} Challenge Plan`,
        focusNotes: focusNotes.trim() || null,
        challengeIds: selectedIds,
      });
    },
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      void queryClient.invalidateQueries({ queryKey: ["group-plan-editor", groupId] });
      router.back();
    },
    onError: (err) => {
      setError(err instanceof ApiClientError || err instanceof Error ? err.message : "Could not publish plan.");
    },
  });

  const drills = (data?.drills ?? []).filter((d) => d.participantFormat !== "individual");

  return (
    <Screen
      scrollHeader={{
        align: "center",
        onBack: () => router.back(),
        backLabel: "Back to group",
        title: "Weekly Training Plan",
      }}
    >
      <PageHeader style={styles.header}>
        <BackButton label="Group" />
        <RellyText variant="display" style={styles.title}>
          WEEKLY TRAINING PLAN
        </RellyText>
        {data ? (
          <RellyText variant="bold" style={styles.subtitle}>
            {data.groupName} · Week {data.weekNumber}
          </RellyText>
        ) : null}
      </PageHeader>

      {editorQuery.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.ink} />
        </View>
      ) : data ? (
        <>
          {error ? (
            <View style={styles.alert}>
              <RellyText variant="bold" style={styles.alertText}>
                {error}
              </RellyText>
            </View>
          ) : null}

          <Card style={styles.card}>
            <TextField
              label="Plan Title"
              value={title}
              onChangeText={setTitle}
              placeholder="Soft hands week"
            />
            <TextField
              label="Focus Notes & Tips (Optional)"
              value={focusNotes}
              onChangeText={setFocusNotes}
              placeholder="Keep the paddle out in front."
              multiline
            />
          </Card>

          <Card style={styles.card}>
            <RellyText variant="display" style={styles.sectionTitle}>
              SELECT CHALLENGES ({selectedIds.length})
            </RellyText>
            <View style={styles.list}>
              {drills.map((drill) => {
                const checked = selectedIds.includes(drill.id);
                return (
                  <Pressable
                    key={drill.id}
                    onPress={() =>
                      setSelectedIds((prev) =>
                        prev.includes(drill.id)
                          ? prev.filter((id) => id !== drill.id)
                          : [...prev, drill.id],
                      )
                    }
                  >
                    <View style={[styles.drillRow, checked && styles.drillRowActive]}>
                      <View style={[styles.checkBox, checked && styles.checkBoxActive]}>
                        {checked ? <CheckIcon size={13} color={colors.accent} strokeWidth={3} /> : null}
                      </View>
                      <View style={styles.flex}>
                        <RellyText variant="extrabold" style={styles.drillTitle}>
                          {drill.title}
                        </RellyText>
                        <RellyText variant="body" style={styles.drillSub} numberOfLines={2}>
                          {drill.skillCategory} · {drill.scoreUnit}
                        </RellyText>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </Card>

          <Button
            label={publishMutation.isPending ? "Publishing Plan..." : "Publish Weekly Plan →"}
            size="lg"
            loading={publishMutation.isPending}
            onPress={() => {
              setError(null);
              publishMutation.mutate();
            }}
          />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: 4 },
  title: { fontSize: 30, lineHeight: 32, color: colors.ink },
  subtitle: { fontSize: 13, color: colors.mutedStrong },
  center: { paddingVertical: spacing.xxl, alignItems: "center" },
  alert: {
    backgroundColor: colors.danger,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    padding: spacing.md,
  },
  alertText: { fontSize: 13, color: colors.ink, textAlign: "center" },
  card: { gap: 14, borderRadius: 20 },
  sectionTitle: { fontSize: 20, color: colors.ink },
  list: { gap: 8 },
  flex: { flex: 1 },
  drillRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    padding: 12,
  },
  drillRowActive: { backgroundColor: colors.accentSoft },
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
  checkBoxActive: { backgroundColor: colors.ink },
  drillTitle: { fontSize: 14, color: colors.ink },
  drillSub: { fontSize: 12, color: colors.mutedStrong },
});
