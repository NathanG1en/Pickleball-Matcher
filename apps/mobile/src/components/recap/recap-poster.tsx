import { createContext, useContext, type ReactNode } from "react";
import {
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import Svg, { Line } from "react-native-svg";

import type { RecapPageData } from "@relly/core/recap/pages";
import { colors } from "@relly/design-tokens";
import { RellyText } from "@/components/ui";
import { balanceHeadline } from "@/lib/recap/balance-text";
import { Reveal, type EntranceName } from "./recap-motion";
import { RECAP_COLORS, getPosterStock } from "./recap-theme";

/** One percent of the poster's text width, like the `cqw` unit its CSS sizes use. */
export const PosterUnitContext = createContext(3);
export const usePosterUnit = () => useContext(PosterUnitContext);
export const POSTER_INSET = 27;

const clamp = (min: number, value: number, max: number) => Math.max(min, Math.min(max, value));

/** Poster sizes from `recap-posters.css`, each a `clamp()` of the poster width. */
export function usePosterSizes() {
  const unit = usePosterUnit();
  return {
    headline: clamp(32, 11 * unit, 48),
    feature: clamp(40, 17 * unit, 76),
    number: clamp(64, 29 * unit, 96),
    coverTitle: clamp(56, 22 * unit, 80),
    coverName: clamp(28, 10 * unit, 40),
    seasonLabel: clamp(20, 8 * unit, 32),
    personality: clamp(44, 17 * unit, 76),
    partner: clamp(36, 15 * unit, 72),
    keepsakeName: clamp(32, 13 * unit, 56),
  };
}

interface PosterTextProps {
  readonly children: ReactNode;
  readonly size: number;
  readonly style?: StyleProp<TextStyle>;
}

/** Barlow Condensed. Lines set tighter than 0.95 are pulled in with margins, so iOS can't clip them. */
export function DisplayText({
  children,
  size,
  leading = 1,
  style,
  lines,
}: PosterTextProps & { readonly leading?: number; readonly lines?: number }) {
  const lineHeight = Math.max(leading, 0.95) * size;
  const overhang = (lineHeight - leading * size) / 2;
  return (
    <RellyText
      variant="bold"
      numberOfLines={lines}
      style={[
        styles.display,
        { fontSize: size, lineHeight, letterSpacing: -0.02 * size, marginVertical: -overhang },
        style,
      ]}
    >
      {children}
    </RellyText>
  );
}

/** JetBrains Mono capitals, used for every label and caption. */
export function MonoText({ children, size, leading = 1.5, style }: PosterTextProps & { readonly leading?: number }) {
  return (
    <RellyText variant="mono" style={[styles.mono, { fontSize: size, lineHeight: size * leading }, style]}>
      {children}
    </RellyText>
  );
}

/** The page shell: a flat colour, a headline, the page's story and a numbered footer. */
export function Poster({
  kind,
  pageNumber,
  headline,
  caption,
  subtitle,
  gap = 12,
  bodyTop = 16,
  children,
  action,
}: {
  readonly kind: RecapPageData["kind"];
  readonly pageNumber: number;
  readonly headline: string;
  readonly caption?: string;
  readonly subtitle?: string;
  readonly gap?: number;
  readonly bodyTop?: number;
  readonly children: ReactNode;
  readonly action?: ReactNode;
}) {
  const sizes = usePosterSizes();
  const unit = usePosterUnit();
  // The PWA caps headlines at 18 characters' width.
  const headlineWidth = Math.min(8.16, (100 * unit) / sizes.headline);

  return (
    <View style={[styles.poster, { backgroundColor: getPosterStock(kind) }]}>
      <ScrollView
        contentContainerStyle={styles.content}
        alwaysBounceVertical={false}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
      >
        <DisplayText size={sizes.headline} leading={0.95}>
          {balanceHeadline(headline, headlineWidth)}
        </DisplayText>
        {caption ? (
          <MonoText size={13} style={styles.caption}>
            {caption}
          </MonoText>
        ) : null}
        {subtitle ? (
          <RellyText variant="bold" style={[styles.subtitle, { marginTop: caption ? 8 : kind === "year-intro" ? 12 : 10 }]}>
            {subtitle}
          </RellyText>
        ) : null}
        <View style={[styles.body, { gap, marginTop: bodyTop }]}>{children}</View>
        {action}
        <View style={styles.footer}>
          <MonoText size={10} style={styles.upper}>Pickleball Recap</MonoText>
          <MonoText size={10}>{String(pageNumber).padStart(2, "0")}</MonoText>
        </View>
      </ScrollView>
    </View>
  );
}

/** A framed stat box. Static, so it has no shadow. */
export function Panel({ children, style }: { readonly children: ReactNode; readonly style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.panel, style]}>{children}</View>;
}

