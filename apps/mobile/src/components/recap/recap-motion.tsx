import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Animated, Easing, Platform, type StyleProp, type ViewStyle } from "react-native";

/** The browser build has no native animation driver. */
export const NATIVE_DRIVER = Platform.OS !== "web";

export interface RecapMotion {
  /** True while this page is the one being read. */
  readonly active: boolean;
  readonly paused: boolean;
  readonly reduced: boolean;
}

export const RecapMotionContext = createContext<RecapMotion>({
  active: false,
  paused: false,
  reduced: true,
});

export const useRecapMotion = () => useContext(RecapMotionContext);

interface Pose {
  readonly at: number;
  readonly opacity?: number;
  readonly x?: number;
  readonly y?: number;
  readonly scale?: number;
  readonly scaleX?: number;
  readonly scaleY?: number;
  readonly rotate?: number;
  readonly rotateX?: number;
  readonly rotateY?: number;
}

interface Entrance {
  readonly delay: number;
  readonly duration: number;
  readonly easing?: (value: number) => number;
  readonly poses: readonly Pose[];
}

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const EASE_POPUP = Easing.bezier(0.3, 0.7, 0.4, 1);
const EASE_TANGLE = Easing.bezier(0.77, 0, 0.175, 1);

const from = (delay: number, duration: number, start: Omit<Pose, "at">): Entrance => ({
  delay,
  duration,
  poses: [{ at: 0, ...start }, { at: 1 }],
});
const rise = (delay: number) => from(delay, 420, { opacity: 0, y: 12, scale: 0.96 });

/** The PWA's `.recap-anim-*` and `.recap-popup-*` keyframes (`globals.css`), by the same names. */
const ENTRANCES = {
  "rise-1": rise(240),
  "rise-2": rise(360),
  "rise-3": rise(480),
  stamp: {
    delay: 280,
    duration: 480,
    poses: [{ at: 0, opacity: 0, scale: 1.08, rotate: -6 }, { at: 1, rotate: -2 }],
  },
  meter: from(340, 520, { scaleX: 0 }),
  "vs-left": from(280, 420, { opacity: 0, x: -14 }),
  "vs-right": from(280, 420, { opacity: 0, x: 14 }),
  "score-left": from(520, 400, { opacity: 0, x: -14 }),
  "score-right": from(520, 400, { opacity: 0, x: 14 }),
  "drop-tall": from(500, 240, { opacity: 0, y: -12 }),
  "drop-short": from(740, 210, { opacity: 0, y: -12 }),
  "piece-tl": from(520, 400, { opacity: 0, x: -8, y: -6 }),
  "piece-b": from(520, 400, { opacity: 0, y: 8 }),
  "tangle-left": { delay: 520, duration: 400, easing: EASE_TANGLE, poses: [{ at: 0 }, { at: 0.4, x: -10 }, { at: 1 }] },
  "tangle-right": { delay: 520, duration: 400, easing: EASE_TANGLE, poses: [{ at: 0 }, { at: 0.4, x: 10 }, { at: 1 }] },
  "route-step-1": from(500, 350, { opacity: 0, x: -8 }),
  "route-step-2": from(550, 350, { opacity: 0, x: -8 }),
  "scale-settle": { delay: 520, duration: 400, poses: [{ at: 0, scale: 0.95 }, { at: 0.6, scale: 1.03 }, { at: 1 }] },
  audience: from(520, 225, { opacity: 0, y: 6 }),
  crown: from(745, 225, { opacity: 0, y: -6 }),
  "cal-dot-1": from(500, 340, { opacity: 0.15, scale: 0.9 }),
  "cal-dot-2": from(535, 340, { opacity: 0.15, scale: 0.9 }),
  "cal-dot-3": from(570, 340, { opacity: 0.15, scale: 0.9 }),
  "almost-marker": from(520, 400, { opacity: 0.4, x: -28 }),
  "menace-tilt": {
    delay: 520,
    duration: 350,
    poses: [{ at: 0 }, { at: 0.45, rotate: -10 }, { at: 0.78, rotate: 3 }, { at: 1 }],
  },
  "flip-target": from(520, 450, { opacity: 0, rotateY: 85 }),
  "celeb-fan": { delay: 520, duration: 400, poses: [{ at: 0, opacity: 0, y: -10 }, { at: 0.55, y: -4 }, { at: 1 }] },
  "duo-left": from(520, 400, { opacity: 0, x: -8 }),
  "duo-right": from(520, 400, { opacity: 0, x: 8 }),
  "upset-gap": from(500, 200, { opacity: 0 }),
  "upset-winner": from(700, 250, { opacity: 0, y: 10 }),
  "villain-tag": {
    delay: 520,
    duration: 350,
    poses: [{ at: 0, opacity: 0, x: 12, rotate: 6 }, { at: 0.65, x: -1, rotate: -2 }, { at: 1 }],
  },
  "twist-tile": from(520, 450, { opacity: 0.3, rotateY: 90 }),
  "popup-hinge": {
    delay: 500,
    duration: 850,
    easing: EASE_POPUP,
    poses: [{ at: 0, rotateX: -96 }, { at: 0.55, rotateX: 14 }, { at: 0.78, rotateX: -6 }, { at: 1 }],
  },
  "popup-spring": {
    delay: 1150,
    duration: 750,
    easing: EASE_POPUP,
    poses: [{ at: 0, scaleY: 0 }, { at: 0.45, scaleY: 1.35 }, { at: 0.7, scaleY: 0.85 }, { at: 1 }],
  },
  "popup-avatar": {
    delay: 1150,
    duration: 750,
    easing: EASE_POPUP,
    poses: [{ at: 0, y: 36, scale: 0.85 }, { at: 0.45, y: -13, rotate: -6 }, { at: 0.7, y: 5, rotate: 4 }, { at: 1 }],
  },
  "popup-tag": {
    delay: 1500,
    duration: 900,
    easing: Easing.out(Easing.ease),
    poses: [
      { at: 0, rotate: -35, scale: 0 },
      { at: 0.3, rotate: 16, scale: 1.05 },
      { at: 0.55, rotate: -9 },
      { at: 0.78, rotate: 4 },
      { at: 1 },
    ],
  },
} satisfies Record<string, Entrance>;

