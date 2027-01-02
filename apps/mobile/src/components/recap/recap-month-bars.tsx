import { Animated, StyleSheet, View } from "react-native";

import type { RecapPageData } from "@relly/core/recap/pages";
import { colors } from "@relly/design-tokens";
import { useEntranceValue, useRecapMotion } from "./recap-motion";
import { DashedRule, MonoText } from "./recap-poster";
import { RECAP_COLORS } from "./recap-theme";

type Month = Extract<RecapPageData, { kind: "regular" }>["monthlyCounts"][number];

function Bar({ month, index, max }: { readonly month: Month; readonly index: number; readonly max: number }) {
  const { reduced } = useRecapMotion();
  const grow = useEntranceValue(260 + index * 28, 420);
  const percent = month.count > 0 ? Math.max(14, Math.round((month.count / max) * 100)) : 6;
  return (
    <View style={styles.column}>
      <View style={styles.track}>
        <Animated.View
          style={[
            styles.bar,
            {
              height: `${percent}%`,
              backgroundColor: month.isPeak ? colors.accent : month.count > 0 ? RECAP_COLORS.softInk : colors.disabledBg,
            },
            reduced ? null : { transform: [{ scaleY: grow }] },
          ]}
        />
      </View>
      <MonoText size={9} style={styles.soft}>{month.month[0]}</MonoText>
    </View>
  );
}

/** Matches played each month, with the busiest month in lime. */
export function MonthBars({ months }: { readonly months: readonly Month[] }) {
  const max = Math.max(1, ...months.map((month) => month.count));
  return (
    <View style={styles.panel}>
      <View style={styles.header}>
        <MonoText size={10} style={styles.title}>MATCHES BY MONTH</MonoText>
        <MonoText size={10}>{`PEAK: ${max}`}</MonoText>
      </View>
      <View style={styles.bars}>
        <View style={styles.midline}><DashedRule width={1} opacity={0.25} dash="3 3" /></View>
        {months.map((month, index) => <Bar key={month.month} month={month} index={index} max={max} />)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderWidth: 2,
    borderColor: colors.ink,
    borderRadius: 10,
    backgroundColor: RECAP_COLORS.graph,
    paddingTop: 12,
    paddingHorizontal: 10,
    paddingBottom: 10,
  },
  header: { flexDirection: "row", justifyContent: "space-between", marginBottom: 6 },
  title: { color: RECAP_COLORS.softInk },
  soft: { color: RECAP_COLORS.softInk },
  bars: { height: 136, flexDirection: "row", alignItems: "flex-end", gap: 4, paddingBottom: 4, borderBottomWidth: 2, borderColor: colors.ink },
  midline: { position: "absolute", left: 0, right: 0, top: "50%" },
  column: { flex: 1, alignItems: "center", gap: 4 },
  track: { height: 114, width: "100%", justifyContent: "flex-end" },
  bar: { width: "100%", borderWidth: 1, borderColor: colors.ink, borderTopLeftRadius: 4, borderTopRightRadius: 4, transformOrigin: "bottom center" },
});