/** The page's main callout, set between two black rules. */
export function Feature({ children, style }: { readonly children: ReactNode; readonly style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.feature, style]}>{children}</View>;
}

export interface StatValue {
  readonly value: string | number;
  readonly label: string;
  readonly note?: string | null;
  readonly enter?: EntranceName;
}

function Stat({ value, label, note, size, labelSize = 10 }: StatValue & { readonly size: number; readonly labelSize?: number }) {
  return (
    <>
      <DisplayText size={size} style={styles.center}>{value}</DisplayText>
      <MonoText size={labelSize} style={[styles.statLabel, styles.upper]}>{label}</MonoText>
      {note ? <MonoText size={10} style={styles.statNote}>{note}</MonoText> : null}
    </>
  );
}

/** Separate boxes side by side. */
export function StatBoxes({ stats, size = 24, gap = 10 }: { readonly stats: readonly StatValue[]; readonly size?: number; readonly gap?: number }) {
  return (
    <View style={[styles.row, { gap }]}>
      {stats.map((stat) => {
        const box = <Panel style={styles.fill}><Stat {...stat} size={size} /></Panel>;
        return stat.enter ? (
          <Reveal key={stat.label} name={stat.enter} style={styles.cell}>{box}</Reveal>
        ) : (
          <View key={stat.label} style={styles.cell}>{box}</View>
        );
      })}
    </View>
  );
}

/** One box split by black dividers. */
export function StatStrip({ stats, size = 24, labelSize }: { readonly stats: readonly StatValue[]; readonly size?: number; readonly labelSize?: number }) {
  return (
    <Panel style={styles.strip}>
      {stats.map((stat, index) => {
        const style = [styles.stripCell, index > 0 && styles.stripDivider];
        const content = <Stat {...stat} size={size} labelSize={labelSize} />;
        return stat.enter ? (
          <Reveal key={stat.label} name={stat.enter} style={style}>{content}</Reveal>
        ) : (
          <View key={stat.label} style={style}>{content}</View>
        );
      })}
    </Panel>
  );
}

const clampPercent = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

export function MeterBar({ label, percent, showMidpoint = false }: { readonly label: string; readonly percent: number; readonly showMidpoint?: boolean }) {
  const clamped = clampPercent(percent);
  return (
    <View style={styles.graph}>
      <View style={styles.graphHeader}>
        <MonoText size={10} style={[styles.graphLabel, styles.upper]}>{label}</MonoText>
        <MonoText size={10} style={styles.graphValue}>{`${clamped}%`}</MonoText>
      </View>
      <View style={[styles.track, { height: 12 }]}>
        <Reveal name="meter" origin="left center" style={{ width: `${clamped}%`, height: "100%", backgroundColor: colors.ink }} />
        {showMidpoint ? <View style={styles.midpoint} /> : null}
      </View>
    </View>
  );
}

export interface SplitSide {
  readonly label: string;
  readonly value: number;
  readonly color: string;
}