export type EntranceName = keyof typeof ENTRANCES;

/** Runs 0 to 1 each time the page comes up, easing each stretch between `stops`. */
export function useEntranceValue(
  delay: number,
  duration: number,
  { stops = [0, 1], easing = EASE_OUT, native = NATIVE_DRIVER }: {
    readonly stops?: readonly number[];
    readonly easing?: (value: number) => number;
    readonly native?: boolean;
  } = {},
): Animated.Value {
  const { active, reduced } = useRecapMotion();
  const [value] = useState(() => new Animated.Value(1));
  const stopsKey = stops.join(",");

  useEffect(() => {
    if (!active || reduced) {
      value.setValue(1);
      return;
    }
    const points = stopsKey.split(",").map(Number);
    value.setValue(0);
    const animation = Animated.sequence([
      Animated.delay(delay),
      ...points.slice(1).map((toValue, index) =>
        Animated.timing(value, {
          toValue,
          duration: (toValue - points[index]!) * duration,
          easing,
          useNativeDriver: native,
        }),
      ),
    ]);
    animation.start();
    return () => animation.stop();
  }, [active, reduced, value, delay, duration, easing, native, stopsKey]);

  return value;
}

/** Plays a PWA recap entrance on its children when their page comes up. */
export function Reveal({
  name,
  origin,
  style,
  children,
}: {
  readonly name: EntranceName;
  readonly origin?: ViewStyle["transformOrigin"];
  readonly style?: StyleProp<ViewStyle>;
  readonly children?: ReactNode;
}) {
  const { reduced } = useRecapMotion();
  const { delay, duration, easing, poses }: Entrance = ENTRANCES[name];
  const stops = poses.map((pose) => pose.at);
  const value = useEntranceValue(delay, duration, { stops, easing });

  const track = (key: Exclude<keyof Pose, "at">, rest: number) =>
    value.interpolate({ inputRange: stops, outputRange: poses.map((pose) => pose[key] ?? rest) });
  const turn = (key: "rotate" | "rotateX" | "rotateY") =>
    value.interpolate({ inputRange: stops, outputRange: poses.map((pose) => `${pose[key] ?? 0}deg`) });

  return (
    <Animated.View
      style={[
        style,
        origin ? { transformOrigin: origin } : null,
        // Reduce Motion shows the plain finished page, as on the PWA.
        reduced
          ? null
          : {
              opacity: track("opacity", 1),
              transform: [
                { perspective: 600 },
                { translateX: track("x", 0) },
                { translateY: track("y", 0) },
                { rotateX: turn("rotateX") },
                { rotateY: turn("rotateY") },
                { rotate: turn("rotate") },
                { scale: track("scale", 1) },
                { scaleX: track("scaleX", 1) },
                { scaleY: track("scaleY", 1) },
              ],
            },
      ]}
    >
      {children}
    </Animated.View>
  );
}
