import { useQuery } from "@tanstack/react-query";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { RellyText as Text } from "@/components/ui/relly-text";

import { colors, spacing } from "@relly/design-tokens";
import { Card, Screen } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

export default function TrainingTabScreen() {
  const { api } = useAuth();

  const trainingQuery = useQuery({
    queryKey: ["training"],
    queryFn: () => api.training.summary(),
  });

  const data = trainingQuery.data;

  return (
    <Screen>
      <Text style={styles.title}>Training</Text>

      {trainingQuery.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.ink} />
        </View>
      ) : null}

      {data ? (
        <>
          <Card style={styles.card}>
            <Text style={styles.sectionTitle}>Your Activity</Text>
            <Text style={styles.meta}>
              {data.plans.length} active {data.plans.length === 1 ? "plan" : "plans"} ·{" "}
              {data.recentResults.length} recent drill logs
            </Text>
          </Card>

          <Text style={styles.sectionTitle}>Drill Library</Text>
          {data.drills.length === 0 ? (
            <Card>
              <Text style={styles.meta}>No drills available yet.</Text>
            </Card>
          ) : (
            data.drills.slice(0, 20).map((drill) => (
              <Card key={drill.id} style={styles.drillCard}>
                <Text style={styles.drillTitle}>{drill.title}</Text>
                <Text style={styles.meta}>{drill.category}</Text>
              </Card>
            ))
          )}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 28, fontFamily: "BarlowCondensed_800ExtraBold", color: colors.ink },
  center: { paddingVertical: spacing.xxl, alignItems: "center" },
  card: { gap: spacing.xs },
  sectionTitle: { fontSize: 18, fontFamily: "BarlowCondensed_800ExtraBold", color: colors.ink },
  drillCard: { gap: 2 },
  drillTitle: { fontSize: 16, fontFamily: "PlusJakartaSans_700Bold", color: colors.ink },
  meta: { fontSize: 14, fontFamily: "PlusJakartaSans_600SemiBold", color: colors.mutedStrong },
});
