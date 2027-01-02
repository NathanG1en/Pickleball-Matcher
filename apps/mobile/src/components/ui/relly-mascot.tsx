import LottieView, { type AnimationObject } from "lottie-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { SvgXml } from "react-native-svg";

import { RELLY_MASCOT_SVGS, type RellyPose as SvgPose } from "@/assets/mascot-svgs";

export type RellyPose =
  | "wave"
  | "running"
  | "confused"
  | "celebrate"
  | "peek"
  | "short"
  | "sad"
  | "training"
  | "hyped"
  | "tired";

export type RellyPlaybackMode = "once" | "loop" | "hover";
export type RellySize = "xs" | "sm" | "md" | "lg" | "xl";

const SIZE_PX: Record<RellySize, number> = {
  xs: 48,
  sm: 80,
  md: 112,
  lg: 144,
  xl: 176,
};

const PLAYBACK_MODE_BY_POSE: Record<RellyPose, RellyPlaybackMode> = {
  short: "hover",
  wave: "once",
  peek: "once",
  celebrate: "once",
  hyped: "once",
  running: "loop",
  training: "loop",
  confused: "loop",
  tired: "loop",
  sad: "loop",
};

const RELLY_LOTTIE: Record<RellyPose, AnimationObject> = {
  wave: require("@/assets/mascot-lottie/wave.json") as AnimationObject,
  running: require("@/assets/mascot-lottie/running.json") as AnimationObject,
  confused: require("@/assets/mascot-lottie/confused.json") as AnimationObject,
  celebrate: require("@/assets/mascot-lottie/celebrate.json") as AnimationObject,
  peek: require("@/assets/mascot-lottie/peek.json") as AnimationObject,
  short: require("@/assets/mascot-lottie/short.json") as AnimationObject,
  sad: require("@/assets/mascot-lottie/sad.json") as AnimationObject,
  training: require("@/assets/mascot-lottie/training.json") as AnimationObject,
  hyped: require("@/assets/mascot-lottie/hyped.json") as AnimationObject,
  tired: require("@/assets/mascot-lottie/tired.json") as AnimationObject,
};

/**
 * Extra bleed margin added around the nominal 1024x1024 Lottie canvas so animated limbs,
 * paddles, and jumps extend naturally past the mascot's layout bounds without iOS clipping.
 */
const BLEED_RATIO = 0.22;
const preparedCache = new Map<string, AnimationObject>();

function shiftPositionProp(p: Record<string, unknown> | undefined, dx: number, dy: number) {
  if (!p) return;
  if (p.a === 0 && Array.isArray(p.k)) {
    const k = p.k as number[];
    p.k = [k[0]! + dx, k[1]! + dy, ...(k.slice(2) ?? [])];
  } else if (p.a === 1 && Array.isArray(p.k)) {
    p.k = (p.k as Record<string, unknown>[]).map((kf) => {
      const next = { ...kf };
      if (Array.isArray(kf.s)) {
        const s = kf.s as number[];
        next.s = [s[0]! + dx, s[1]! + dy, ...(s.slice(2) ?? [])];
      }
      if (Array.isArray(kf.e)) {
        const e = kf.e as number[];
        next.e = [e[0]! + dx, e[1]! + dy, ...(e.slice(2) ?? [])];
      }
      return next;
    });
  }
}

function getPreparedAnimation(pose: RellyPose, hideExclamation: boolean): AnimationObject {
  const key = `${pose}:${hideExclamation ? "no-excl" : "full"}`;
  const cached = preparedCache.get(key);
  if (cached) return cached;

  const raw = RELLY_LOTTIE[pose] as unknown as {
    w: number;
    h: number;
    op: number;
    layers: { nm?: string; parent?: number; ks?: { p?: Record<string, unknown> } }[];
  };
  const copy = JSON.parse(JSON.stringify(raw)) as typeof raw;

  if (hideExclamation && Array.isArray(copy.layers)) {
    copy.layers = copy.layers.filter((layer) => layer.nm !== "Exclamation");
  }

  const dx = Math.round(copy.w * BLEED_RATIO);
  const dy = Math.round(copy.h * BLEED_RATIO);
  copy.w += dx * 2;
  copy.h += dy * 2;
  if (Array.isArray(copy.layers)) {
    for (const layer of copy.layers) {
      if (layer.parent == null && layer.ks?.p) {
        shiftPositionProp(layer.ks.p, dx, dy);
      }
    }
  }

  const result = copy as unknown as AnimationObject;
  preparedCache.set(key, result);
  return result;
}

