import { useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, View } from "react-native";
import Svg, { G, Path, Rect, Text as SvgText } from "react-native-svg";

import { colors } from "@relly/design-tokens";
import {
  down,
  RALLY_MS,
  rallyBall,
  rallyPaddle,
  roll,
  sampleScene,
  sceneValue,
  swing,
  up,
  type SceneStep,
} from "@/lib/scene-motion";
import { PickleballIcon } from "./session-icons";

/*
 * The PWA's small court drawings (`components/moments/scenes.tsx`). Each plays once when it
 * appears and again on tap. At rest it shows its last frame, which is all Reduce Motion shows.
 */

type Style = React.ComponentProps<typeof Animated.View>["style"];
type Progress = Animated.Value;

/** Scenes that have already played since the app opened. */
const played = new Set<string>();

const follow = (progress: Progress, steps: readonly SceneStep[]) =>
  progress.interpolate(sampleScene((time) => sceneValue(steps, time)));
const tilt = (progress: Progress, degreesAt: (time: number) => number) => {
  const { inputRange, outputRange } = sampleScene(degreesAt);
  return progress.interpolate({ inputRange, outputRange: outputRange.map((degrees) => `${degrees}deg`) });
};

function Scene({
  label,
  width,
  height,
  duration,
  onceKey,
  children,
}: {
  readonly label: string;
  readonly width: number;
  readonly height: number;
  readonly duration: number;
  /** When set, plays on its own only the first time this key appears. */
  readonly onceKey?: string;
  readonly children: (progress: Progress) => ReactNode;
}) {
  const [progress] = useState(() => new Animated.Value(1));

  async function play() {
    if (await AccessibilityInfo.isReduceMotionEnabled()) return;
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration,
      easing: Easing.linear,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }
  const playRef = useRef(play);

  useEffect(() => {
    if (onceKey && played.has(onceKey)) return;
    if (onceKey) played.add(onceKey);
    void playRef.current();
  }, [onceKey]);

  return (
    <Pressable onPress={() => void play()} accessibilityRole="button" accessibilityLabel={label}>
      <View style={{ width, height }}>{children(progress)}</View>
    </Pressable>
  );
}

/** One part of a drawing that moves on its own. It covers the whole scene, so positions stay the scene's. */
function Layer({ width, height, style, children }: { readonly width: number; readonly height: number; readonly style?: Style; readonly children: ReactNode }) {
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.untouchable, style]}>
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} fill="none">
        {children}
      </Svg>
    </Animated.View>
  );
}

function Ball({ cx, cy, size = 16 }: { readonly cx: number; readonly cy: number; readonly size?: number }) {
  return <PickleballIcon x={cx - size / 2} y={cy - size / 2} size={size} />;
}

/** Upright paddle standing on (x, y), the end of its handle. */
function Paddle({ x, y, fill = colors.sky }: { readonly x: number; readonly y: number; readonly fill?: string }) {
  return (
    <G stroke={colors.ink} strokeWidth={2} strokeLinejoin="round">
      <Rect x={x - 3} y={y - 13} width={6} height={13} rx={1.5} fill={colors.warning} />
      <Rect x={x - 9} y={y - 34} width={18} height={22} rx={7} fill={fill} />
    </G>
  );
}

function SideNet({ x, ground }: { readonly x: number; readonly ground: number }) {
  return (
    <G stroke={colors.ink} strokeLinecap="round">
      <Path d={`M${x} ${ground}v-24`} strokeWidth={2.5} />
      <Path d={`M${x - 3} ${ground - 24}h6`} strokeWidth={4} />
    </G>
  );
}

/** Who serves first, shown as the serve itself: from the right-hand box, crosscourt, past the kitchen. */
export function ServeScene({ viewerServes, onceKey }: { readonly viewerServes: boolean; readonly onceKey: string }) {
  const size = { width: 152, height: 64 };
  // The opponents' serve is the same one seen from the other end.
  const way = viewerServes ? 1 : -1;
  const ball = viewerServes ? { x: 118, y: 17 } : { x: 34, y: 47 };
  return (
    <Scene label="Replay first serve" {...size} duration={1_300} onceKey={onceKey}>
      {(progress) => (
        <>
          <Layer {...size}>
            <G stroke={colors.ink} strokeWidth={2}>
              <Rect x={16} y={6} width={120} height={52} rx={2} fill={colors.white} />
              <Path d="M57 6v52M95 6v52M16 32h41m38 0h41" strokeWidth={1.5} />
              <Path d="M76 2v60" strokeWidth={2.5} strokeLinecap="round" />
            </G>
            <G transform={viewerServes ? undefined : "rotate(180 76 32)"}>
              <Path d="M22 44 106 20" stroke={colors.ink} strokeWidth={1.5} strokeDasharray="3 4" />
              <Rect x={3} y={38} width={10} height={14} rx={4.5} fill={colors.sky} stroke={colors.ink} strokeWidth={2} />
            </G>
          </Layer>
          <Layer
            {...size}
            style={{
              transformOrigin: `${ball.x}px ${ball.y}px`,
              transform: [
                { translateX: follow(progress, [[0, -108 * way], [0.12, -108 * way], [0.72, -12 * way, roll], [1, 0]]) },
                { translateY: follow(progress, [[0, 28 * way], [0.12, 28 * way], [0.72, 3.1 * way, roll], [1, 0]]) },
                { scale: follow(progress, [[0, 1], [0.12, 1, up], [0.42, 1.6, down], [0.72, 1, up], [0.84, 1.18, down], [0.96, 1]]) },
              ],
            }}
          >
            <Ball cx={ball.x} cy={ball.y} size={14} />
          </Layer>
          <Layer {...size}>
            <Rect x={23} y={13} width={27} height={13} rx={3} fill={colors.ink} />
            <SvgText x={36.5} y={22.8} textAnchor="middle" fontSize={9} fontFamily="PlusJakartaSans_800ExtraBold" fill={colors.accent}>
              YOU
            </SvgText>
          </Layer>
        </>
      )}
    </Scene>
  );
}