export function SplitBar({ left, right }: { readonly left: SplitSide; readonly right: SplitSide }) {
  const total = Math.max(1, left.value + right.value);
  return (
    <View style={styles.graph}>
      <View style={styles.graphHeader}>
        {[left, right].map((side) => (
          <MonoText key={side.label} size={10} style={[styles.graphLabel, styles.upper, styles.shrink]}>
            {side.label} <RellyText variant="mono" style={styles.graphValue}>{side.value}</RellyText>
          </MonoText>
        ))}
      </View>
      <View style={[styles.track, styles.row, { height: 14 }]}>
        {[left, right].map((side, index) =>
          side.value > 0 ? (
            <Reveal
              key={side.label}
              name="meter"
              origin="left center"
              style={{
                width: `${(side.value / total) * 100}%`,
                height: "100%",
                backgroundColor: side.color,
                borderLeftWidth: index > 0 && left.value > 0 ? 2 : 0,
                borderColor: colors.ink,
              }}
            />
          ) : null,
        )}
      </View>
    </View>
  );
}

/** iOS draws a dashed border only on all four sides, so dashed rules are drawn as lines. */
export function DashedRule({ width = 2, opacity = 1, dash = "6 4" }: { readonly width?: number; readonly opacity?: number; readonly dash?: string }) {
  return (
    <Svg width="100%" height={width}>
      <Line x1="0" y1={width / 2} x2="100%" y2={width / 2} stroke={colors.ink} strokeOpacity={opacity} strokeWidth={width} strokeDasharray={dash} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  poster: {
    flex: 1,
    borderWidth: 3,
    borderColor: colors.ink,
    borderTopLeftRadius: 6,
    borderBottomLeftRadius: 6,
    borderTopRightRadius: 16,
    borderBottomRightRadius: 16,
    overflow: "hidden",
  },
  content: { flexGrow: 1, padding: POSTER_INSET - 3 },
  display: { fontFamily: "BarlowCondensed_700Bold", color: colors.ink, includeFontPadding: false },
  mono: { color: colors.ink, includeFontPadding: false },
  upper: { textTransform: "uppercase" },
  center: { textAlign: "center" },
  shrink: { flexShrink: 1 },
  caption: { marginTop: 12, paddingBottom: 12, borderBottomWidth: 2, borderColor: colors.ink, fontFamily: "JetBrainsMono_800ExtraBold" },
  subtitle: { fontSize: 13, lineHeight: 17.9, color: RECAP_COLORS.softInk },
  body: { flexGrow: 1, justifyContent: "center", marginBottom: 18 },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 16,
    marginTop: "auto",
    paddingTop: 14,
    borderTopWidth: 2,
    borderColor: colors.ink,
  },
  panel: { borderWidth: 2, borderColor: colors.ink, borderRadius: 10, backgroundColor: RECAP_COLORS.panel, padding: 12 },
  feature: { borderTopWidth: 2, borderBottomWidth: 2, borderColor: colors.ink, paddingVertical: 18, alignItems: "center" },
  row: { flexDirection: "row" },
  cell: { flex: 1 },
  fill: { flexGrow: 1 },
  statLabel: { marginTop: 4, textAlign: "center", color: RECAP_COLORS.softInk },
  statNote: { marginTop: 2, textAlign: "center", color: RECAP_COLORS.softInk },
  strip: { flexDirection: "row", padding: 0, overflow: "hidden" },
  stripCell: { flex: 1, paddingHorizontal: 6, paddingVertical: 10 },
  stripDivider: { borderLeftWidth: 2, borderColor: colors.ink },
  graph: { borderWidth: 2, borderColor: colors.ink, borderRadius: 10, backgroundColor: RECAP_COLORS.graph, paddingVertical: 10, paddingHorizontal: 12 },
  graphHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 6 },
  graphLabel: { color: RECAP_COLORS.softInk, fontFamily: "JetBrainsMono_800ExtraBold" },
  graphValue: { color: colors.ink, fontFamily: "JetBrainsMono_800ExtraBold" },
  track: { overflow: "hidden", borderWidth: 2, borderColor: colors.ink, borderRadius: 999, backgroundColor: colors.surface },
  midpoint: { position: "absolute", top: 0, bottom: 0, left: "50%", width: 2, marginLeft: -1, backgroundColor: RECAP_COLORS.midpoint },
});