function getHoverRestFrame(pose: RellyPose): number {
  return pose === "peek" ? 21 : 0;
}

/**
 * Animated Relly mascot matching `apps/web/src/components/ui/relly-mascot.tsx`:
 * - Uses the exact Lottie animations from `apps/web/public/mascot-lottie/`.
 * - Allows limbs/jumps to extend past nominal bounds via canvas bleed + `overflow: "visible"`.
 * - Supports `hideExclamation`, `playbackMode` (`once` / `loop` / `hover`), `idleLoopSegment`
 *   (e.g. `[45, 96]` idle blinking on `wave`), and tap-to-replay.
 */
export function RellyMascot({
  pose,
  size = "sm",
  animated = true,
  hideExclamation = false,
  playbackMode,
  idleLoopSegment,
}: {
  readonly pose: RellyPose;
  readonly size?: RellySize | number;
  readonly animated?: boolean;
  readonly hideExclamation?: boolean;
  readonly playbackMode?: RellyPlaybackMode;
  readonly idleLoopSegment?: readonly [number, number];
}) {
  const px = typeof size === "number" ? size : SIZE_PX[size];
  const mode = playbackMode ?? PLAYBACK_MODE_BY_POSE[pose];
  const idleStart = idleLoopSegment?.[0] ?? null;
  const idleEnd = idleLoopSegment?.[1] ?? null;
  const hasIdleLoop = idleStart !== null && idleEnd !== null;

  const source = useMemo(
    () => getPreparedAnimation(pose, hideExclamation),
    [pose, hideExclamation],
  );
  const totalFrames = Math.round((source as unknown as { op?: number }).op ?? 96);

  const lottieRef = useRef<LottieView>(null);
  const [inIdleBlink, setInIdleBlink] = useState(false);
  const [tapCount, setTapCount] = useState(0);

  useEffect(() => {
    // Restarting the animation ends the idle loop.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInIdleBlink(false);
    const ref = lottieRef.current;
    if (!ref || !animated) return;

    if (mode === "hover" && tapCount === 0) {
      const rest = getHoverRestFrame(pose);
      ref.play(rest, rest);
    } else {
      const id = requestAnimationFrame(() => {
        lottieRef.current?.play(0, totalFrames);
      });
      return () => cancelAnimationFrame(id);
    }
  }, [animated, hasIdleLoop, mode, pose, tapCount, totalFrames]);

  useEffect(() => {
    if (!inIdleBlink || !hasIdleLoop || !animated) return;
    const id = requestAnimationFrame(() => {
      lottieRef.current?.play(idleStart, idleEnd);
    });
    return () => cancelAnimationFrame(id);
  }, [animated, hasIdleLoop, idleEnd, idleStart, inIdleBlink]);

  const handleFinish = useCallback(
    (isCancelled: boolean) => {
      if (isCancelled) return;
      if (hasIdleLoop && !inIdleBlink) {
        setInIdleBlink(true);
      }
    },
    [hasIdleLoop, inIdleBlink],
  );

  const handleTap = useCallback(() => {
    if (!animated) return;
    setInIdleBlink(false);
    setTapCount((c) => c + 1);
  }, [animated]);

  if (!animated && pose in RELLY_MASCOT_SVGS) {
    return (
      <View style={{ width: px, height: px }} accessibilityElementsHidden>
        <SvgXml xml={RELLY_MASCOT_SVGS[pose as SvgPose]} width={px} height={px} />
      </View>
    );
  }

  const expandedPx = Math.round(px * (1 + BLEED_RATIO * 2));
  const offset = -Math.round(px * BLEED_RATIO);
  const shouldLoop = inIdleBlink ? true : hasIdleLoop ? false : mode === "loop";

  return (
    <Pressable
      onPress={handleTap}
      hitSlop={12}
      style={{ width: px, height: px, overflow: "visible" }}
      accessibilityRole="button"
      accessibilityLabel="Relly mascot"
    >
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: offset,
          left: offset,
          width: expandedPx,
          height: expandedPx,
        }}
      >
        <LottieView
          ref={lottieRef}
          source={source}
          autoPlay={mode !== "hover"}
          loop={shouldLoop}
          onAnimationFinish={handleFinish}
          style={{ width: expandedPx, height: expandedPx }}
        />
      </View>
    </Pressable>
  );
}
