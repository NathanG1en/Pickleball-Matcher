import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, View } from "react-native";
import Svg, { Circle, G, Line, Path, Polygon, Polyline, Rect, Text as SvgText } from "react-native-svg";

import { colors } from "@relly/design-tokens";
import { RALLY_CYCLE_MS, RALLY_HINT_MS, rallyBall, rallySwing } from "@/lib/recap/rally-motion";
import { MonoText } from "./recap-poster";
import { NATIVE_DRIVER, Reveal, useEntranceValue, useRecapMotion } from "./recap-motion";
import { RECAP_COLORS } from "./recap-theme";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedG = Animated.createAnimatedComponent(G);

/** A line that draws itself when its page comes up. `length` must be at least the path's length. */
export function DrawnPath({
  d,
  length,
  delay = 520,
  duration = 400,
  stroke = colors.ink,
  strokeWidth = 2.5,
}: {
  readonly d: string;
  readonly length: number;
  readonly delay?: number;
  readonly duration?: number;
  readonly stroke?: string;
  readonly strokeWidth?: number;
}) {
  const { active, reduced } = useRecapMotion();
  const value = useEntranceValue(delay, duration, { native: false });
  const shared = { d, stroke, strokeWidth, strokeLinecap: "round", strokeLinejoin: "round", fill: "none" } as const;
  if (!active || reduced) return <Path {...shared} />;
  return (
    <AnimatedPath
      {...shared}
      strokeDasharray={[length, length]}
      strokeDashoffset={value.interpolate({ inputRange: [0, 1], outputRange: [length, 0] })}
    />
  );
}

const UNDERLINES = {
  dashed: { box: "0 0 120 4", width: 112, height: 4, d: "M2 2 L104 2", length: 103, strokeWidth: 2.5 },
  straight: { box: "0 0 120 4", width: 96, height: 4, d: "M2 2 L118 2", length: 117, strokeWidth: 2.5 },
  arc: { box: "0 0 120 10", width: 96, height: 10, d: "M8 8 Q60 1 112 8", length: 106, strokeWidth: 2.2 },
} as const;

/** The stroke drawn under a name. */
export function DrawnLine({ shape }: { readonly shape: keyof typeof UNDERLINES }) {
  const line = UNDERLINES[shape];
  return (
    <Svg width={line.width} height={line.height} viewBox={line.box}>
      <DrawnPath d={line.d} length={line.length} strokeWidth={line.strokeWidth} />
    </Svg>
  );
}

const BALL_HOLES = [[-2, -1.8], [2.2, -1], [0, 2.4]] as const;
const RALLY_MS = RALLY_CYCLE_MS + RALLY_HINT_MS;
const SAMPLES = Array.from({ length: 97 }, (_, index) => index / 96);
const PLAYING = RALLY_CYCLE_MS / RALLY_MS;

function RallyBall({ shot, clock, unit, resting }: { readonly shot: "deep" | "dink"; readonly clock: Animated.Value; readonly unit: number; readonly resting: boolean }) {
  // The dink starts half a cycle in, so it ends at the right paddle.
  const start = shot === "deep" ? 0 : 0.5;
  const spots = SAMPLES.map((sample) => rallyBall(shot, start + sample));
  const rest = spots[spots.length - 1]!;
  const inputRange = [...SAMPLES.map((sample) => sample * PLAYING), 1];
  const follow = (axis: "x" | "y") =>
    clock.interpolate({ inputRange, outputRange: [...spots, rest].map((spot) => (spot[axis] - 7) * unit) });
  return (
    <Animated.View
      style={[
        styles.sprite,
        {
          transform: resting
            ? [{ translateX: (rest.x - 7) * unit }, { translateY: (rest.y - 7) * unit }]
            : [{ translateX: follow("x") }, { translateY: follow("y") }],
        },
      ]}
    >
      <Svg width={14 * unit} height={14 * unit} viewBox="-7 -7 14 14">
        <Circle r={6} fill={shot === "deep" ? colors.accent : colors.warning} stroke={colors.ink} strokeWidth={2} />
        {BALL_HOLES.map(([x, y]) => <Circle key={x} cx={x} cy={y} r={1} fill={colors.ink} />)}
      </Svg>
    </Animated.View>
  );
}

