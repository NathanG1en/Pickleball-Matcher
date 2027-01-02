import type { ComponentRef, Ref } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, Pattern, Rect } from "react-native-svg";

import { getWrapSummaryRows, type RecapPageData } from "@relly/core/recap/pages";
import { colors } from "@relly/design-tokens";
import { RellyText } from "@/components/ui";
import { DisplayText, MonoText } from "./recap-poster";
import { RECAP_COLORS } from "./recap-theme";

/** The same 1080x1440 layout as the PWA's share image, laid out at 30%. */
const u = (pixels: number) => pixels * 0.3;

export function RecapShareCard({
  page,
  ref,
}: {
  readonly page: Extract<RecapPageData, { kind: "wrap" }>;
  readonly ref: Ref<ComponentRef<typeof View>>;
}) {
  return (
    <View ref={ref} collapsable={false} style={styles.canvas}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <Pattern id="recapShareDots" width={u(32)} height={u(32)} patternUnits="userSpaceOnUse">
            <Circle cx={u(16)} cy={u(16)} r={u(2)} fill={colors.ink} fillOpacity={0.06} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#recapShareDots)" />
      </Svg>
      <View style={styles.card}>
        <DisplayText size={u(108)} leading={0.907} lines={2} style={styles.upper}>{page.headline}</DisplayText>
        <DisplayText size={u(92)} leading={0.957} lines={2} style={[styles.upper, styles.name]}>{page.playerName}</DisplayText>
        <MonoText size={u(28)} leading={1.3} style={styles.meta}>
          {`${page.year}${page.archetype ? ` · ${page.archetype.toUpperCase()}` : ""}`}
        </MonoText>
        <View style={styles.rule} />
        <View style={styles.total}>
          <DisplayText size={u(160)}>{page.totalMatches}</DisplayText>
          <DisplayText size={u(54)}>{"MATCHES\nPLAYED."}</DisplayText>
        </View>
        <View style={styles.rule} />
        {getWrapSummaryRows(page).map((row) => (
          <View key={row.label} style={styles.row}>
            <MonoText size={u(24)} style={[styles.upper, styles.soft]}>{row.label}</MonoText>
            <RellyText variant="extrabold" numberOfLines={1} style={styles.value}>{row.value}</RellyText>
          </View>
        ))}
        <View style={styles.footer}>
          <MonoText size={u(24)}>PICKLEBALL RECAP</MonoText>
          <MonoText size={u(24)}>{String(page.year)}</MonoText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: { width: u(1080), height: u(1440), padding: u(56), backgroundColor: colors.canvas },
  card: {
    flex: 1,
    paddingHorizontal: u(64),
    paddingTop: u(64),
    borderWidth: u(8),
    borderColor: colors.ink,
    borderTopLeftRadius: u(18),
    borderBottomLeftRadius: u(18),
    borderTopRightRadius: u(44),
    borderBottomRightRadius: u(44),
    backgroundColor: colors.surface,
  },
  upper: { textTransform: "uppercase" },
  soft: { color: RECAP_COLORS.softInk },
  name: { marginTop: u(46) },
  meta: { marginTop: u(14), marginBottom: u(20), color: RECAP_COLORS.softInk },
  rule: { height: u(5), backgroundColor: colors.ink },
  total: {
    height: u(212),
    marginTop: u(48),
    marginBottom: u(52),
    flexDirection: "row",
    alignItems: "center",
    gap: u(34),
    paddingHorizontal: u(36),
    borderWidth: u(5),
    borderColor: colors.ink,
    borderRadius: u(24),
    backgroundColor: colors.accent,
  },
  row: {
    height: u(84),
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: u(20),
    borderBottomWidth: u(3),
    borderColor: "rgba(0, 0, 0, 0.2)",
  },
  value: { flexShrink: 1, fontSize: u(32), lineHeight: u(44), color: colors.ink },
  footer: {
    position: "absolute",
    left: u(64),
    right: u(64),
    bottom: 0,
    height: u(92),
    paddingTop: u(20),
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: u(5),
    borderColor: colors.ink,
  },
});
