import { useQuery } from "@tanstack/react-query";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { Card, RellyMascot, RellyText, Screen } from "@/components/ui";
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
      <View style={styles.heroRow}>
        <RellyMascot pose="training" size="sm" />
        <View style={styles.flex}>
          <RellyText variant="display" style={styles.title}>
            TRAINING HUB
          </RellyText>
          <RellyText variant="body" style={styles.meta}>
            Drills, personal bests, and practice plans.
          </RellyText>
        </View>
      </View>

      {trainingQuery.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.ink} />
        </View>
      ) : null}

      {data ? (
        <>
          <View style={styles.statRow}>
            <Card style={styles.statCard}>
              <RellyText variant="mono" style={styles.statNumber}>
                {data.plans.length}
              </RellyText>
              <RellyText variant="bold" style={styles.statLabel}>
                Active Plans
              </RellyText>
            </Card>
            <Card style={styles.statCard}>
              <RellyText variant="mono" style={styles.statNumber}>
                {data.recentResults.length}
              </RellyText>
              <RellyText variant="bold" style={styles.statLabel}>
                Recent Logs
              </RellyText>
            </Card>
          </View>

          <RellyText variant="display" style={styles.sectionTitle}>
            DRILL LIBRARY
          </RellyText>

          {data.drills.length === 0 ? (
            <Card>
              <RellyText variant="body" style={styles.meta}>
                No drills available yet.
              </RellyText>
            </Card>
          ) : (
            <View style={styles.drillList}>
              {data.drills.slice(0, 20).map((drill) => (
                <Card key={drill.id} style={styles.drillCard}>
                  <View style={styles.drillRow}>
                    <RellyText variant="bold" style={styles.drillTitle}>
                      {drill.title}
                    </RellyText>
                    <View style={styles.catPill}>
                      <RellyText variant="extrabold" style={styles.catText}>
                        {(drill.skillCategory ?? "drill").replace(/_/g, " ").toUpperCase()}
                      </RellyText>
                    </View>
                  </View>
                </Card>
              ))}
            </View>
          )}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heroRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  flex: { flex: 1 },
  title: { fontSize: 34, lineHeight: 36, color: colors.ink },
  center: { paddingVertical: spacing.xxl, alignItems: "center" },
  statRow: { flexDirection: "row", gap: spacing.sm },
  statCard: { flex: 1, alignItems: "center", gap: 2, paddingVertical: spacing.md },
  statNumber: { fontSize: 28, color: colors.ink },
  statLabel: { fontSize: 12, color: colors.mutedStrong },
  sectionTitle: { fontSize: 22, color: colors.ink },
  drillList: { gap: spacing.sm },
  drillCard: { paddingVertical: 12 },
  drillRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  drillTitle: { flex: 1, fontSize: 15, color: colors.ink },
  catPill: {
    backgroundColor: colors.accentSoft,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  catText: { fontSize: 10, color: colors.ink, letterSpacing: 0.5 },
  meta: { fontSize: 13, color: colors.mutedStrong },
});
