import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import type { SessionRecord } from "@relly/core";
import { sessionDuration } from "@relly/core/open-play/open-play-games";
import { borders, colors, radii, tints } from "@relly/design-tokens";
import { RellyMascot, RellyText } from "@/components/ui";
import { formatLongDate, formatTime } from "../session-data";

/** A finished session's group, title, day and time range. `title` is the name editor. */
export function SummaryHeader({
  groupName,
  session,
  title,
}: {
  readonly groupName: string | null;
  readonly session: SessionRecord;
  readonly title: ReactNode;
}) {
  const duration = sessionDuration(session);
  return (
    <View style={styles.header}>
      {groupName ? (
        <View style={styles.group}>
          <View style={styles.dot} />
          <RellyText variant="extrabold" style={styles.groupName}>{groupName}</RellyText>
        </View>
      ) : null}
      {title}
      {session.name ? (
        <RellyText variant="bold" style={styles.date}>{formatLongDate(session.startedAt)}</RellyText>
      ) : null}
      <RellyText variant="bold" style={styles.time}>
        {formatTime(session.startedAt)}
        {session.endedAt ? ` – ${formatTime(session.endedAt)}` : ""}
        {duration ? ` · ${duration}` : ""}
      </RellyText>
    </View>
  );
}

export interface SummaryStat {
  readonly label: string;
  readonly value: string | number;
  readonly note?: string;
}

export function countLabel(count: number, singular: string): SummaryStat {
  return { value: count, label: count === 1 ? singular : `${singular}s` };
}

/** The bar of headline numbers. Relly peeks over it when there is no viewer card below. */
export function SummaryStats({ stats, peek }: { readonly stats: readonly SummaryStat[]; readonly peek: boolean }) {
  return (
    <View>
      {peek ? (
        <View style={styles.peek}>
          <RellyMascot pose="peek" size="sm" hideExclamation playbackMode="hover" />
        </View>
      ) : null}
      <View style={styles.stats}>
        {stats.map((stat, index) => (
          <View key={stat.label} style={[styles.stat, index > 0 && styles.statDivider]}>
            <RellyText variant="display" style={styles.statValue}>{stat.value}</RellyText>
            <RellyText variant="bold" style={styles.statLabel}>{stat.label}</RellyText>
            {stat.note ? <RellyText variant="bold" style={styles.statNote}>{stat.note}</RellyText> : null}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: 6 },
  group: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
  },
  groupName: { fontSize: 12, lineHeight: 16, letterSpacing: 0.3, color: colors.ink },
  date: { fontSize: 14, lineHeight: 20, color: colors.ink },
  time: { fontSize: 14, lineHeight: 20, color: colors.mutedStrong },
  peek: { position: "absolute", top: -64, right: 16, zIndex: 1 },
  stats: {
    flexDirection: "row",
    paddingVertical: 12,
    borderRadius: radii.card,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  stat: { flex: 1, alignItems: "center", paddingHorizontal: 4, gap: 3 },
  statDivider: { borderLeftWidth: 2, borderLeftColor: tints.hairline },
  statValue: { fontSize: 20, lineHeight: 22, color: colors.ink },
  statLabel: { fontSize: 11, lineHeight: 16, letterSpacing: 0.5, textTransform: "uppercase", color: colors.muted },
  statNote: { fontSize: 10, lineHeight: 14, color: colors.muted },
});