function RallyPaddle({ side, clock, unit, resting }: { readonly side: "left" | "right"; readonly clock: Animated.Value; readonly unit: number; readonly resting: boolean }) {
  const mirror = side === "left" ? 1 : -1;
  const angle = clock.interpolate({
    inputRange: [...SAMPLES.map((sample) => sample * PLAYING), 1],
    outputRange: [...SAMPLES.map((sample) => (sample === 1 ? 0 : rallySwing(sample * 2) * mirror)), 0].map((deg) => `${deg}deg`),
  });
  return (
    <Animated.View
      style={[
        styles.sprite,
        {
          left: (side === "left" ? 4 : 276) * unit,
          top: 32 * unit,
          transformOrigin: "bottom center",
          transform: [{ rotate: resting ? "0deg" : angle }],
        },
      ]}
    >
      <Svg width={20 * unit} height={35 * unit} viewBox="-2 32 20 35">
        <Rect x={0} y={34} width={16} height={22} rx={7} fill={colors.white} stroke={colors.ink} strokeWidth={2.5} />
        <Rect x={5.5} y={55} width={5} height={11} rx={2} fill={colors.ink} />
      </Svg>
    </Animated.View>
  );
}

/** A side-on court where two balls rally once. Tapping it plays the rally again. */
export function RecapRally({ width, height }: { readonly width: number; readonly height: number }) {
  const { active, paused, reduced } = useRecapMotion();
  const [clock] = useState(() => new Animated.Value(1));
  const played = useRef(0);
  const [replays, setReplays] = useState(0);
  const unit = Math.min(width / 300, height / 84);
  const resting = !active || reduced;

  useEffect(() => {
    played.current = 0;
  }, [active, replays]);

  useEffect(() => {
    if (resting || paused) return;
    clock.setValue(played.current);
    const animation = Animated.timing(clock, {
      toValue: 1,
      duration: (1 - played.current) * RALLY_MS,
      easing: Easing.linear,
      useNativeDriver: NATIVE_DRIVER,
    });
    animation.start();
    return () => clock.stopAnimation((value) => { played.current = value; });
  }, [clock, paused, replays, resting]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Replay rally"
      onPress={() => setReplays((count) => count + 1)}
      style={[styles.rally, { height }]}
    >
      <View style={{ width: 300 * unit, height: 84 * unit }}>
        <Svg width="100%" height="100%" viewBox="0 0 300 84" style={StyleSheet.absoluteFill}>
          <Line x1={4} y1={80} x2={296} y2={80} stroke={colors.ink} strokeWidth={3} strokeLinecap="round" />
          <Line x1={150} y1={56} x2={150} y2={80} stroke={colors.ink} strokeWidth={3} strokeLinecap="round" />
          <Line x1={150} y1={58} x2={150} y2={78} stroke={colors.ink} strokeWidth={9} strokeOpacity={0.12} />
        </Svg>
        <RallyPaddle side="left" clock={clock} unit={unit} resting={resting} />
        <RallyPaddle side="right" clock={clock} unit={unit} resting={resting} />
        <RallyBall shot="deep" clock={clock} unit={unit} resting={resting} />
        <RallyBall shot="dink" clock={clock} unit={unit} resting={resting} />
        {resting ? null : (
          <Animated.View style={[styles.rallyHint, { opacity: clock.interpolate({ inputRange: [0, PLAYING, 1], outputRange: [0, 0, 1] }) }]}>
            <MonoText size={10} style={styles.rallyHintText}>TAP TO REPLAY</MonoText>
          </Animated.View>
        )}
      </View>
    </Pressable>
  );
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"] as const;
const DAY_MS = 86_400_000;
const LAUNCH_YEAR = 2026;
const LAUNCH_MONTH = 9;

function calendarCell(count: number) {
  if (count <= 0) return { fill: RECAP_COLORS.calendarEmpty, stroke: "none" };
  if (count <= 2) return { fill: colors.accent, stroke: colors.ink };
  if (count <= 4) return { fill: RECAP_COLORS.calendarBusy, stroke: colors.ink };
  return { fill: colors.ink, stroke: colors.ink };
}

/** Every day of the season, shaded by games played. 2026 starts in October, when the app launched. */
export function CourtCalendar({ year, dailyCounts }: { readonly year: number; readonly dailyCounts: readonly { readonly day: string; readonly count: number }[] }) {
  const counts = new Map(dailyCounts.map((entry) => [entry.day, entry.count]));
  const launch = year === LAUNCH_YEAR;
  const start = Date.UTC(year, launch ? LAUNCH_MONTH : 0, 1);
  const days = Math.round((Date.UTC(year, 11, 31) - start) / DAY_MS) + 1;
  const firstWeekday = new Date(start).getUTCDay();
  const { step, size, radius, top, left, line } = launch
    ? { step: 13, size: 10.5, radius: 2, top: 16, left: 22, line: 1 }
    : { step: 6, size: 4.6, radius: 1, top: 13, left: 1, line: 0.55 };
  const columns = Math.floor((firstWeekday + days - 1) / 7) + 1;
  const width = left + columns * step + 2;
  const height = top + 7 * step + 2;
  const middle = top + (7 * step) / 2;

  const cells = Array.from({ length: days }, (_, index) => {
    const date = new Date(start + index * DAY_MS);
    return {
      key: date.toISOString().slice(0, 10),
      x: left + Math.floor((firstWeekday + index) / 7) * step,
      y: top + ((firstWeekday + index) % 7) * step,
      month: date.getUTCDate() === 1 ? date.getUTCMonth() : null,
    };
  });

  return (
    <View style={styles.calendar}>
      <View style={styles.calendarHeader}>
        <MonoText size={10} style={styles.calendarTitle}>{`${year} COURT CALENDAR`}</MonoText>
        <View style={styles.legend}>
          <MonoText size={9} style={styles.legendText}>LESS</MonoText>
          {[0, 1, 3, 5].map((count) => {
            const { fill, stroke } = calendarCell(count);
            return <View key={count} style={[styles.legendSwatch, { backgroundColor: fill, borderColor: stroke === "none" ? fill : stroke }]} />;
          })}
          <MonoText size={9} style={styles.legendText}>MORE</MonoText>
        </View>
      </View>
      <View style={{ aspectRatio: width / height }}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`}>
          {launch ? (
            <>
              <SvgText x={7} y={middle + 2.4} transform={`rotate(-90 7 ${middle})`} textAnchor="middle" fontSize={6.5} letterSpacing={0.8} fill={colors.muted} fontFamily="JetBrainsMono_800ExtraBold">
                APP LAUNCH
              </SvgText>
              <Line x1={16} y1={top - 2} x2={16} y2={top + 7 * step - 2} stroke={colors.muted} strokeWidth={1.2} strokeDasharray="3 2.5" />
            </>
          ) : null}
          {cells.map((cell) =>
            cell.month === null ? null : (
              <SvgText key={cell.month} x={cell.x} y={launch ? 10 : 8.5} fontSize={launch ? 8 : 7} fill={colors.mutedStrong} fontFamily="JetBrainsMono_800ExtraBold">
                {launch ? MONTHS[cell.month] : MONTHS[cell.month]![0]}
              </SvgText>
            ),
          )}
          {cells.map((cell) => {
            const { fill, stroke } = calendarCell(counts.get(cell.key) ?? 0);
            return <Rect key={cell.key} x={cell.x} y={cell.y} width={size} height={size} rx={radius} fill={fill} stroke={stroke} strokeWidth={stroke === "none" ? 0 : line} />;
          })}
        </Svg>
      </View>
    </View>
  );
}

const CHART = { width: 240, height: 76, pad: 8 } as const;

function pathOf(points: readonly { readonly x: number; readonly y: number }[]) {
  return points.map(({ x, y }, index) => `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
}

function lengthOf(points: readonly { readonly x: number; readonly y: number }[]) {
  return points.slice(1).reduce((total, point, index) => total + Math.hypot(point.x - points[index]!.x, point.y - points[index]!.y), 1);
}

/** The season's rating as a line. A comeback draws its recovery in pink. */
export function RatingChart({ points, mode = "journey" }: { readonly points: readonly number[]; readonly mode?: "journey" | "glow-up" | "comeback" }) {
  const { reduced } = useRecapMotion();
  const { width, height, pad } = CHART;
  const min = Math.min(...points);
  const span = Math.max(1, Math.max(...points) - min);
  const spots = points.map((value, index) => ({
    x: points.length === 1 ? width / 2 : pad + (index / (points.length - 1)) * (width - pad * 2),
    y: height - pad - ((value - min) / span) * (height - pad * 2),
  }));
  const last = spots[spots.length - 1];
  let trough = points.indexOf(min);
  if (trough <= 0 && spots.length > 2) trough = Math.floor(spots.length / 2);
  const dip = spots.slice(0, Math.max(2, trough + 1));
  const recovery = spots.slice(Math.max(0, trough));
  const dotColor = mode === "comeback" ? colors.warning : colors.accent;

  const glowUp = mode === "glow-up";
  const marker = useEntranceValue(glowUp ? 540 : 820, glowUp ? 450 : 320, { native: false });
  const climb = glowUp && last ? Math.max(12, Math.round(spots[0]!.y - last.y)) : 12;
  const line = (d: readonly { x: number; y: number }[]) => ({ d: pathOf(d), length: lengthOf(d) });

  return (
    <View style={styles.chartPanel}>
      <Svg width="100%" height={150} viewBox={`0 0 ${width} ${height}`}>
        {[pad, height / 2].map((y) => (
          <Line key={y} x1={pad} y1={y} x2={width - pad} y2={y} stroke={colors.ink} strokeOpacity={0.16} strokeWidth={1} strokeDasharray="3 3" />
        ))}
        <Line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} stroke={colors.ink} strokeOpacity={0.28} strokeWidth={1.2} />
        {spots.length >= 2 && last ? (
          <Polygon
            fill={dotColor}
            fillOpacity={mode === "journey" ? 0.28 : 0.25}
            points={`${spots[0]!.x},${height - pad} ${spots.map(({ x, y }) => `${x},${y}`).join(" ")} ${last.x},${height - pad}`}
          />
        ) : null}
        {mode === "comeback" ? (
          <>
            <DrawnPath {...line(dip)} delay={520} duration={220} strokeWidth={3} />
            {spots.length >= 2 ? <DrawnPath {...line(recovery)} delay={740} duration={230} strokeWidth={3.5} stroke={RECAP_COLORS.comeback} /> : null}
          </>
        ) : glowUp ? (
          <Polyline points={spots.map(({ x, y }) => `${x},${y}`).join(" ")} fill="none" stroke={colors.ink} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <DrawnPath {...line(spots)} delay={300} duration={750} strokeWidth={3} />
        )}
        {last ? (
          <AnimatedG
            opacity={reduced ? 1 : marker.interpolate({ inputRange: [0, 1], outputRange: [glowUp ? 0.6 : 0, 1] })}
            y={reduced ? 0 : marker.interpolate({ inputRange: [0, 1], outputRange: [climb, 0] })}
          >
            <Circle cx={last.x} cy={last.y} r={5} fill={dotColor} stroke={colors.ink} strokeWidth={2.5} />
          </AnimatedG>
        ) : null}
      </Svg>
    </View>
  );
}

const SHIELD =
  "M80 20 C93 20 103 22.5 107 26 C108.5 27.3 109 29 109 31 V53 C109 70 94.5 81.5 81.5 86.5 C80.5 86.9 79.5 86.9 78.5 86.5 C65.5 81.5 51 70 51 53 V31 C51 29 51.5 27.3 53 26 C57 22.5 67 20 80 20 Z";
const SHIELD_HOLES = [[76, 49.5], [84, 50.5], [79.5, 54], [76.5, 57.5], [83.5, 57]] as const;

/** Crossed paddles behind a shield, for close wins. */
export function PlotArmorShield() {
  return (
    <Reveal name="scale-settle" style={styles.art}>
      <Svg width={160} height={112} viewBox="0 0 160 108" fill="none">
        {[-44, 44].map((angle) => (
          <G key={angle} transform={`rotate(${angle} 80 54)`}>
            <Rect x={65} y={-2} width={30} height={42} rx={12} fill={colors.white} stroke={colors.ink} strokeWidth={2.5} />
            <Rect x={76} y={39} width={8} height={58} rx={3.5} fill={colors.ink} />
            <Line x1={77.5} y1={87} x2={82.5} y2={87} stroke={colors.white} strokeWidth={1.6} strokeLinecap="round" />
          </G>
        ))}
        <Path d={SHIELD} fill={colors.accent} />
        <Path d="M59 35 C59 31.5 63.5 28.5 71 27.5" stroke={colors.white} strokeWidth={3} strokeLinecap="round" />
        <DrawnPath d={SHIELD} length={215} duration={450} strokeWidth={2.6} />
        <Circle cx={80} cy={53} r={12} fill={colors.white} stroke={colors.ink} strokeWidth={2.4} />
        {SHIELD_HOLES.map(([x, y]) => <Circle key={x} cx={x} cy={y} r={1.5} fill={colors.ink} />)}
        <Path d="M26 52 L31 52 M28.5 49.5 L28.5 54.5 M129 52 L134 52 M131.5 49.5 L131.5 54.5" stroke={colors.ink} strokeWidth={2.2} strokeLinecap="round" />
      </Svg>
    </Reveal>
  );
}

const NET_HOLES = [[87, 61.5], [93, 62], [89.5, 65.5], [92.5, 67.5]] as const;

/** A shot clipping the net and falling back, for narrow losses. */
export function NetClip() {
  const ink = { stroke: colors.ink, strokeLinecap: "round" } as const;
  return (
    <Reveal name="scale-settle" style={styles.art}>
      <Svg width={224} height={96} viewBox="0 0 220 92" fill="none">
        <Line x1={12} y1={82} x2={208} y2={82} strokeWidth={2.8} {...ink} />
        <G transform="rotate(14 36 58)">
          <Rect x={26} y={38} width={18} height={25} rx={7.5} fill={colors.white} stroke={colors.ink} strokeWidth={2.5} />
          <Rect x={32} y={62} width={6} height={14} rx={2.5} fill={colors.ink} />
        </G>
        <Path d="M49 48 Q84 14 118 26" strokeWidth={2.2} strokeDasharray="4 4" {...ink} />
        <Rect x={122} y={36} width={8} height={46} fill={colors.ink} fillOpacity={0.14} />
        <Line x1={126} y1={36} x2={126} y2={82} strokeWidth={3} {...ink} />
        <Rect x={120.5} y={29} width={11} height={8} rx={2.5} fill={colors.white} stroke={colors.ink} strokeWidth={2.4} />
        <Path d="M121 22 L117 15 M127 20 L128 12 M133 23 L139 18" strokeWidth={2.2} {...ink} />
        <Path d="M118 33 Q102 42 94 54" strokeWidth={2.2} strokeDasharray="3.5 3.5" {...ink} />
        <Circle cx={90} cy={64} r={9.5} fill={colors.accent} stroke={colors.ink} strokeWidth={2.4} />
        {NET_HOLES.map(([x, y]) => <Circle key={x} cx={x} cy={y} r={1.3} fill={colors.ink} />)}
      </Svg>
    </Reveal>
  );
}

const styles = StyleSheet.create({
  sprite: { position: "absolute", left: 0, top: 0 },
  rally: { alignItems: "center", justifyContent: "center" },
  rallyHint: { position: "absolute", top: 4, left: 0, right: 0, alignItems: "center" },
  rallyHintText: { color: colors.mutedStrong, letterSpacing: 1, fontFamily: "JetBrainsMono_800ExtraBold" },
  calendar: { borderWidth: 2, borderColor: colors.ink, borderRadius: 10, backgroundColor: RECAP_COLORS.graph, paddingVertical: 10, paddingHorizontal: 12 },
  calendarHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 },
  calendarTitle: { color: RECAP_COLORS.softInk, fontFamily: "JetBrainsMono_800ExtraBold" },
  legend: { flexDirection: "row", alignItems: "center", gap: 4 },
  legendText: { color: colors.mutedStrong, fontFamily: "JetBrainsMono_800ExtraBold" },
  legendSwatch: { width: 8, height: 8, borderRadius: 2, borderWidth: 1 },
  chartPanel: { borderWidth: 2, borderColor: colors.ink, borderRadius: 10, backgroundColor: RECAP_COLORS.panel, padding: 12 },
  art: { alignItems: "center", paddingVertical: 2 },
});
