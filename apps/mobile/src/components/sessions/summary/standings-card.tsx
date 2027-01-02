import { StyleSheet, View } from "react-native";

import { toTitleCase } from "@relly/core";
import type { SessionPlayerStat } from "@relly/core/sessions/session-stats";
import { borders, colors, radii, tints } from "@relly/design-tokens";
import { RellyText } from "@/components/ui";
import { SectionHeading } from "../session-parts";

export function StandingsCard({ stats }: { readonly stats: readonly SessionPlayerStat[] }) {
  if (stats.length === 0) return null;
  return (
    <View style={styles.card}>
      <SectionHeading
        title="Standings"
        subtitle={`${stats.length} player${stats.length === 1 ? "" : "s"} · Ranked by wins`}
      />
      <View>
        {stats.map((stat, index) => (
          <View key={stat.id} style={[styles.row, index > 0 && styles.rowDivider]}>
            <RellyText variant="bold" numberOfLines={1} style={styles.name}>{toTitleCase(stat.name)}</RellyText>
            <View style={styles.record}>
              <RellyText variant="mono" style={styles.recordText}>{stat.wins}W – {stat.losses}L</RellyText>
            </View>
            <RellyText variant="bold" style={styles.rate}>{stat.gamesPlayed > 0 ? `${stat.winRate}%` : "—"}</RellyText>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 16,
    padding: 20,
    borderRadius: radii.card,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10 },
  rowDivider: { borderTopWidth: 2, borderTopColor: tints.neutralBg },
  name: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.ink },
  record: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.surfaceSubtle,
  },
  recordText: { fontSize: 12, lineHeight: 16, color: colors.ink },
  rate: { width: 38, textAlign: "right", fontSize: 12, color: colors.mutedStrong },
});
