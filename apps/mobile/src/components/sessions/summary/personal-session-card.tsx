import { StyleSheet, View } from "react-native";

import { eloToDupr, formatSessionDuprDelta } from "@relly/core";
import { getSessionSummaryRellyPose } from "@relly/core/sessions/session-stats";
import { borders, colors, radii, tints } from "@relly/design-tokens";
import { RellyMascot, RellyText } from "@/components/ui";
import { formatTime } from "../session-data";

interface RatingChange {
  readonly before: number;
  readonly after: number;
}

/** The viewer's own record, time there and rating change. */
export function PersonalSessionCard({
  stats,
  ratingChange,
  timeRange = null,
}: {
  readonly stats: { readonly wins: number; readonly losses: number; readonly gamesPlayed: number };
  readonly ratingChange: RatingChange | null;
  readonly timeRange?: { readonly start: Date; readonly end: Date; readonly durationFormatted: string } | null;
}) {
  const record = [
    [stats.wins, stats.wins === 1 ? "win" : "wins"],
    [stats.losses, stats.losses === 1 ? "loss" : "losses"],
    [stats.gamesPlayed, stats.gamesPlayed === 1 ? "game" : "games"],
  ] as const;
  return (
    <View style={styles.card}>
      <View style={styles.copy}>
        <View style={styles.top}>
          <RellyText variant="extrabold" style={styles.eyebrow}>Your Session</RellyText>
          <View style={styles.record}>
            {record.map(([count, word], index) => (
              <View key={word} style={styles.record}>
                {index > 0 ? <RellyText variant="bold" style={styles.text}>·</RellyText> : null}
                <RellyText variant="bold" style={styles.text}>
                  <RellyText variant="extrabold" style={styles.strong}>{count}</RellyText> {word}
                </RellyText>
              </View>
            ))}
          </View>
        </View>
        {timeRange ? (
          <View style={styles.time}>
            <RellyText variant="bold" style={styles.text}>
              You were there{" "}
              <RellyText variant="extrabold" style={styles.strong}>{timeRange.durationFormatted}</RellyText>
            </RellyText>
            <RellyText variant="bold" style={styles.text}>·</RellyText>
            <RellyText variant="bold" style={styles.text}>
              {formatTime(timeRange.start)} – {formatTime(timeRange.end)}
            </RellyText>
          </View>
        ) : null}
        <View style={styles.rating}>
          {ratingChange ? (
            <RatingChangeRow change={ratingChange} />
          ) : (
            <RellyText variant="bold" style={styles.text}>{"Your rating didn't change this session."}</RellyText>
          )}
        </View>
      </View>
      <RellyMascot pose={getSessionSummaryRellyPose(stats, ratingChange)} size="sm" />
    </View>
  );
}

function RatingChangeRow({ change }: { readonly change: RatingChange }) {
  const { formatted, isPositive, isNegative } = formatSessionDuprDelta(change.after - change.before);
  return (
    <>
      <RellyText variant="extrabold" style={[styles.eyebrow, styles.ratingLabel]}>Rating</RellyText>
      <RellyText variant="display" style={styles.ratingValue}>
        {eloToDupr(change.before).toFixed(3)}
        <RellyText style={styles.arrow}> → </RellyText>
        {eloToDupr(change.after).toFixed(3)}
      </RellyText>
      <View style={[styles.delta, isPositive && styles.deltaGain, isNegative && styles.deltaLoss]}>
        <RellyText
          variant="extrabold"
          style={[styles.deltaText, isPositive && styles.deltaGainText, isNegative && styles.deltaLossText]}
        >
          {formatted}
        </RellyText>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: radii.card,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: tints.accentQuarter,
  },
  copy: { flex: 1, minWidth: 0, gap: 12 },
  top: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  eyebrow: { fontSize: 12, lineHeight: 16, letterSpacing: 0.6, textTransform: "uppercase", color: colors.ink },
  record: { flexDirection: "row", alignItems: "center", gap: 10 },
  text: { fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
  strong: { fontSize: 12, color: colors.ink },
  time: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 6, rowGap: 4 },
  rating: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: tints.hairline,
  },
  ratingLabel: { color: colors.mutedStrong },
  ratingValue: { fontSize: 24, lineHeight: 30, color: colors.ink },
  arrow: { fontSize: 20, color: colors.mutedStrong },
  delta: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: tints.neutralBorder,
    backgroundColor: tints.neutralBg,
  },
  deltaGain: { borderColor: tints.gainBorder, backgroundColor: tints.gainBg },
  deltaLoss: { borderColor: tints.lossBorder, backgroundColor: tints.errorBg },
  deltaText: { fontSize: 12, lineHeight: 16, color: colors.mutedStrong },
  deltaGainText: { color: tints.gainText },
  deltaLossText: { color: tints.errorText },
});