/** Sitting out: a ball drops onto the bench beside the bottle and settles. */
export function BenchScene({ onceKey }: { readonly onceKey: string }) {
  const size = { width: 136, height: 64 };
  return (
    <Scene label="Replay bench animation" {...size} duration={1_500} onceKey={onceKey}>
      {(progress) => (
        <>
          <Layer {...size}>
            <G stroke={colors.ink} strokeWidth={2} strokeLinejoin="round">
              <Path d="M28 41v19M108 41v19" strokeWidth={3} strokeLinecap="round" />
              <Rect x={14} y={34} width={108} height={7} rx={2} fill={colors.warning} />
              <Path d="M92 32h16v17H92z" fill={colors.white} />
              <Path d="M92 44h16" strokeWidth={1.5} />
              <Rect x={70} y={13} width={12} height={20} rx={3} fill={colors.sky} />
              <Path d="M73 9h6v4h-6z" fill={colors.ink} />
            </G>
          </Layer>
          <Layer
            {...size}
            style={{
              opacity: follow(progress, [[0, 0], [0.08, 1]]),
              transform: [
                { translateX: follow(progress, [[0, -16], [0.88, -1, roll], [1, 0]]) },
                {
                  translateY: follow(progress, [
                    [0, -40, down], [0.34, 0, up], [0.52, -12, down], [0.7, 0, up], [0.79, -4, down], [0.88, 0],
                  ]),
                },
              ],
            }}
          >
            <Ball cx={44} cy={25.7} />
          </Layer>
        </>
      )}
    </Scene>
  );
}

/** Between rounds: a six-shot dink rally that ends, rather than looping for as long as you wait. */
export function RallyScene() {
  const size = { width: 168, height: 68 };
  return (
    <Scene label="Replay dink rally" {...size} duration={RALLY_MS}>
      {(progress) => (
        <>
          <Layer {...size}>
            <Path d="M8 60h152" stroke={colors.ink} strokeWidth={2} strokeLinecap="round" />
            <SideNet x={84} ground={60} />
          </Layer>
          <Layer {...size} style={{ transformOrigin: "26px 59px", transform: [{ rotate: tilt(progress, (time) => rallyPaddle("left", time)) }] }}>
            <Paddle x={26} y={59} />
          </Layer>
          <Layer {...size} style={{ transformOrigin: "142px 59px", transform: [{ rotate: tilt(progress, (time) => rallyPaddle("right", time)) }] }}>
            <Paddle x={142} y={59} fill={colors.danger} />
          </Layer>
          <Layer
            {...size}
            style={{
              transform: [
                { translateX: progress.interpolate(sampleScene((time) => rallyBall(time).x)) },
                { translateY: progress.interpolate(sampleScene((time) => rallyBall(time).y)) },
              ],
            }}
          >
            <Ball cx={45} cy={51.6} />
          </Layer>
        </>
      )}
    </Scene>
  );
}

const tapSteps = (away: number): readonly SceneStep[] => [
  [0, -20 * away, swing], [0.4, 0], [0.48, 0, swing], [0.66, -7 * away, swing], [0.84, 0],
];

/** After a game: both sides tap paddles over the net, win or lose. */
export function PaddleTapScene({ onceKey }: { readonly onceKey: string }) {
  const size = { width: 132, height: 70 };
  return (
    <Scene label="Replay paddle tap" {...size} duration={1_100} onceKey={onceKey}>
      {(progress) => (
        <>
          <Layer {...size}>
            <Path d="M14 66h104" stroke={colors.ink} strokeWidth={2} strokeLinecap="round" />
            <SideNet x={66} ground={66} />
          </Layer>
          <Layer {...size} style={{ transform: [{ translateX: follow(progress, tapSteps(1)) }] }}>
            <G transform="rotate(40 39 52)"><Paddle x={39} y={52} /></G>
          </Layer>
          <Layer {...size} style={{ transform: [{ translateX: follow(progress, tapSteps(-1)) }] }}>
            <G transform="rotate(-40 93 52)"><Paddle x={93} y={52} fill={colors.danger} /></G>
          </Layer>
          <Layer
            {...size}
            style={{
              transformOrigin: "66px 13px",
              opacity: follow(progress, [[0, 0], [0.39, 0], [0.44, 1], [0.62, 0], [0.82, 0], [0.88, 1]]),
              transform: [{ scale: follow(progress, [[0, 0.5], [0.39, 0.5], [0.44, 1], [0.62, 0.5], [0.82, 0.5], [0.88, 1]]) }],
            }}
          >
            <Path d="M66 16V8M57 18l-5-6M75 18l5-6" stroke={colors.ink} strokeWidth={2.5} strokeLinecap="round" />
          </Layer>
        </>
      )}
    </Scene>
  );
}

const styles = StyleSheet.create({ untouchable: { pointerEvents: "none" } });
